import type { InsightMedia, JsonRecord } from "./mission-insights-report-data";
import {
  asRecord,
  asRecords,
  modelForId,
  numberValue,
  reportArtifacts,
  textValue,
} from "./mission-insights-report-data";
import { missionCapturePreview } from "./mission-insights-simulated-captures";

export const videoSpeedOptions = ["0.5", "1", "2", "4"] as const;
const TIMELINE_MARKER_GAP_PX = 12;

export type VideoTimelineEvent =
  | { type: "capture"; id: string; item: InsightMedia; offset: number; position: number }
  | {
      type: "detection";
      id: string;
      capture: InsightMedia;
      offset: number;
      position: number;
      count: number;
      classes: string[];
      modelName: string;
    };

export type VideoTimelineGroup = { id: string; offset: number; position: number; events: VideoTimelineEvent[] };
export type VideoPlaybackFrame = { id: string; name: string; offset: number; imageUrl: string };
export type CaptureEvent = { type: "capture"; item: InsightMedia; offset: number };
export type DetectionEvent = Omit<Extract<VideoTimelineEvent, { type: "detection" }>, "position">;

export function buildCaptureEvents(
  captureImages: InsightMedia[],
  start: number | null,
  duration: number,
): CaptureEvent[] {
  return start === null
    ? []
    : captureImages.flatMap((item) => {
        const offset = item.captureTime! - start;
        if (offset < 0 || offset > duration) return [];
        return [{ type: "capture" as const, item, offset }];
      });
}

export function buildFlightPlaybackFrames(
  report: JsonRecord,
  start: number | null,
  duration: number,
): VideoPlaybackFrame[] {
  const flightSamples = asRecords(asRecord(report.flight_path).samples);
  return asRecords(report.waypoints).flatMap((waypoint, index) => {
    const sample = flightSamples[index + 1];
    const sampleTime = numberValue(sample?.t_s);
    const imageUrl = missionCapturePreview(`art_leeville_video_frame_${String(index + 1).padStart(3, "0")}`);
    if (start === null || sampleTime === null || !imageUrl) return [];
    const offset = sampleTime - start;
    if (offset < 0 || offset > duration) return [];
    return [
      {
        id: `flight-frame-${index + 1}`,
        name: `Waypoint ${textValue(waypoint.index, String(index + 1))}`,
        offset,
        imageUrl,
      },
    ];
  });
}

export function buildCapturePlaybackFrames(captureEvents: CaptureEvent[]): VideoPlaybackFrame[] {
  return captureEvents
    .flatMap(({ item, offset }) =>
      item.imageUrl ? [{ id: item.id, name: item.name, offset, imageUrl: item.imageUrl }] : [],
    )
    .sort((a, b) => a.offset - b.offset);
}

export function buildDetectionEvents(
  report: JsonRecord,
  captureImages: InsightMedia[],
  start: number | null,
  end: number | null,
): DetectionEvent[] {
  if (start === null || end === null) return [];
  const artifactsById = new Map(reportArtifacts(report).map((artifact) => [textValue(artifact.artifact_id), artifact]));
  return asRecords(report.invocations).flatMap((invocation) => {
    if (invocation.result !== "with_results") return [];
    const startedAt = numberValue(invocation.started_s);
    if (startedAt === null || startedAt < start || startedAt > end) return [];
    const capture = captureImages.find((item) => item.id === textValue(invocation.input_artifact_id));
    if (!capture) return [];
    const detectionArtifact = artifactsById.get(textValue(invocation.output_artifact_id));
    const detectionMetadata = asRecord(detectionArtifact?.metadata);
    const classes = asRecords(detectionMetadata.objects).map((object) => {
      const name = textValue(object.class, "Detected object");
      const confidence = numberValue(object.confidence);
      return confidence === null ? name : `${name} · ${confidence.toFixed(2)}`;
    });
    const model = modelForId(report, textValue(invocation.model_id));
    return [
      {
        type: "detection" as const,
        id: textValue(invocation.invocation_id),
        capture,
        offset: startedAt - start,
        count: numberValue(invocation.result_count) ?? 0,
        classes,
        modelName: textValue(model?.name, "AI model"),
      },
    ];
  });
}

export function buildTimelineEvents(
  captureEvents: CaptureEvent[],
  detectionEvents: DetectionEvent[],
  duration: number,
): VideoTimelineEvent[] {
  return [
    ...captureEvents.map((event) => ({ ...event, id: event.item.id, position: (event.offset / duration) * 100 })),
    ...detectionEvents.map((event) => ({ ...event, position: (event.offset / duration) * 100 })),
  ].sort((a, b) => a.offset - b.offset);
}

export function groupTimelineEvents(
  events: VideoTimelineEvent[],
  duration: number,
  timelineWidth: number,
): VideoTimelineGroup[] {
  return events.reduce<VideoTimelineGroup[]>((groups, event) => {
    const lastGroup = groups[groups.length - 1];
    const pixelGap = lastGroup ? ((event.offset - lastGroup.offset) / duration) * timelineWidth : Infinity;
    const collides =
      lastGroup && (event.offset === lastGroup.offset || (timelineWidth > 0 && pixelGap < TIMELINE_MARKER_GAP_PX));
    if (lastGroup && collides) lastGroup.events.push(event);
    else groups.push({ id: event.id, offset: event.offset, position: event.position, events: [event] });
    return groups;
  }, []);
}
