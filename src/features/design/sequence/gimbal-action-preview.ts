import type { GimbalAngles, StudioMission } from "@/domain/mission-model";

export function withGimbalAngles(
  mission: StudioMission,
  waypointId: string,
  actionId: string,
  angles: GimbalAngles,
): StudioMission | null {
  const waypoint = mission.waypoints.find((item) => item.id === waypointId);
  const action = waypoint?.actions.find((item) => item.id === actionId);
  if (!waypoint || !action || action.kind !== "gimbal-angle") return null;
  return {
    ...mission,
    waypoints: mission.waypoints.map((item) =>
      item.id !== waypointId
        ? item
        : {
            ...item,
            actions: item.actions.map((entry) =>
              entry.id !== actionId
                ? entry
                : {
                    ...entry,
                    gimbalRollDeg: angles.roll,
                    gimbalPitchDeg: angles.pitch,
                    gimbalYawDeg: angles.yaw,
                  },
            ),
          },
    ),
  };
}
