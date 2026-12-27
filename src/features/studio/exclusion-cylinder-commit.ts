import {
  circleFootprint,
  findTakeoffExclusionConflict,
  placementInputKey,
  sameSurfaceIdentity,
  uid,
  validateExclusionPlacementRecord,
} from "@/domain/mission-model";
import type { AvoidZone, EnuPoint, StudioMission, SurfaceHit, SurfaceMeshIdentity } from "@/domain/mission-model";
import type { ExclusionPlacementResult } from "@/shared/exclusion-placement-resolver";
import type { DraftAvoidSettings } from "./use-drawing-session";
import type { ExclusionPlacementResolverHandle } from "./exclusion-surface-resolver";
import { formatMeasurementText } from "@/shared/measurement-units";
import { readMissionDesignPreferences } from "@/shared/mission-design-preferences";
import {
  buildExclusionPlacementRecord,
  createInitialExclusionDraft,
  exclusionPlacementStatusFromDiagnostic,
  type ExclusionPlacementDraftState,
} from "./exclusion-placement-state";

type CylinderMode = ExclusionPlacementDraftState["mode"];
type DraftUpdate =
  ExclusionPlacementDraftState | ((prev: ExclusionPlacementDraftState) => ExclusionPlacementDraftState);
type VoidCallback = () => void;
type SurfaceResolver = Omit<ExclusionPlacementResolverHandle, "is3dWorldMission">;

export async function buildCylinderAnchors(
  ring: EnuPoint[],
  mode: CylinderMode,
  identity: SurfaceMeshIdentity,
  drawingAltM: number,
  centerHit: () => SurfaceHit | undefined,
  queryRay: SurfaceResolver["queryRay"],
): Promise<SurfaceHit[]> {
  if (mode === "offset") {
    return ring.map((point) => ({
      frame: "MISSION_ENU_METERS",
      identity,
      primitiveId: "offset-ruler-floor",
      triangleIndex: 0,
      position: { x: point.x, y: point.y, z: drawingAltM },
      normal: { x: 0, y: 0, z: 1 },
      barycentric: [1, 0, 0],
      distanceM: 0,
      side: "front",
    }));
  }
  return Promise.all(
    ring.map(async (point): Promise<SurfaceHit> => {
      const result = await queryRay({ origin: { x: point.x, y: point.y, z: 5000 }, direction: { x: 0, y: 0, z: -1 } });
      if (!result.ok) {
        throw Object.assign(new Error(`World surface query failed: ${result.error}.`), { code: result.error });
      }
      if (result.hit && sameSurfaceIdentity(result.hit.identity, identity)) {
        return { ...result.hit, position: { x: point.x, y: point.y, z: result.hit.position.z } };
      }
      const fallbackHit = centerHit();
      if (!fallbackHit || !sameSurfaceIdentity(fallbackHit.identity, identity)) {
        throw new Error("Could not query the cylinder perimeter on the active World surface.");
      }
      return { ...fallbackHit, position: { x: point.x, y: point.y, z: fallbackHit.position.z } };
    }),
  );
}

