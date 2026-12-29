import {
  placementInputKey,
  sameSurfaceIdentity,
  validateExclusionPlacementRecord,
  enuToLngLat,
  exclusionTerrainElevation,
  geodeticToSurfaceEnu,
  missionOrigin,
  type AvoidZone,
  type EnuPoint,
  type ExclusionPlacementRecord,
  type ExclusionPlacementRecordResult,
  type SurfaceHit,
  type SurfaceMeshIdentity,
  type StudioMission,
  type SurfaceRay,
  type SurfaceRayResult,
} from "@/domain/mission-model";

export const EXCLUSION_DEFAULT_MODE = "surface" as const;
export const EXCLUSION_DEFAULT_MINIMUM_GAP_M = 2;

export function seedOffsetPointAbove2dGround(
  mission: Pick<StudioMission, "worldType" | "terrainLayer" | "origin">,
  point: { x: number; y: number; z: number },
  drawingAltM: number,
): { point: { x: number; y: number; z: number }; drawingAltM: number | null } {
  if (mission.worldType !== "2D" || !mission.terrainLayer) return { point, drawingAltM: null };
  const origin = missionOrigin(mission);
  const geo = enuToLngLat(point.x, point.y, origin);
  const ground = geodeticToSurfaceEnu(
    geo.lng,
    geo.lat,
    exclusionTerrainElevation(mission.terrainLayer, geo.lng, geo.lat),
    origin,
  );
  if (!Number.isFinite(ground.z) || drawingAltM >= ground.z) return { point, drawingAltM: null };
  const seededZ = Math.min(500, Math.max(-100, Math.ceil(ground.z * 10) / 10));
  return { point: { ...point, z: seededZ }, drawingAltM: seededZ };
}

export async function handleExclusionSurfacePick(input: {
  ray: SurfaceRay;
  active: boolean;
  expectedSession: number;
  getSession: () => number;
  expectedLive: { active: boolean; tool: string; shape: string; idKey: string };
  getLive: () => { active: boolean; tool: string; shape: string; idKey: string };
  resolver: {
    isWorldActive: boolean;
    workerStatus: string;
    workerError: string | null;
    worldIdentity: SurfaceMeshIdentity | null;
    queryRay: (ray: SurfaceRay) => Promise<SurfaceRayResult>;
  };
  draftRef: { current: ExclusionPlacementDraftState };
  setDraft: (
    state: ExclusionPlacementDraftState | ((prev: ExclusionPlacementDraftState) => ExclusionPlacementDraftState),
  ) => void;
  tool: string;
  setPending: (
    updater: (points: { x: number; y: number; z?: number }[]) => { x: number; y: number; z?: number }[],
  ) => void;
  announce: (message: string) => void;
}): Promise<void> {
  if (!input.active) return;
  const failPick = (status: ExclusionPlacementStatus, code: string, message: string) => {
    input.setDraft((prev) => ({ ...prev, status, diagnostic: { code, message } }));
    input.announce(message);
  };
  if (!input.resolver.isWorldActive || input.resolver.workerStatus !== "ready" || !input.resolver.worldIdentity) {
    const loading = input.resolver.workerStatus === "loading";
    return failPick(
      loading ? "loading" : "error",
      "NOT_READY",
      loading
        ? "Loading surface…"
        : (input.resolver.workerError ??
            "Surface unavailable; reload the mission ground before adding Exclusion zones."),
    );
  }
  const result = await input.resolver.queryRay(input.ray);
  const now = input.getLive();
  if (
    !now.active ||
    input.getSession() !== input.expectedSession ||
    now.idKey !== input.expectedLive.idKey ||
    now.tool !== input.expectedLive.tool ||
    now.shape !== input.expectedLive.shape
  )
    return;
  if (!result.ok)
    return failPick(
      "error",
      result.error,
      "Could not pick a point on the active surface. Try again after the surface finishes loading.",
    );
  if (!result.hit)
    return failPick(
      input.draftRef.current.status,
      "INVALID_SEED",
      `Click directly on the ground surface to place an ${input.tool === "inclusion" ? "Inclusion" : "Exclusion"} boundary point.`,
    );
  const appended = appendExclusionDraftAnchor(input.draftRef.current, result.hit, input.resolver.worldIdentity);
  input.draftRef.current = appended.state;
  input.setDraft(appended.state);
  if (!appended.ok)
    return void (appended.state.diagnostic?.message && input.announce(appended.state.diagnostic.message));
  const { x, y, z } = result.hit.position;
  input.setPending((prev) => [...prev, { x, y, z }]);
}

