import type { SurfaceHit, SurfaceMeshIdentity, SurfaceVector3 } from "@/domain/mission-model";
import type { useDrawingSession } from "./use-drawing-session";
import { appendExclusionDraftAnchor, type ExclusionPlacementDraftState } from "./exclusion-placement-state";

export function createExclusionOffsetPickHandler(
  active: boolean,
  identity: SurfaceMeshIdentity | null,
  draftRef: { current: ExclusionPlacementDraftState },
  setDraft: (state: ExclusionPlacementDraftState) => void,
  drawing: Pick<ReturnType<typeof useDrawingSession>, "setPending">,
  announce: (message: string) => void,
): (point: SurfaceVector3) => void {
  return (point) => {
    if (!active) return;
    if (!identity)
      return announce("Ground surface is unavailable; reload the mission ground before adding Exclusion zones.");
    const hit: SurfaceHit = {
      frame: "MISSION_ENU_METERS",
      identity,
      primitiveId: "offset-ruler-floor",
      triangleIndex: 0,
      position: point,
      normal: { x: 0, y: 0, z: 1 },
      barycentric: [1, 0, 0],
      distanceM: 0,
      side: "front",
    };
    const appended = appendExclusionDraftAnchor(draftRef.current, hit, identity);
    draftRef.current = appended.state;
    setDraft(appended.state);
    if (appended.ok) drawing.setPending((prev) => [...prev, point]);
    else if (appended.state.diagnostic?.message) announce(appended.state.diagnostic.message);
  };
}

export function setOffsetExclusionDraftFloor(
  state: ExclusionPlacementDraftState,
  elevationM: number,
): ExclusionPlacementDraftState {
  if (state.anchors.every((anchor) => Math.abs(anchor.position.z - elevationM) < 1e-6)) return state;
  return {
    ...state,
    anchors: state.anchors.map((anchor) => ({ ...anchor, position: { ...anchor.position, z: elevationM } })),
    resolved: null,
    status: state.anchors.length >= 3 ? "resolving" : "idle",
  };
}
