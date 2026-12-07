import {
  actionLabel,
  type StudioMission,
  uid,
  type WaypointAction,
} from "./mission-types";
import {
  getMissionRouteWaypoints,
  getMissionSequence,
} from "./mission-sequence";

export interface GimbalAngles {
  roll: number;
  pitch: number;
  yaw: number;
}

export function createGimbalAngleAction(
  id: string,
  pitch: number,
): WaypointAction {
  return {
    id,
    kind: "gimbal-angle",
    label: actionLabel("gimbal-angle"),
    gimbalRollDeg: 0,
    gimbalPitchDeg: pitch,
    gimbalYawDeg: 0,
  };
}

export function createReconCaptureActions(
  idFactory: (prefix: string) => string,
  pitch: number,
  includeGimbalSetup: boolean,
): WaypointAction[] {
  const actions: WaypointAction[] = includeGimbalSetup
    ? [createGimbalAngleAction(idFactory("act"), pitch)]
    : [];
  actions.push({
    id: idFactory("act"),
    kind: "photo",
    label: actionLabel("photo"),
  });
  return actions;
}

export function ensureAreaReconGimbalAction(
  mission: StudioMission,
  areaId: string,
  pitch: number,
): StudioMission {
  if (
    !mission.areas.some(
      (area) => area.id === areaId && area.reconnaissance?.enabled,
    )
  ) {
    return mission;
  }
  const firstWaypoint = mission.waypoints
    .filter((waypoint) => waypoint.generatedByArea === areaId)
    .sort((left, right) => left.seq - right.seq)[0];
  if (
    !firstWaypoint ||
    firstWaypoint.actions.some((action) => action.kind === "gimbal-angle")
  ) {
    return mission;
  }
  const setup = createGimbalAngleAction(uid("act"), pitch);
  return {
    ...mission,
    waypoints: mission.waypoints.map((waypoint) =>
      waypoint.id === firstWaypoint.id
        ? { ...waypoint, actions: [setup, ...waypoint.actions] }
        : waypoint,
    ),
  };
}

/** Resolve the active gimbal state at each ordered action in the mission. */
export function getEffectiveGimbalAnglesByAction(
  mission: StudioMission,
): Map<string, GimbalAngles> {
  const anglesByAction = new Map<string, GimbalAngles>();
  let activeAngles: GimbalAngles | null = null;

  for (const item of getMissionSequence(mission)) {
    const waypoints =
      item.type === "route"
        ? getMissionRouteWaypoints(mission, item.id)
        : mission.waypoints
            .filter((waypoint) => waypoint.generatedByArea === item.id)
            .sort((left, right) => left.seq - right.seq);

    for (const waypoint of waypoints) {
      for (const action of waypoint.actions) {
        if (action.kind === "gimbal-angle") {
          activeAngles = {
            roll: action.gimbalRollDeg ?? 0,
            pitch: action.gimbalPitchDeg ?? 0,
            yaw: action.gimbalYawDeg ?? 0,
          };
        }
        if (activeAngles) {
          anglesByAction.set(action.id, { ...activeAngles });
        }
      }
    }
  }

  return anglesByAction;
}
