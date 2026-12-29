import type { MissionInsightSample } from "./mission-insights-data";
import { findMissionRecord, loadProjects } from "@/features/library/database/store";
import leevilleMissionSeed from "@/features/library/database/seeds/missions/leeville-pike-flight.json";
import { asRecord, asRecords, numberValue, textValue } from "./mission-insights-report-data-format";
import type { JsonRecord } from "./mission-insights-report-data-types";
import { createMissionAiData } from "./mission-insights-report-data-ai";
import { missionRecordingSegments } from "./mission-insights-report-data-recording";

export function missionReportForSample(sample: MissionInsightSample, source: JsonRecord): JsonRecord | null {
  if (sample.missionId && typeof window !== "undefined") {
    const savedMission = findMissionRecord(loadProjects(), sample.missionId)?.mission;
    const seededRunMission =
      sample.runId === "sim_leeville_pike_flight_2" && sample.missionId === "m-local-mwgqzezc-101"
        ? asRecord(leevilleMissionSeed)
        : null;
    if (seededRunMission || savedMission?.missionData) {
      try {
        const mission = seededRunMission ?? asRecord(JSON.parse(savedMission!.missionData!));
        const waypoints = asRecords(mission.waypoints)
          .sort((a, b) => (numberValue(a.seq) ?? 0) - (numberValue(b.seq) ?? 0))
          .map((waypoint, index) => ({
            waypoint_id: textValue(waypoint.id, `wp-${index + 1}`),
            index: index + 1,
            x_m: numberValue(waypoint.x) ?? 0,
            y_m: numberValue(waypoint.y) ?? 0,
            z_m: numberValue(waypoint.z) ?? 0,
            reached: true,
            route_id: textValue(waypoint.routeId, ""),
            generated_by_area: textValue(waypoint.generatedByArea, ""),
            actions: asRecords(waypoint.actions),
          }));
        const speed = Math.max(numberValue(mission.targetSpeedMS) ?? 2, 0.5);
        let elapsed = 0;
        let distance = 0;
        const spawn = asRecord(mission.spawn);
        const spawnPoint = {
          x_m: numberValue(spawn.x) ?? 0,
          y_m: numberValue(spawn.y) ?? 0,
          z_m: 0,
        };
        const samples = [{ t_s: 0, ...spawnPoint }];
        const waypointTimes = new Map<string, number>();
        waypoints.forEach((waypoint) => {
          const previous = samples.at(-1)!;
          const segmentDistance = Math.hypot(
            waypoint.x_m - previous.x_m,
            waypoint.y_m - previous.y_m,
            waypoint.z_m - previous.z_m,
          );
          distance += segmentDistance;
          elapsed += segmentDistance / speed;
          samples.push({
            t_s: elapsed,
            x_m: waypoint.x_m,
            y_m: waypoint.y_m,
            z_m: waypoint.z_m,
          });
          waypointTimes.set(waypoint.waypoint_id, elapsed);
        });
        const lastWaypoint = samples.at(-1)!;
        const landingDistance = Math.hypot(
          spawnPoint.x_m - lastWaypoint.x_m,
          spawnPoint.y_m - lastWaypoint.y_m,
          spawnPoint.z_m - lastWaypoint.z_m,
        );
        distance += landingDistance;
        elapsed += landingDistance / speed;
        samples.push({ t_s: elapsed, ...spawnPoint });
        const areas = asRecords(mission.areas);
        const missionAreas = areas.map((area) => ({
          area_id: textValue(area.id),
          label: textValue(area.label, "Survey area"),
          shape: textValue(area.shape, "polygon"),
          polygon_m: (() => {
            const points = asRecords(area.points).map((point) => {
              const value = asRecord(point);
              return [numberValue(value.x) ?? 0, numberValue(value.y) ?? 0];
            });
            const center = asRecord(area.center);
            const radius = numberValue(area.radiusM);
            if (points.length > 2 || area.shape !== "cylinder" || radius === null) return points;
            return Array.from({ length: 48 }, (_, index) => {
              const angle = (index / 48) * Math.PI * 2;
              return [
                (numberValue(center.x) ?? 0) + Math.cos(angle) * radius,
                (numberValue(center.y) ?? 0) + Math.sin(angle) * radius,
              ];
            });
          })(),
        }));
        const missionAvoids = asRecords(mission.avoids).map((avoid) => ({
          avoid_id: textValue(avoid.id),
          label: textValue(avoid.label, "Avoid zone"),
          type: textValue(avoid.type, "obstacle"),
          polygon_m: asRecords(avoid.points).map((point) => {
            const value = asRecord(point);
            return [numberValue(value.x) ?? 0, numberValue(value.y) ?? 0];
          }),
        }));
        const fieldPolygon = missionAreas[0]?.polygon_m ?? [];
        const photoPoints = waypoints.filter((waypoint) => waypoint.actions.some((action) => action.kind === "photo"));
        const images = photoPoints.map((point, index) => {
          const action = point.actions.find((item) => item.kind === "photo") ?? {};
          const area = areas.find((item) => item.id === point.generated_by_area);
          const route = asRecords(mission.routes).find((item) => item.id === point.route_id);
          const gimbalPitch =
            numberValue(action.gimbalPitchDeg) ??
            numberValue(asRecord(area?.reconnaissance).gimbalPitchDeg) ??
            numberValue(asRecord(route?.reconnaissance).gimbalPitchDeg) ??
            -90;
          return {
            artifact_id: `art_leeville_capture_${String(index + 1).padStart(3, "0")}`,
            type: "image",
            role: "observed",
            uri: `sample://leeville/capture-${String(index + 1).padStart(3, "0")}.jpg`,
            media_type: "image/jpeg",
            size_bytes: 0,
            created_by: {
              producer_type: "platform",
              component: "camera-recorder",
            },
            context: {
              action_id: textValue(action.id),
              waypoint_id: point.waypoint_id,
            },
            derived_from: [],
            availability: {
              state: "local",
              location: `sample://leeville/captures/capture-${String(index + 1).padStart(3, "0")}.jpg`,
            },
            metadata: {
              width_px: 1920,
              height_px: 1080,
              preview: `../leeville/capture-${String(index + 1).padStart(3, "0")}.jpg`,
              capture_time_s: waypointTimes.get(point.waypoint_id) ?? 0,
              capture_pose: {
                frame_id: "world_enu",
                x_m: point.x_m,
                y_m: point.y_m,
                z_m: point.z_m,
              },
              gimbal_pitch_deg: gimbalPitch,
              file: {
                name: `capture-${String(index + 1).padStart(3, "0")}.jpg`,
                kind: "JPEG image",
                device_make: "SkyTrack",
                device_model: "Mini-Pro simulated camera",
              },
            },
            local_path: `sample://leeville/captures/capture-${String(index + 1).padStart(3, "0")}.jpg`,
          };
        });
        const {
          aiSnapshotPoints,
          configuredModels,
          aiModel,
          aiSnapshotImages,
          detectionRecords,
          detectionsGeo,
          aiActions,
          aiInvocations,
        } = createMissionAiData(mission, waypoints, waypointTimes, areas, sample.runId ?? "", sample.missionId ?? "");
        const takeoffSeconds = waypointTimes.get(waypoints.at(0)?.waypoint_id ?? "") ?? 0;
        const lastWaypointSeconds = waypointTimes.get(waypoints.at(-1)?.waypoint_id ?? "") ?? 0;
        const takeoffAltitude = numberValue(mission.takeoffAltM) ?? 12;
        const recordings = missionRecordingSegments(mission, waypoints, waypointTimes, elapsed).map(
          (segment, index) => {
            const number = String(index + 1).padStart(3, "0");
            const artifactId = "art_leeville_recording_" + number;
            const durationMs = (segment.end_s - segment.start_s) * 1000;
            const encodedLeevilleRecording =
              sample.runId === "sim_leeville_pike_flight_2" &&
              sample.missionId === "m-local-mwgqzezc-101" &&
              number === "001";
            const localVideoPath = encodedLeevilleRecording
              ? "/demo-assets/leeville/flight-recording-001.mp4"
              : `sample://leeville/flight-recording-${number}.mp4`;
            return {
              artifact: {
                artifact_id: artifactId,
                type: "video",
                role: "observed",
                uri: localVideoPath,
                media_type: "video/mp4",
                size_bytes: encodedLeevilleRecording ? 16668284 : 0,
                created_by: {
                  producer_type: "platform",
                  component: "camera-recorder",
                },
                context: {
                  action_id: segment.action_id,
                  ...(segment.workflow_id ? { workflow_id: segment.workflow_id } : {}),
                },
                derived_from: [],
                availability: {
                  state: "local",
                  location: localVideoPath,
                },
                metadata: {
                  start_time_s: segment.start_s,
                  duration_ms: encodedLeevilleRecording ? 61933.333 : durationMs,
                  codec: "h264",
                  width_px: encodedLeevilleRecording ? 960 : 1920,
                  height_px: encodedLeevilleRecording ? 540 : 1080,
                  ...(encodedLeevilleRecording
                    ? {
                        frame_rate: 30,
                        frame_count: 1858,
                        annotation_uri: "/demo-assets/leeville/flight-recording-001.annotations.json",
                        annotation_format: "skytrack.embedded-video-detections.v1",
                      }
                    : {}),
                  poster: "sample://leeville/recordings/flight-recording-" + number + ".jpg",
                  file: {
                    name: "flight-recording-" + number + ".mp4",
                    kind: "MPEG-4 movie",
                    device_make: "SkyTrack",
                    device_model: "Mini-Pro simulated camera",
                    duration_ms: encodedLeevilleRecording ? 61933.333 : durationMs,
                    codec: "H.264",
                  },
                },
                local_path: localVideoPath,
              },
              action: {
                action_id: segment.action_id,
                type: "capture.video",
                name: "Record flight video",
                status: "completed",
                t0_s: segment.start_s,
                t1_s: segment.end_s,
                inputs: {
                  ...(segment.workflow_id ? { workflow_id: segment.workflow_id } : {}),
                  trigger: segment.trigger,
                },
                outputs: { video_artifact_id: artifactId },
              },
            };
          },
        );
        return {
          ...source,
          report_id: `rpt_${sample.missionId}_simulated`,
          source: { kind: "simulation", label: "SkyTrack Mission Studio" },
          run: {
            ...asRecord(source.run),
            run_id: sample.runId ?? `sim_${sample.missionId}`,
            run_name: sample.runLabel,
            status: "completed",
            duration_ms: elapsed * 1000,
          },
          ai_models: aiSnapshotPoints.length ? [aiModel, ...configuredModels] : [],
          diagnostics: { items: [] },
          event_streams: [],
          invocations: aiInvocations,
          outputs: [],
          expected_outputs: [],
          executions: [
            {
              execution_id: `exec_${sample.missionId}_simulated`,
              status: "completed",
              actions: [
                {
                  action_id: `action_${sample.missionId}_takeoff`,
                  type: "navigation.takeoff",
                  name: "Take off",
                  status: "completed",
                  t0_s: 0,
                  t1_s: takeoffSeconds,
                  inputs: { target_altitude_m: takeoffAltitude },
                },
                {
                  action_id: `action_${sample.missionId}_waypoints`,
                  type: "navigation.waypoints",
                  name: `Fly mission path (${waypoints.length} waypoints)`,
                  status: "completed",
                  t0_s: takeoffSeconds,
                  t1_s: lastWaypointSeconds,
                  inputs: {
                    waypoints: waypoints.length,
                    speed_mps: speed,
                  },
                },
                ...recordings.map((recording) => recording.action),
                ...aiActions,
                {
                  action_id: `action_${sample.missionId}_land`,
                  type: "navigation.land",
                  name: "Return and land",
                  status: "completed",
                  t0_s: lastWaypointSeconds,
                  t1_s: elapsed,
                  inputs: {},
                },
              ],
            },
          ],
          scenario: { world_id: textValue(mission.worldId, sample.world) },
          field: {
            label: sample.world,
            polygon_m: fieldPolygon,
            areas: missionAreas,
            avoids: missionAvoids,
            routes: asRecords(mission.routes).map((route) => ({
              route_id: textValue(route.id),
              label: textValue(route.label, "Route"),
              waypoint_ids: waypoints
                .filter((waypoint) => waypoint.route_id === route.id)
                .map((waypoint) => waypoint.waypoint_id),
            })),
            pad: {
              x_m: numberValue(spawn.x) ?? 0,
              y_m: numberValue(spawn.y) ?? 0,
              z_m: 0,
            },
          },
          waypoints,
          detections_geo: detectionsGeo,
          flight_path: {
            samples,
            distance_m: distance,
            max_altitude_m: Math.max(0, ...waypoints.map((point) => point.z_m)),
            touchdown: {
              x_m: spawnPoint.x_m,
              y_m: spawnPoint.y_m,
              z_m: 0,
              distance_from_pad_m: 0,
            },
            last_position: samples.at(-1) ?? {},
          },
          artifacts: [
            ...images,
            ...aiSnapshotImages,
            ...detectionRecords,
            ...recordings.map((recording) => recording.artifact),
          ],
        };
      } catch {
        return source;
      }
    }
  }
  return null;
}