export type ExclusionPlacementStatus = "idle" | "loading" | "resolving" | "ready" | "error" | "stale" | "collision";
export type ExclusionWorkerStatus = "inactive" | "loading" | "ready" | "error";

export interface ExclusionPlacementDiagnostic {
  readonly code: string;
  readonly message: string;
}

export interface ExclusionPlacementDraftState {
  readonly mode: "surface" | "offset";
  readonly minimumGapM: number;
  readonly anchors: readonly SurfaceHit[];
  readonly source: SurfaceMeshIdentity | null;
  readonly status: ExclusionPlacementStatus;
  readonly resolved: NonNullable<ExclusionPlacementRecord["resolved"]> | null;
  readonly diagnostic: ExclusionPlacementDiagnostic | null;
}

export interface ExclusionEditPlacementState {
  readonly mode: "surface" | "offset" | null;
  readonly minimumGapM: number;
  readonly status: ExclusionPlacementStatus;
  readonly diagnostic: ExclusionPlacementDiagnostic | null;
  readonly resolved: NonNullable<ExclusionPlacementRecord["resolved"]> | null;
}

export interface ExclusionCommitGate {
  readonly ok: boolean;
  readonly reason: string | null;
}

const WORLD_UNAVAILABLE_MSG = "Ground surface unavailable; reload the mission ground before adding Exclusion zones.";
const WORLD_LOADING_MSG = "Loading surface…";

export function resolveEffectiveExclusionDraftStatus(input: {
  is3dWorldMission: boolean;
  isWorldActive: boolean;
  workerStatus: ExclusionWorkerStatus;
  workerError: string | null;
  draftStatus: ExclusionPlacementDraftState["status"];
  draftDiagnostic: ExclusionPlacementDraftState["diagnostic"];
  commitReason: string | null;
  commitOk: boolean;
}): { status: ExclusionPlacementDraftState["status"]; statusMessage: string | null; canCommit: boolean } {
  const { is3dWorldMission, isWorldActive, workerStatus, workerError, draftStatus, draftDiagnostic } = input;
  const fallback = {
    status: draftStatus,
    statusMessage: draftDiagnostic?.message ?? input.commitReason,
    canCommit: input.commitOk,
  };
  if (!is3dWorldMission) return fallback;
  if (draftStatus === "stale" && (!isWorldActive || workerStatus === "loading"))
    return { status: "stale", statusMessage: draftDiagnostic?.message ?? WORLD_UNAVAILABLE_MSG, canCommit: false };
  if (workerStatus === "loading") return { status: "loading", statusMessage: WORLD_LOADING_MSG, canCommit: false };
  if (workerStatus === "error" || !isWorldActive)
    return { status: "error", statusMessage: workerError ?? WORLD_UNAVAILABLE_MSG, canCommit: false };
  if (draftStatus === "resolving")
    return { status: "resolving", statusMessage: "Resolving surface placement volume...", canCommit: false };
  return fallback;
}

export function createInitialExclusionDraft(source: SurfaceMeshIdentity | null = null): ExclusionPlacementDraftState {
  return {
    mode: EXCLUSION_DEFAULT_MODE,
    minimumGapM: EXCLUSION_DEFAULT_MINIMUM_GAP_M,
    anchors: [],
    source: source ? { ...source } : null,
    status: "idle",
    resolved: null,
    diagnostic: null,
  };
}

export function exclusionPlacementStatusFromDiagnostic(code: string): ExclusionPlacementStatus {
  if (code === "OTHER_LAYER_COLLISION") return "collision";
  if (code === "STALE_WORLD" || code === "STALE_RESOLUTION" || code === "STALE_GENERATION") return "stale";
  return "error";
}

