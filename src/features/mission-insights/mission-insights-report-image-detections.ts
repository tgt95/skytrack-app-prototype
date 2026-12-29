import leevilleVideoAnnotations from "../../../public/demo-assets/leeville/flight-recording-001.annotations.json";
import type { InsightMedia, JsonRecord } from "./mission-insights-report-data";
import { asRecord, asRecords, numberValue, textValue } from "./mission-insights-report-data";

export function resolveImageDetections(
  selected: InsightMedia,
  report: JsonRecord,
  suppliedDetections: JsonRecord[] = [],
): JsonRecord[] {
  if (selected.kind !== "image") return [];
  if (suppliedDetections.length) return suppliedDetections;

  const linkedObjects = asRecords(asRecord(selected.detection?.metadata).objects);
  if (linkedObjects.length) return linkedObjects;

  const targetRun =
    textValue(asRecord(report.run).run_id) === "sim_leeville_pike_flight_2" &&
    textValue(report.report_id) === "rpt_m-local-mwgqzezc-101_simulated";
  if (!targetRun || !selected.id.startsWith("art_leeville_capture_")) return [];

  const startTime = numberValue(leevilleVideoAnnotations.recording_start_time_s) ?? 0;
  const frame = Math.max(0, Math.min(1857, Math.round(((selected.captureTime ?? 0) - startTime) * 30)));
  return asRecords(asRecord(leevilleVideoAnnotations.embedded_detections_by_frame)[String(frame)]).map((row) => {
    const x = numberValue(row.x) ?? 0;
    const y = numberValue(row.y) ?? 0;
    const width = numberValue(row.width) ?? 0;
    const height = numberValue(row.height) ?? 0;
    return {
      class: "BUILDING",
      confidence: numberValue(row.confidence) ?? 0,
      polygon: [
        [x / 960, y / 540],
        [(x + width) / 960, y / 540],
        [(x + width) / 960, (y + height) / 540],
        [x / 960, (y + height) / 540],
      ],
    };
  });
}
