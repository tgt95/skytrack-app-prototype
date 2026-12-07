import {
  getEffectiveGimbalAnglesByAction,
  getMissionRoutes,
  type GimbalAngles,
  type StudioMission,
  type Waypoint,
} from "@/domain/mission-model";

/** Resolve angles at a capture action, falling back to legacy Recon settings
 * until the mission reaches its first Gimbal angle action. */
export function resolveCaptureGimbalAngles(
  mission: StudioMission,
  waypoint: Waypoint,
  photoActionId: string,
  anglesByAction = getEffectiveGimbalAnglesByAction(mission),
): GimbalAngles {
  const activeAngles = anglesByAction.get(photoActionId);
  if (activeAngles) return activeAngles;

  const routeId = waypoint.routeId ?? getMissionRoutes(mission)[0]?.id;
  const pitch = waypoint.generatedByArea
    ? mission.areas.find((area) => area.id === waypoint.generatedByArea)
        ?.reconnaissance?.gimbalPitchDeg
    : getMissionRoutes(mission).find((route) => route.id === routeId)
        ?.reconnaissance?.gimbalPitchDeg;

  return { roll: 0, pitch: pitch ?? -65, yaw: 0 };
}

export function resolveFirstCaptureGimbalAngles(
  mission: StudioMission,
  waypoint: Waypoint,
): GimbalAngles | null {
  const photoAction = waypoint.actions.find(
    (action) => action.kind === "photo",
  );
  return photoAction
    ? resolveCaptureGimbalAngles(mission, waypoint, photoAction.id)
    : null;
}

/** Resolve live preview angles for a waypoint, preferring its own Gimbal angle
 * action when present so adjusting sliders updates the 3D beam immediately. */
export function resolveWaypointPreviewGimbalAngles(
  mission: StudioMission,
  waypoint: Waypoint,
  anglesByAction = getEffectiveGimbalAnglesByAction(mission),
): GimbalAngles | null {
  const gimbalAction = [...waypoint.actions]
    .reverse()
    .find((action) => action.kind === "gimbal-angle");
  if (gimbalAction) {
    return (
      anglesByAction.get(gimbalAction.id) ?? {
        roll: gimbalAction.gimbalRollDeg ?? 0,
        pitch: gimbalAction.gimbalPitchDeg ?? 0,
        yaw: gimbalAction.gimbalYawDeg ?? 0,
      }
    );
  }
  const photoAction = waypoint.actions.find(
    (action) => action.kind === "photo",
  );
  return photoAction
    ? resolveCaptureGimbalAngles(mission, waypoint, photoAction.id, anglesByAction)
    : null;
}