export function switchExclusionDraftMode(
  state: ExclusionPlacementDraftState,
  mode: "surface" | "offset",
): ExclusionPlacementDraftState {
  if (state.mode === mode) return state;
  const minimumGapM =
    Number.isFinite(state.minimumGapM) && state.minimumGapM >= 0 ? state.minimumGapM : EXCLUSION_DEFAULT_MINIMUM_GAP_M;
  const resetSurfaceAnchors = state.mode === "offset" && mode === "surface";
  return {
    ...state,
    mode,
    minimumGapM,
    anchors: resetSurfaceAnchors ? [] : state.anchors,
    resolved: null,
    diagnostic: null,
    status: resetSurfaceAnchors ? "idle" : state.anchors.length >= 3 ? "resolving" : "idle",
  };
}

export function setExclusionDraftMinimumGap(
  state: ExclusionPlacementDraftState,
  minimumGapM: number,
): ExclusionPlacementDraftState {
  const clamped = Number.isFinite(minimumGapM) ? Math.max(0, minimumGapM) : 0;
  if (clamped === state.minimumGapM) return state;
  return {
    ...state,
    minimumGapM: clamped,
    resolved: state.mode === "offset" ? null : state.resolved,
    diagnostic: state.mode === "offset" ? null : state.diagnostic,
    status: state.mode === "offset" && state.anchors.length >= 3 ? "resolving" : state.status,
  };
}

export function appendExclusionDraftAnchor(
  state: ExclusionPlacementDraftState,
  hit: SurfaceHit,
  expectedSource?: SurfaceMeshIdentity | null,
): { ok: true; state: ExclusionPlacementDraftState } | { ok: false; state: ExclusionPlacementDraftState } {
  const activeSource = expectedSource ?? state.source ?? hit.identity;
  if (!sameSurfaceIdentity(hit.identity, activeSource)) {
    return {
      ok: false,
      state: {
        ...state,
        status: "stale",
        resolved: null,
        diagnostic: {
          code: "STALE_WORLD",
          message: "Picked point belongs to a different World revision. Reload the World or cancel and start again.",
        },
      },
    };
  }
  const anchors = [...state.anchors, hit];
  return {
    ok: true,
    state: {
      ...state,
      source: { ...activeSource },
      anchors,
      resolved: null,
      diagnostic: null,
      status: anchors.length >= 3 ? "resolving" : "idle",
    },
  };
}

export function syncExclusionDraftSource(
  state: ExclusionPlacementDraftState,
  nextSource: SurfaceMeshIdentity | null,
): ExclusionPlacementDraftState {
  if (!nextSource) {
    if (state.anchors.length === 0) return { ...state, source: null, resolved: null, diagnostic: null, status: "idle" };
    return {
      ...state,
      resolved: null,
      status: "stale",
      diagnostic: {
        code: "STALE_WORLD",
        message: "The active ground surface is unavailable. Restore it or cancel this exclusion draft.",
      },
    };
  }
  if (state.source && !sameSurfaceIdentity(state.source, nextSource) && state.anchors.length > 0) {
    return {
      ...state,
      resolved: null,
      status: "stale",
      diagnostic: {
        code: "STALE_WORLD",
        message:
          "The active ground surface changed after points were placed. Cancel and redraw on the current surface.",
      },
    };
  }
  return { ...state, source: { ...nextSource } };
}

export function buildExclusionPlacementRecord(
  points: readonly EnuPoint[],
  heightM: number,
  state: Pick<ExclusionPlacementDraftState, "mode" | "minimumGapM" | "source" | "anchors" | "resolved">,
  options: { shape?: "polygon" | "cylinder"; zoneKind?: "exclusion" | "inclusion" | "noLanding" } = {},
): ExclusionPlacementRecordResult {
  if (!state.source) {
    return {
      ok: false,
      diagnostic: { code: "INVALID_PLACEMENT", message: "No active ground surface identity is available." },
    };
  }
  const baseRecipe = {
    mode: state.mode,
    minimumGapM: state.minimumGapM,
    source: state.source,
    anchors: state.anchors,
  };
  const key = placementInputKey({ points, heightM }, baseRecipe);
  const candidate: ExclusionPlacementRecord = {
    version: 1,
    mode: state.mode,
    minimumGapM: state.minimumGapM,
    source: state.source,
    anchors: state.anchors,
    ...(state.resolved && state.resolved.key === key ? { resolved: state.resolved } : {}),
  };
  return validateExclusionPlacementRecord(candidate, {
    points,
    heightM,
    shape: options.shape ?? "polygon",
    zoneKind: options.zoneKind ?? "exclusion",
  });
}

