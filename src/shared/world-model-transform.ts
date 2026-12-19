export interface WorldModelTransform {
  groundOffsetX: number;
  groundOffsetY: number;
  groundOffsetZ: number;
  groundRollDeg: number;
  groundTiltDeg: number;
  groundYawDeg: number;
  scale: number;
  northDeg: number;
}

export interface WorldModelFrame {
  anchor: import("cesium").Cartesian3;
  modelMatrix: import("cesium").Matrix4;
}

export interface WorldSpawnPoint {
  x: number;
  y: number;
  z: number;
}

export interface MissionHomePoint {
  spawn: { x: number; y: number };
  groundElevationM: number;
}

type CesiumNS = typeof import("cesium");
type GeoOrigin = { lat: number; lng: number };

/**
 * Convert world calibration HPR (degrees) to the exact ENU Z-up Euler angles
 * matching Cesium HeadingPitchRoll: R = Rz(-(northDeg + groundYawDeg)) * Ry(-groundTiltDeg) * Rx(groundRollDeg).
 */
export function worldTransformToEnuEulerRad(worldTransform: WorldModelTransform): {
  x: number;
  y: number;
  z: number;
  order: "ZYX";
} {
  const toRad = Math.PI / 180;
  return {
    x: worldTransform.groundRollDeg * toRad,
    y: -worldTransform.groundTiltDeg * toRad,
    z: -(worldTransform.northDeg + worldTransform.groundYawDeg) * toRad,
    order: "ZYX",
  };
}

function normalizeAngleDeg(deg: number): number {
  const wrapped = ((((deg + 180) % 360) + 360) % 360) - 180;
  return Object.is(wrapped, -0) ? 0 : wrapped;
}

/** Inverse of worldTransformToEnuEulerRad for TransformControls mouseUp readback. */
export function enuEulerRadToWorldGroundRotationDeg(
  euler: { x: number; y: number; z: number },
  northDeg: number,
): Pick<WorldModelTransform, "groundRollDeg" | "groundTiltDeg" | "groundYawDeg"> {
  const toDeg = 180 / Math.PI;
  return {
    groundRollDeg: normalizeAngleDeg(euler.x * toDeg),
    groundTiltDeg: normalizeAngleDeg(-euler.y * toDeg),
    groundYawDeg: normalizeAngleDeg(-euler.z * toDeg - northDeg),
  };
}

/** Build the exact calibrated matrix used by Mission Design's World GLB. */
export function createWorldModelFrame(
  Cesium: CesiumNS,
  origin: GeoOrigin,
  worldTransform?: WorldModelTransform,
): WorldModelFrame {
  const anchor = Cesium.Cartesian3.fromDegrees(origin.lng, origin.lat, worldTransform?.groundOffsetZ ?? 0);
  const enuOrigin = Cesium.Cartesian3.fromDegrees(origin.lng, origin.lat, 0);
  const enuFrame = Cesium.Transforms.eastNorthUpToFixedFrame(enuOrigin);
  if (!worldTransform) {
    return { anchor, modelMatrix: enuFrame };
  }
  const safeScale = Math.max(0.000001, worldTransform.scale);
  const rotation = Cesium.Quaternion.fromHeadingPitchRoll(
    new Cesium.HeadingPitchRoll(
      Cesium.Math.toRadians(worldTransform.northDeg + worldTransform.groundYawDeg),
      Cesium.Math.toRadians(worldTransform.groundTiltDeg),
      Cesium.Math.toRadians(worldTransform.groundRollDeg),
    ),
  );
  const localTransform = Cesium.Matrix4.fromTranslationRotationScale(
    new Cesium.TranslationRotationScale(
      new Cesium.Cartesian3(worldTransform.groundOffsetX, worldTransform.groundOffsetY, worldTransform.groundOffsetZ),
      rotation,
      new Cesium.Cartesian3(safeScale, safeScale, safeScale),
    ),
  );
  const modelMatrix = Cesium.Matrix4.multiply(enuFrame, localTransform, new Cesium.Matrix4());
  return { anchor, modelMatrix };
}

/** Convert model-local (glTF Y-up) spawn through the rendered matrix into mission ENU. */
export function worldSpawnToMissionHome(
  Cesium: CesiumNS,
  origin: GeoOrigin,
  worldTransform: WorldModelTransform,
  spawnM: WorldSpawnPoint,
): MissionHomePoint {
  const { modelMatrix } = createWorldModelFrame(Cesium, origin, worldTransform);
  // Rx(+90°) Y-up -> Z-up: matches Cesium Axis.Y_UP_TO_Z_UP (upAxis: Y, forwardAxis: X)
  // and World Editor's fixed gltfAxisFix rotation.
  const zUpPoint = new Cesium.Cartesian3(spawnM.x, -spawnM.z, spawnM.y);
  const worldPoint = Cesium.Matrix4.multiplyByPoint(modelMatrix, zUpPoint, new Cesium.Cartesian3());
  const missionAnchor = Cesium.Cartesian3.fromDegrees(origin.lng, origin.lat, 0);
  const missionFrame = Cesium.Transforms.eastNorthUpToFixedFrame(missionAnchor);
  const inverseMissionFrame = Cesium.Matrix4.inverse(missionFrame, new Cesium.Matrix4());
  const missionEnu = Cesium.Matrix4.multiplyByPoint(inverseMissionFrame, worldPoint, new Cesium.Cartesian3());
  return {
    spawn: { x: missionEnu.x, y: missionEnu.y },
    groundElevationM: missionEnu.z,
  };
}
