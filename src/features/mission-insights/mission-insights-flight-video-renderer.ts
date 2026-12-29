import { asRecord, asRecords, numberValue, textValue } from "./mission-insights-report-data-format";
import type { JsonRecord } from "./mission-insights-report-data-types";

export type ProjectedBuildingBox = {
  label: string;
  confidence: number;
  x: number;
  y: number;
  width: number;
  height: number;
};
type FlightSample = { time: number; x: number; y: number; z: number };
type Detection = {
  time: number;
  captureX: number;
  captureY: number;
  confidence: number;
  polygon: Array<[number, number]>;
};

const FRAME_WIDTH = 960;
const FRAME_HEIGHT = 540;
const SENSOR_WIDTH_MM = 36;
const LENS_MM = 29;
const BUILDING_ROOF_HEIGHT_M = 2.5;
const CAMERA_CLEARANCE_M = 4;

function samples(report: JsonRecord): FlightSample[] {
  return asRecords(asRecord(report.flight_path).samples).flatMap((sample) => {
    const time = numberValue(sample.t_s);
    const x = numberValue(sample.x_m);
    const y = numberValue(sample.y_m);
    const z = numberValue(sample.z_m);
    return time === null || x === null || y === null || z === null ? [] : [{ time, x, y, z }];
  });
}

function buildingDetections(report: JsonRecord): Detection[] {
  const invocations = asRecords(report.invocations);
  const artifacts = new Map(asRecords(report.artifacts).map((artifact) => [textValue(artifact.artifact_id), artifact]));
  return invocations.flatMap((invocation) => {
    const time = numberValue(invocation.started_s);
    if (time === null || invocation.result !== "with_results") return [];
    const output = artifacts.get(textValue(invocation.output_artifact_id));
    const input = artifacts.get(textValue(invocation.input_artifact_id));
    const pose = asRecord(asRecord(input?.metadata).capture_pose);
    const captureX = numberValue(pose.x_m);
    const captureY = numberValue(pose.y_m);
    if (captureX === null || captureY === null) return [];
    return asRecords(asRecord(output?.metadata).objects).flatMap((object) => {
      if (textValue(object.class, "").toLowerCase() !== "building") return [];
      const confidence = numberValue(object.confidence);
      const polygon = Array.isArray(object.polygon)
        ? object.polygon.flatMap((point) =>
            Array.isArray(point) && typeof point[0] === "number" && typeof point[1] === "number"
              ? [[point[0], point[1]] as [number, number]]
              : [],
          )
        : [];
      return confidence === null || polygon.length < 3 ? [] : [{ time, captureX, captureY, confidence, polygon }];
    });
  });
}

const mapPoint = (x: number, y: number) => ({ x, y });

function sampleAt(path: FlightSample[], time: number): FlightSample {
  const bounded = Math.max(path[0]!.time, Math.min(path[path.length - 1]!.time, time));
  let nextIndex = path.findIndex((sample) => sample.time >= bounded);
  if (nextIndex < 1) nextIndex = 1;
  const previous = path[nextIndex - 1]!;
  const next = path[nextIndex]!;
  const progress = Math.max(0, Math.min(1, (bounded - previous.time) / Math.max(0.001, next.time - previous.time)));
  return {
    time: bounded,
    x: previous.x + (next.x - previous.x) * progress,
    y: previous.y + (next.y - previous.y) * progress,
    z: previous.z + (next.z - previous.z) * progress,
  };
}

