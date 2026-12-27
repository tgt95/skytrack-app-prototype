import {
  placementInputKey,
  sameSurfaceIdentity,
  validateExclusionPlacementRecord,
  type AvoidZone,
  type EnuPoint,
  type ExclusionPlacementRecord,
  type ExclusionPlacementRecordResult,
  type SurfaceHit,
  type SurfaceMeshIdentity,
} from "@/domain/mission-model";

export const EXCLUSION_DEFAULT_MODE = "surface" as const;
export const EXCLUSION_DEFAULT_MINIMUM_GAP_M = 2;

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

const WORLD_UNAVAILABLE_MSG = "World surface unavailable; reload World before adding Exclusion zones.";
const WORLD_LOADING_MSG = "Loading World surface…";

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
        message: "The active 3D World is unavailable. Restore it or cancel this exclusion draft.",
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
        message: "The active 3D World changed after points were placed. Cancel and redraw on the current World.",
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
      diagnostic: { code: "INVALID_PLACEMENT", message: "No active 3D World identity is available." },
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
    return { ok: false, reason: "Loading 3D World geometry before placement can resolve." };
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
    return { ok: false, reason: "Place at least 3 valid boundary points on the 3D World surface." };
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
    return { ok: false, reason: "Loading 3D World geometry before placement can resolve." };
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
    return { ok: false, reason: "Select a supported 3D World surface and wait for resolution before saving." };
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
