import { asRecords, textValue } from "./mission-insights-report-data-format";
import type { JsonRecord } from "./mission-insights-report-data-types";

type RecordingBoundary = {
  time_s: number;
  mode: "start" | "stop";
  action_id: string;
  workflow_id?: string;
  trigger: string;
};

export type RecordingSegment = {
  start_s: number;
  end_s: number;
  action_id: string;
  workflow_id?: string;
  trigger: string;
};

export function missionRecordingSegments(
  mission: JsonRecord,
  waypoints: JsonRecord[],
  waypointTimes: Map<string, number>,
  missionEndSeconds: number,
): RecordingSegment[] {
  const boundaries: RecordingBoundary[] = [];
  for (const waypoint of waypoints) {
    const waypointId = textValue(waypoint.waypoint_id, "");
    const waypointTime = waypointTimes.get(waypointId);
    if (waypointTime === undefined) continue;
    asRecords(waypoint.actions).forEach((action, index) => {
      if (action.kind !== "video-start" && action.kind !== "video-stop") return;
      boundaries.push({
        time_s: waypointTime,
        mode: action.kind === "video-start" ? "start" : "stop",
        action_id: textValue(action.id, "action_" + waypointId + "_video_" + (index + 1)),
        trigger: action.kind,
      });
    });
  }

  for (const flow of asRecords(mission.aiWorkflows)) {
    const startWaypointId = textValue(flow.startWaypointId, "");
    const startTime = waypointTimes.get(startWaypointId);
    if (startTime === undefined) continue;
    // The generated Leeville report follows the successful detection branch.
    const successfulActions = asRecords(flow.ifActions);
    const recordingOff = successfulActions.find(
      (action) => action.kind === "camera-trigger" && action.mode === "recording-off",
    );
    const stopTime = recordingOff
      ? (waypointTimes.get(textValue(flow.stopWaypointId, "")) ?? missionEndSeconds)
      : missionEndSeconds;
    successfulActions.forEach((action, index) => {
      if (action.kind !== "camera-trigger" || (action.mode !== "recording-on" && action.mode !== "recording-off"))
        return;
      const starts = action.mode === "recording-on";
      boundaries.push({
        time_s: starts ? startTime : stopTime,
        mode: starts ? "start" : "stop",
        action_id: textValue(action.id, "action_" + textValue(flow.id) + "_recording_" + (index + 1)),
        workflow_id: textValue(flow.id, ""),
        trigger: "camera " + action.mode,
      });
    });
  }

  boundaries.sort((left, right) => left.time_s - right.time_s);
  const segments: RecordingSegment[] = [];
  let active: RecordingBoundary | null = null;
  for (const boundary of boundaries) {
    if (boundary.mode === "start") {
      if (active === null) active = boundary;
      continue;
    }
    if (!active || boundary.time_s <= active.time_s) continue;
    segments.push({
      start_s: active.time_s,
      end_s: boundary.time_s,
      action_id: active.action_id,
      ...(active.workflow_id ? { workflow_id: active.workflow_id } : {}),
      trigger: active.trigger,
    });
    active = null;
  }
  if (active && missionEndSeconds > active.time_s) {
    segments.push({
      start_s: active.time_s,
      end_s: missionEndSeconds,
      action_id: active.action_id,
      ...(active.workflow_id ? { workflow_id: active.workflow_id } : {}),
      trigger: active.trigger,
    });
  }
  return segments;
}
