import type { WorldRevisionParams, WorldVec3 } from "@/domain/world-management";
import type { WorkspaceWorldRecord } from "@/features/library/database/workspace-resources-store";
import { normalizeWorldRevisionParams } from "@/domain/world-management";
import { worldRevisionFor } from "@/features/library/database/world-management-store";
import type { WorldCalibrationStep } from "./world-calibration-inspector-types";

const HANDOFF_SCALE_POINTS: WorldVec3[] = [
  { x: 28.45, y: -112.3, z: 4.12 },
  { x: 43.12, y: -112.18, z: 4.09 },
];

export function initialWorldCalibrationParams(world: WorkspaceWorldRecord, revision?: number): WorldRevisionParams {
  const savedRevision = worldRevisionFor(world, revision);
  const params = normalizeWorldRevisionParams(savedRevision.params, world.metrics?.bboxM);
  if (!/leeville pike/i.test(world.name) || savedRevision.summary !== "Initial revision" || params.geo) return params;
  return {
    ...params,
    groundOffsetX: 6,
    groundOffsetY: 150,
    groundOffsetZ: 0,
    groundRollDeg: 0,
    groundTiltDeg: 0,
    groundYawDeg: 0,
    scale: 0.98,
    scalePointsM: HANDOFF_SCALE_POINTS,
    scaleRealDistanceM: 15.2,
    spawnM: { x: -9, y: -4.5, z: 0 },
    geo: { lat: 10.823123, lon: 106.629712, altM: 4, northDeg: 28 },
  };
}

export function isWorldCalibrationStepDirty(
  step: WorldCalibrationStep,
  params: WorldRevisionParams,
  baseline: WorldRevisionParams,
) {
  if (step === "overview") return false;
  if (step === "ground")
    return [
      "groundOffsetX",
      "groundOffsetY",
      "groundOffsetZ",
      "groundRollDeg",
      "groundTiltDeg",
      "groundYawDeg",
      "selectedCandidateId",
    ].some((key) => params[key as keyof WorldRevisionParams] !== baseline[key as keyof WorldRevisionParams]);
  if (step === "scale")
    return (
      params.scale !== baseline.scale ||
      params.scaleRealDistanceM !== baseline.scaleRealDistanceM ||
      JSON.stringify(params.scalePointsM) !== JSON.stringify(baseline.scalePointsM)
    );
  if (step === "location") return JSON.stringify(params.geo) !== JSON.stringify(baseline.geo);
  return (
    JSON.stringify(params.spawnM) !== JSON.stringify(baseline.spawnM) ||
    params.spawnHasCollision !== baseline.spawnHasCollision
  );
}

export function downloadWorldText(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  URL.revokeObjectURL(url);
}