export async function resolveAndCommitPlacedCylinder({
  center,
  radiusM,
  active,
  isCylinder,
  drawingAltM,
  heightM,
  mission,
  tool,
  draftAvoidSettings,
  draftRef,
  setDraft,
  resolver,
  requestKey,
  expectedSession,
  currentSession,
  commitSeq,
  currentCommitSeq,
  onCommitSequence,
  updateMission,
  setSelection,
  clearPending,
  clearDraftCursor,
  clearDraftClosure,
  setTool,
  say,
}: {
  center: EnuPoint;
  radiusM: number;
  active: boolean;
  isCylinder: boolean;
  drawingAltM: number;
  heightM: number;
  mission: StudioMission;
  tool: string;
  draftAvoidSettings: DraftAvoidSettings;
  draftRef: { current: ExclusionPlacementDraftState };
  setDraft: (update: DraftUpdate) => void;
  resolver: SurfaceResolver;
  requestKey: string;
  expectedSession: number;
  commitSeq: number;
  currentSession: () => number;
  currentCommitSeq: () => number;
  onCommitSequence: VoidCallback;
  updateMission: (mission: StudioMission, message: string) => void;
  setSelection: (selection: { kind: "avoid"; id: string }) => void;
  clearPending: VoidCallback;
  clearDraftCursor: VoidCallback;
  clearDraftClosure: VoidCallback;
  setTool: (tool: "select") => void;
  say: (message: string) => void;
}) {
  if (!active || !isCylinder) return;
  const ring = circleFootprint(center, radiusM);
  if (radiusM < 0.5 || ring.length < 3) return;
  const identity = resolver.worldIdentity;
  if (!resolver.isWorldActive || resolver.workerStatus !== "ready" || !identity) {
    say(
      resolver.workerStatus === "loading"
        ? "Loading World surface…"
        : (resolver.workerError ?? "World surface unavailable; reload World before adding Exclusion zones."),
    );
    return;
  }
  const { mode, minimumGapM } = draftRef.current;
  const isCurrent = () =>
    currentSession() === expectedSession &&
    Boolean(resolver.worldIdentity && sameSurfaceIdentity(identity!, resolver.worldIdentity)) &&
    currentCommitSeq() === commitSeq;
  const failCommit = (code: string, message: string, restoreAnchors = draftRef.current.anchors) => {
    if (!isCurrent()) return;
    draftRef.current = {
      ...draftRef.current,
      anchors: restoreAnchors,
      source: identity,
      status: exclusionPlacementStatusFromDiagnostic(code),
      diagnostic: { code, message },
      resolved: null,
    };
    setDraft(draftRef.current);
    say(message);
  };
  const errorDetails = (error: unknown) => ({
    code:
      typeof error === "object" && error !== null && "code" in error && typeof error.code === "string"
        ? error.code
        : "WORKER_ERROR",
    message: error instanceof Error ? error.message : "World surface query failed.",
  });
  setDraft((prev) => ({ ...prev, status: "resolving", resolved: null, diagnostic: null }));
  let anchors: SurfaceHit[];
  try {
    anchors = await buildCylinderAnchors(
      ring,
      mode,
      identity,
      drawingAltM,
      () => draftRef.current.anchors[0],
      resolver.queryRay,
    );
  } catch (error) {
    const failure = errorDetails(error);
    return failCommit(failure.code, failure.message, draftRef.current.anchors.slice(0, 1));
  }
  if (!isCurrent()) return;
  const nextDraft: ExclusionPlacementDraftState = {
    ...draftRef.current,
    mode,
    minimumGapM,
    anchors,
    source: identity,
    status: "resolving",
    resolved: null,
    diagnostic: null,
  };
  draftRef.current = nextDraft;
  setDraft(nextDraft);
  let resolved: ExclusionPlacementResult;
  try {
    resolved = await resolver.resolvePlacement({ mode, minimumGapM, heightM, anchors, requestKey });
  } catch (error) {
    const failure = errorDetails(error);
    return failCommit(failure.code, failure.message);
  }
  if (!isCurrent()) return;
  if (!resolved.ok || !sameSurfaceIdentity(resolved.source, identity)) {
    const diagnostic = resolved.ok
      ? { code: "STALE_WORLD", message: "Resolved geometry belongs to a different World revision." }
      : resolved.diagnostic;
    return failCommit(diagnostic.code, diagnostic.message);
  }
  const zoneKind = tool === "inclusion" ? "inclusion" : "exclusion";
  const key = placementInputKey({ points: ring, heightM }, { mode, minimumGapM, source: identity, anchors });
  const resolvedDraft = {
    ...nextDraft,
    status: "ready" as const,
    resolved: { key, mesh: resolved.mesh, bottomZ: resolved.bottomZ, topZ: resolved.topZ },
  };
  const record = buildExclusionPlacementRecord(ring, heightM, resolvedDraft, { shape: "cylinder", zoneKind });
  if (!record.ok || !record.placement.resolved) {
    const message = record.ok ? "Exclusion volume must resolve before adding." : record.diagnostic.message;
    return failCommit("INVALID_PLACEMENT", message);
  }
  const cylinderPlacement = validateExclusionPlacementRecord(record.placement, {
    points: ring,
    heightM,
    shape: "cylinder",
    zoneKind,
  });
  if (!cylinderPlacement.ok) {
    return failCommit(cylinderPlacement.diagnostic.code, cylinderPlacement.diagnostic.message);
  }
  const zone: AvoidZone = {
    id: uid("avoid"),
    label: `${tool === "inclusion" ? "Inclusion" : "Exclusion"} zone ${mission.avoids.length + 1}`,
    zoneKind,
    shape: "cylinder",
    center: { x: center.x, y: center.y },
    radiusM,
    points: ring,
    ...draftAvoidSettings,
    baseAltM: record.placement.resolved.bottomZ,
    placement: cylinderPlacement.placement,
  };
  const conflict = tool === "avoid" ? findTakeoffExclusionConflict(mission, [zone]) : null;
  if (conflict) {
    const message = `Exclusion overlaps Take-off for ${conflict.droneId}. Move Take-off or resize the zone.`;
    return failCommit("TAKEOFF_CONFLICT", message);
  }
  const modeText = mode === "offset" ? "Set base altitude" : "Attach to surface";
  const message = formatMeasurementText(
    `${zone.label} added (${modeText}).`,
    readMissionDesignPreferences().unitSystem,
  );
  updateMission({ ...mission, avoids: [...mission.avoids, zone] }, message);
  setSelection({ kind: "avoid", id: zone.id });
  onCommitSequence();
  setDraft(createInitialExclusionDraft(resolver.worldIdentity));
  clearPending();
  clearDraftCursor();
  clearDraftClosure();
  setTool("select");
}