export function canCommitExclusionPlacement(
  state: ExclusionPlacementDraftState,
  validRing: boolean,
  worldActive: boolean,
): ExclusionCommitGate {
  if (!worldActive) {
    return validRing ? { ok: true, reason: null } : { ok: false, reason: null };
  }
  if (state.status === "loading") {
    return { ok: false, reason: "Loading ground/World surface geometry before placement can resolve." };
  }
  if (state.status === "stale") {
    return {
      ok: false,
      reason: state.diagnostic?.message ?? "The active World changed. Cancel and redraw on the current World.",
    };
  }
  if (state.status === "collision") {
    return {
      ok: false,
      reason:
        state.diagnostic?.message ??
        "Base altitude volume intersects another World layer. Adjust base altitude on the ruler or switch to Attach to surface.",
    };
  }
  if (state.status === "error") {
    return {
      ok: false,
      reason: state.diagnostic?.message ?? "Exclusion volume could not be resolved. Adjust the boundary or mode.",
    };
  }
  if (state.status === "resolving") {
    return { ok: false, reason: "Resolving surface placement volume..." };
  }
  if (state.anchors.length < 3 || !validRing) {
    return { ok: false, reason: "Place at least 3 valid boundary points on the ground/World surface." };
  }
  if (!state.source || !state.resolved || state.status !== "ready") {
    return { ok: false, reason: "Surface placement volume is not ready yet." };
  }
  return { ok: true, reason: null };
}

export function initialEditPlacementState(zone: AvoidZone): ExclusionEditPlacementState {
  if (!zone.placement) {
    return {
      mode: null,
      minimumGapM: EXCLUSION_DEFAULT_MINIMUM_GAP_M,
      status: "idle",
      diagnostic: null,
      resolved: null,
    };
  }
  return {
    mode: zone.placement.mode,
    minimumGapM: zone.placement.minimumGapM,
    status: zone.placement.resolved ? "ready" : "error",
    diagnostic: zone.placement.resolved
      ? null
      : { code: "UNRESOLVED_PLACEMENT", message: "Placement geometry is unresolved. Recompute before saving." },
    resolved: zone.placement.resolved ?? null,
  };
}

export function canSaveEditedAvoidZone(
  zone: AvoidZone,
  editState: ExclusionEditPlacementState | undefined,
): ExclusionCommitGate {
  if (!editState || editState.mode === null) {
    // Legacy zone stays legacy when user does not explicitly select a placement mode.
    if (!zone.placement) return { ok: true, reason: null };
  }
  const active = editState ?? initialEditPlacementState(zone);
  if (active.status === "loading") {
    return { ok: false, reason: "Loading ground/World surface geometry before placement can resolve." };
  }
  if (active.status === "resolving") {
    return { ok: false, reason: "Resolving updated placement volume..." };
  }
  if (active.status === "collision") {
    return {
      ok: false,
      reason:
        active.diagnostic?.message ??
        "Base altitude volume intersects another World layer. Adjust base altitude on the ruler or switch to Attach to surface.",
    };
  }
  if (active.status === "stale") {
    return {
      ok: false,
      reason: active.diagnostic?.message ?? "World revision changed. Redraw the zone on the current World.",
    };
  }
  if (active.status === "error") {
    return {
      ok: false,
      reason: active.diagnostic?.message ?? "Surface placement could not be resolved for this zone.",
    };
  }
  if (!active.resolved || active.status !== "ready") {
    return { ok: false, reason: "Select a supported ground/World surface and wait for resolution before saving." };
  }
  return { ok: true, reason: null };
}

export function exclusionZoneBadgeLabel(zone: AvoidZone): { text: string; warning: boolean } | null {
  if (!zone.placement) return null;
  if (!zone.placement.resolved) {
    return { text: "Unresolved placement", warning: true };
  }
  return {
    text: zone.placement.mode === "offset" ? "Set base altitude" : "Attach to surface",
    warning: false,
  };
}