/** Projects report-grounded Building footprints through the recording camera at the requested time. */
export function projectBuildingDetections(
  report: JsonRecord,
  playbackTime: number,
  recordingStart: number,
): ProjectedBuildingBox[] {
  const path = samples(report);
  if (path.length < 2) return [];
  const detections = buildingDetections(report);
  if (
    textValue(asRecord(report.run).run_id) === "sim_leeville_pike_flight_2" &&
    textValue(report.report_id) === "rpt_m-local-mwgqzezc-101_simulated"
  ) {
    // The Leeville recording contains frame-synchronized, pixel-rendered box
    // annotations. Keep the DOM projection empty for this asset so playback
    // never draws a second copy over the encoded boxes.
    return [];
  }
  const absoluteTime = recordingStart + playbackTime;
  const current = sampleAt(path, absoluteTime);
  const headingBefore = sampleAt(path, absoluteTime - 0.65);
  const headingAfter = sampleAt(path, absoluteTime + 0.65);
  const headingX = headingAfter.x - headingBefore.x;
  const headingY = headingAfter.y - headingBefore.y;
  const headingLength = Math.hypot(headingX, headingY) || 1;
  const yaw = Math.atan2(-(headingX / headingLength), headingY / headingLength);
  const right = { x: Math.cos(yaw), y: Math.sin(yaw) };
  const up = { x: -Math.sin(yaw), y: Math.cos(yaw) };
  const cameraPoint = mapPoint(current.x, current.y);
  const targetAltitude = Math.max(0.5, Math.max(CAMERA_CLEARANCE_M, current.z) - BUILDING_ROOF_HEIGHT_M);
  const halfWidth = (targetAltitude * SENSOR_WIDTH_MM) / (2 * LENS_MM);
  const halfHeight = (targetAltitude * ((SENSOR_WIDTH_MM * FRAME_HEIGHT) / FRAME_WIDTH)) / (2 * LENS_MM);

  return detections.flatMap((detection) => {
    const source = mapPoint(detection.captureX, detection.captureY);
    const sourcePose = sampleAt(path, detection.time);
    const sourceBefore = sampleAt(path, detection.time - 0.65);
    const sourceAfter = sampleAt(path, detection.time + 0.65);
    const sourceHeadingLength = Math.hypot(sourceAfter.x - sourceBefore.x, sourceAfter.y - sourceBefore.y) || 1;
    const sourceYaw = Math.atan2(
      -((sourceAfter.x - sourceBefore.x) / sourceHeadingLength),
      (sourceAfter.y - sourceBefore.y) / sourceHeadingLength,
    );
    const sourceRight = { x: Math.cos(sourceYaw), y: Math.sin(sourceYaw) };
    const sourceUp = { x: -Math.sin(sourceYaw), y: Math.cos(sourceYaw) };
    const sourceAltitude = sourcePose.z;
    const sourceCameraAltitude = Math.max(CAMERA_CLEARANCE_M, sourceAltitude);
    const sourceHalfWidth =
      (Math.max(0.5, sourceCameraAltitude - BUILDING_ROOF_HEIGHT_M) * SENSOR_WIDTH_MM) / (2 * LENS_MM);
    const sourceHalfHeight =
      (Math.max(0.5, sourceCameraAltitude - BUILDING_ROOF_HEIGHT_M) *
        ((SENSOR_WIDTH_MM * FRAME_HEIGHT) / FRAME_WIDTH)) /
      (2 * LENS_MM);
    const corners = detection.polygon.map(([u, v]) => {
      const rightOffset = (u - 0.5) * 2 * sourceHalfWidth;
      const upOffset = (0.5 - v) * 2 * sourceHalfHeight;
      const worldX = source.x + sourceRight.x * rightOffset + sourceUp.x * upOffset;
      const worldY = source.y + sourceRight.y * rightOffset + sourceUp.y * upOffset;
      const dx = worldX - cameraPoint.x;
      const dy = worldY - cameraPoint.y;
      return [
        (0.5 + (dx * right.x + dy * right.y) / (2 * halfWidth)) * FRAME_WIDTH,
        (0.5 - (dx * up.x + dy * up.y) / (2 * halfHeight)) * FRAME_HEIGHT,
      ] as const;
    });
    const xs = corners.map(([x]) => x);
    const ys = corners.map(([, y]) => y);
    const left = Math.min(...xs);
    const top = Math.min(...ys);
    const rightEdge = Math.max(...xs);
    const bottom = Math.max(...ys);
    if (rightEdge < 0 || bottom < 0 || left > FRAME_WIDTH || top > FRAME_HEIGHT) return [];
    return [
      {
        label: "BUILDING",
        confidence: detection.confidence,
        x: left,
        y: top,
        width: rightEdge - left,
        height: bottom - top,
      },
    ];
  });
}
