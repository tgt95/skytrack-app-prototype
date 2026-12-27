import type { useDrawingSession } from "./use-drawing-session";
import {
  createInitialExclusionDraft,
  exclusionPlacementStatusFromDiagnostic,
  setExclusionDraftMinimumGap,
  switchExclusionDraftMode,
  type ExclusionPlacementDraftState,
} from "./exclusion-placement-state";
import {
  sameSurfaceIdentity,
  type SurfaceHit,
  type SurfaceMeshIdentity,
  type SurfaceRay,
  type SurfaceRayResult,
} from "@/domain/mission-model";
import type { ExclusionPlacementResult } from "@/shared/exclusion-placement-resolver";

export function applyExclusionPolygonSolveResult(input: {
  cancelled: boolean;
  currentRequestSeq: () => number;
  requestSeq: number;
  requestKey: string;
  recipeKey: string;
  expectedSource: SurfaceMeshIdentity;
  res: ExclusionPlacementResult;
  setDraft: (update: (previous: ExclusionPlacementDraftState) => ExclusionPlacementDraftState) => void;
}): boolean {
  if (input.cancelled || input.currentRequestSeq() !== input.requestSeq || input.res.requestKey !== input.requestKey)
    return false;
  const res = input.res;
  if (!res.ok) {
    input.setDraft((previous) => ({
      ...previous,
      status: exclusionPlacementStatusFromDiagnostic(res.diagnostic.code),
      resolved: null,
      diagnostic: res.diagnostic,
    }));
  } else if (!sameSurfaceIdentity(res.source, input.expectedSource)) {
    input.setDraft((previous) => ({
      ...previous,
      status: "stale",
      resolved: null,
      diagnostic: { code: "STALE_WORLD", message: "Resolved geometry belongs to a different World revision." },
    }));
  } else {
    input.setDraft((previous) => ({
      ...previous,
      status: "ready",
      diagnostic: null,
      resolved: {
        key: input.recipeKey,
        mesh: res.mesh,
        bottomZ: res.bottomZ,
        topZ: res.topZ,
      },
    }));
  }
  return true;
}

export function removeExclusionDraftAnchorAt(
  previous: ExclusionPlacementDraftState,
  index: number,
  identity: SurfaceMeshIdentity | null,
): ExclusionPlacementDraftState {
  const nextAnchors = previous.anchors.filter((_, anchorIndex) => anchorIndex !== index);
  if (nextAnchors.length === 0)
    return { ...createInitialExclusionDraft(identity), mode: previous.mode, minimumGapM: previous.minimumGapM };
  return {
    ...previous,
    anchors: nextAnchors,
    resolved: null,
    diagnostic: null,
    status: nextAnchors.length >= 3 ? "resolving" : "idle",
  };
}

export function syncRemovedExclusionDraftAnchor(
  index: number,
  identity: SurfaceMeshIdentity | null,
  state: {
    requestSeqRef: { current: number };
    pickSessionRef: { current: number };
    draftRef: { current: ExclusionPlacementDraftState };
    setDraft: (update: ExclusionPlacementDraftState) => void;
  },
) {
  state.requestSeqRef.current += 1;
  state.pickSessionRef.current += 1;
  state.draftRef.current = removeExclusionDraftAnchorAt(state.draftRef.current, index, identity);
  state.setDraft(state.draftRef.current);
}

export function insertExclusionDraftAnchorAt(
  previous: ExclusionPlacementDraftState,
  index: number,
  hit: SurfaceHit,
): ExclusionPlacementDraftState {
  const anchors = [...previous.anchors.slice(0, index), hit, ...previous.anchors.slice(index)];
  return { ...previous, anchors, resolved: null, diagnostic: null, status: anchors.length >= 3 ? "resolving" : "idle" };
}

export function syncInsertedExclusionDraftAnchor(input: {
  index: number;
  point: { x: number; y: number; z: number };
  identity: SurfaceMeshIdentity | null;
  drawingAltM: number;
  queryRay: (ray: SurfaceRay) => Promise<SurfaceRayResult>;
  drawing: Pick<ReturnType<typeof useDrawingSession>, "setPending" | "onInsertPendingPoint">;
  state: {
    requestSeqRef: { current: number };
    pickSessionRef: { current: number };
    draftRef: { current: ExclusionPlacementDraftState };
    setDraft: (update: ExclusionPlacementDraftState) => void;
  };
}) {
  const { index, point, identity, drawingAltM, queryRay, drawing, state } = input;
  const previous = state.draftRef.current;
  const adjacent = previous.anchors[Math.max(0, Math.min(index, previous.anchors.length - 1))];
  const anchorIdentity = identity ?? adjacent?.identity;
  if (!anchorIdentity) return;
  const position = previous.mode === "offset" ? { ...point, z: drawingAltM } : { ...point };
  let fallback: SurfaceHit;
  if (previous.mode === "offset") {
    fallback = {
      frame: "MISSION_ENU_METERS",
      identity: anchorIdentity,
      primitiveId: "offset-ruler-floor",
      triangleIndex: 0,
      position,
      normal: { x: 0, y: 0, z: 1 },
      barycentric: [1, 0, 0],
      distanceM: 0,
      side: "front",
    };
  } else if (adjacent) fallback = { ...adjacent, position };
  else return;
  state.requestSeqRef.current += 1;
  state.pickSessionRef.current += 1;
  const session = state.pickSessionRef.current;
  state.draftRef.current = insertExclusionDraftAnchorAt(previous, index, fallback);
  state.setDraft(state.draftRef.current);
  drawing.onInsertPendingPoint(index, { ...point, z: position.z });
  if (previous.mode !== "surface" || !identity) return;
  void queryRay({ origin: { x: point.x, y: point.y, z: 5000 }, direction: { x: 0, y: 0, z: -1 } })
    .then((res) => {
      if (
        state.pickSessionRef.current !== session ||
        !res.ok ||
        !res.hit ||
        !sameSurfaceIdentity(res.hit.identity, identity)
      )
        return;
      const hit = res.hit;
      const anchors = [...state.draftRef.current.anchors];
      if (!anchors[index]) return;
      anchors[index] = { ...hit, position: { x: point.x, y: point.y, z: hit.position.z } };
      state.draftRef.current = { ...state.draftRef.current, anchors, resolved: null, diagnostic: null };
      state.setDraft(state.draftRef.current);
      drawing.setPending((pending) =>
        pending.map((item, pendingIndex) => (pendingIndex === index ? { ...item, z: hit.position.z } : item)),
      );
    })
    .catch(() => {});
}

export function exclusionDraftModeHandlers(
  draftRef: { current: ExclusionPlacementDraftState },
  setDraft: (update: (previous: ExclusionPlacementDraftState) => ExclusionPlacementDraftState) => void,
  drawing: Pick<ReturnType<typeof useDrawingSession>, "setPending" | "setDraftCursor" | "setCloseDraftAtStart">,
) {
  return {
    onModeChange: (mode: "surface" | "offset") => {
      if (draftRef.current.mode === "offset" && mode === "surface") {
        drawing.setPending([]);
        drawing.setDraftCursor(null);
        drawing.setCloseDraftAtStart(false);
      }
      setDraft((previous) => switchExclusionDraftMode(previous, mode));
    },
    onMinimumGapChange: (meters: number) => setDraft((previous) => setExclusionDraftMinimumGap(previous, meters)),
  };
}
