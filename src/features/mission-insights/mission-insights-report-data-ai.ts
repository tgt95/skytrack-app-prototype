import leevilleVideoAnnotations from "../../../public/demo-assets/leeville/flight-recording-001.annotations.json";
import { loadWorkspaceResources } from "@/features/library/database/workspace-resources-store";
import { asRecord, asRecords, numberValue, textValue } from "./mission-insights-report-data-format";
import type { JsonRecord } from "./mission-insights-report-data-types";

type MissionWaypoint = { waypoint_id: string; generated_by_area: string; x_m: number; y_m: number; z_m: number };

export function createMissionAiData(
  mission: JsonRecord,
  waypoints: MissionWaypoint[],
  waypointTimes: Map<string, number>,
  areas: JsonRecord[],
  runId: string,
  missionId: string,
) {
  const aiSnapshotPoints = asRecords(mission.aiWorkflows).flatMap((flow) => {
    if (flow.objectClass !== "Building" || !textValue(flow.modelId, "")) return [];
    const action = asRecords(flow.ifActions).find((item) => item.kind === "camera-trigger" && item.mode === "snapshot");
    const point = waypoints.find((item) => item.waypoint_id === textValue(flow.startWaypointId, ""));
    return action && point ? [{ flow, action, point }] : [];
  });
  const modelId = textValue(aiSnapshotPoints[0]?.flow.modelId, "");
  const workspaceModel = loadWorkspaceResources().aiModels.find((model) => model.id === modelId);
  const configuredModels = workspaceModel
    ? loadWorkspaceResources()
        .aiModels.filter(
          (model) =>
            model.workspaceId === workspaceModel.workspaceId && model.id !== modelId && model.status !== "Archived",
        )
        .map((model) => ({
          model_id: model.id,
          name: model.name,
          version: model.version,
          task: model.task || "Not supplied",
          producer_type: model.origin ?? "workspace",
          classes: [],
          invocations: {
            total: 0,
            with_results: 0,
            zero_results: 0,
            failed: 0,
          },
          inputs_processed: 0,
          detections: 0,
          status: "configured_not_invoked",
        }))
    : [];
  const demoInvocationDurationMs = 100;
  const mockDetectionClasses = [["BUILDING"]];
  const mockDetectionClassNames = [...new Set(mockDetectionClasses.flat())];
  const mockDetectionCount = aiSnapshotPoints.reduce(
    (total, _, index) => total + (mockDetectionClasses[index % mockDetectionClasses.length]?.length ?? 0),
    0,
  );
  const aiModel = {
    model_id: modelId,
    name: workspaceModel?.name ?? "Roof inspection v1",
    version: workspaceModel?.version || "",
    task: workspaceModel?.task || "detection",
    producer_type: workspaceModel?.origin ?? "workspace",
    classes: mockDetectionClassNames,
    invocations: {
      total: aiSnapshotPoints.length,
      with_results: aiSnapshotPoints.length,
      zero_results: 0,
      failed: 0,
    },
    inputs_processed: aiSnapshotPoints.length,
    detections: mockDetectionCount,
    mean_duration_ms: demoInvocationDurationMs,
    p95_duration_ms: demoInvocationDurationMs,
    status: "demo results",
  };
  const aiSnapshotImages = aiSnapshotPoints.map(({ flow, action, point }, index) => {
    const artifactId = `art_leeville_ai_snapshot_${textValue(flow.id)}`;
    const sequence = String(index + 1).padStart(3, "0");
    const captureTime = waypointTimes.get(point.waypoint_id) ?? 0;
    const area = areas.find((item) => item.id === point.generated_by_area);
    return {
      artifact_id: artifactId,
      type: "image",
      role: "observed",
      uri: `sample://leeville/ai-capture-${sequence}.jpg`,
      media_type: "image/jpeg",
      size_bytes: 0,
      created_by: {
        producer_type: "platform",
        component: "camera-recorder",
      },
      context: {
        action_id: textValue(action.id),
        workflow_id: textValue(flow.id),
        waypoint_id: point.waypoint_id,
      },
      derived_from: [],
      availability: {
        state: "local",
        location: `sample://leeville/captures/ai-capture-${sequence}.jpg`,
      },
      metadata: {
        width_px: 1920,
        height_px: 1080,
        preview: "../leeville/capture-014.jpg",
        capture_time_s: captureTime,
        capture_pose: {
          frame_id: "world_enu",
          x_m: point.x_m,
          y_m: point.y_m,
          z_m: point.z_m,
        },
        gimbal_pitch_deg: numberValue(asRecord(area?.reconnaissance).gimbalPitchDeg) ?? -90,
        file: {
          name: `ai-capture-${sequence}.jpg`,
          kind: "JPEG image",
          device_make: "SkyTrack",
          device_model: "Mini-Pro simulated camera",
        },
      },
      local_path: `sample://leeville/captures/ai-capture-${sequence}.jpg`,
    };
  });
  const videoAnnotations =
    runId === "sim_leeville_pike_flight_2" && missionId === "m-local-mwgqzezc-101"
      ? asRecord(leevilleVideoAnnotations).embedded_detections_by_frame
      : {};
  const detectionObjectsForImage = (index: number) => {
    const captureTime = numberValue(asRecord(aiSnapshotImages[index]?.metadata).capture_time_s) ?? 0;
    const frame = Math.max(0, Math.min(1857, Math.round((captureTime - 14.386810800173885) * 30)));
    const rows = asRecords(asRecord(videoAnnotations)[String(frame)]);
    return rows.map((row) => {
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
  };
  const detectionRecords = aiSnapshotImages.map((image, index) => {
    const objects = detectionObjectsForImage(index);
    const classes = Object.fromEntries(objects.map(({ class: className }) => [className, 1]));
    return {
      artifact_id: `art_leeville_detection_${String(index + 1).padStart(3, "0")}`,
      type: "detection_result",
      role: "submitted",
      uri: `sample://leeville/detections/building-${String(index + 1).padStart(3, "0")}.json`,
      media_type: "application/json",
      size_bytes: 0,
      created_by: {
        producer_type: "participant_code",
        component: "ai-workflow",
        software: { name: aiModel.name, version: aiModel.version },
      },
      context: {
        action_id: `action_leeville_detect_${String(index + 1).padStart(3, "0")}`,
        workflow_id: textValue(aiSnapshotPoints[index]?.flow.id),
      },
      derived_from: [textValue(image.artifact_id)],
      availability: {
        state: "local",
        location: `sample://leeville/detections/building-${String(index + 1).padStart(3, "0")}.json`,
      },
      metadata: {
        object_count: objects.length,
        classes,
        format: "skytrack.detection.v1",
        geometry: {
          type: "polygon",
          coordinate_space: "image_normalized",
        },
        objects,
      },
      local_path: `sample://leeville/detections/building-${String(index + 1).padStart(3, "0")}.json`,
    };
  });
  const detectionsGeo = aiSnapshotPoints.flatMap(({ flow, point }, index) =>
    detectionObjectsForImage(index).map((object) => ({
      class: object.class,
      confidence: object.confidence,
      x_m: point.x_m,
      y_m: point.y_m,
      z_m: point.z_m,
      source_artifact_id: `art_leeville_ai_snapshot_${textValue(flow.id)}`,
      workflow_id: textValue(flow.id),
      model_id: modelId,
    })),
  );
  const aiActions = aiSnapshotPoints.flatMap(({ flow, action, point }, index) => {
    const sequence = String(index + 1).padStart(3, "0");
    const captureTime = waypointTimes.get(point.waypoint_id) ?? 0;
    return [
      {
        action_id: textValue(action.id),
        type: "capture.image",
        name: `${textValue(flow.label, "AI Flow")} snapshot`,
        status: "completed",
        t0_s: captureTime,
        t1_s: captureTime,
        inputs: { workflow_id: textValue(flow.id) },
        outputs: {
          image_artifact_id: `art_leeville_ai_snapshot_${textValue(flow.id)}`,
        },
      },
      {
        action_id: `action_leeville_detect_${sequence}`,
        type: "perception.detect",
        name: `Detect objects · ${textValue(flow.label, "AI Flow")}`,
        status: "completed",
        t0_s: captureTime,
        t1_s: captureTime + 0.1,
        inputs: {
          workflow_id: textValue(flow.id),
          model_id: modelId,
          object_classes: detectionObjectsForImage(index).map((object) => object.class),
        },
        outputs: {
          detection_artifact_id: `art_leeville_detection_${sequence}`,
        },
      },
    ];
  });
  const aiInvocations = aiSnapshotPoints.map(({ flow, point }, index) => {
    const sequence = String(index + 1).padStart(3, "0");
    return {
      invocation_id: `inv_leeville_building_${sequence}`,
      model_id: modelId,
      input_artifact_id: `art_leeville_ai_snapshot_${textValue(flow.id)}`,
      output_artifact_id: `art_leeville_detection_${sequence}`,
      workflow_id: textValue(flow.id),
      started_s: waypointTimes.get(point.waypoint_id) ?? 0,
      duration_ms: demoInvocationDurationMs,
      result: "with_results",
      result_count: detectionObjectsForImage(index).length,
    };
  });
  return {
    aiSnapshotPoints,
    configuredModels,
    aiModel,
    aiSnapshotImages,
    detectionRecords,
    detectionsGeo,
    aiActions,
    aiInvocations,
  };
}
