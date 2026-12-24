import type { WaypointAction } from "./mission-types";

/** One duration contract for editor, persistence, and simulation. */
export const STOP_TURN_DEFAULT_S = 2;
export const STOP_TURN_MIN_S = 0.1;
export const STOP_TURN_MAX_S = 3600;
export function stopTurnDuration(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(STOP_TURN_MAX_S, Math.max(STOP_TURN_MIN_S, value))
    : STOP_TURN_DEFAULT_S;
}

/** Actions before Stop & Turn run on arrival without a hover. Subsequent
 * timed actions execute sequentially while this waypoint remains stopped. */
export function waypointActionSchedule(actions: readonly WaypointAction[], includePhoto = true) {
  let dwell = 0;
  let stopped = false;
  const offsets: number[] = [];
  const durations = actions.map((action) => {
    offsets.push(dwell);
    let duration = 0;
    if (action.kind === "stop-turn") {
      stopped = true;
      duration = stopTurnDuration(action.durationS);
    } else if (stopped) {
      duration = action.kind === "photo" ? (includePhoto ? 1.5 : 0) : action.kind === "lidar-scan" ? 2 : 0;
    }
    dwell += duration;
    return duration;
  });
  return { dwell, offsets, durations };
}
