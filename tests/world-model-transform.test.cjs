const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const THREE = require("three");
const {
  createWorldModelFrame,
  enuEulerRadToWorldGroundRotationDeg,
  worldSpawnToMissionHome,
  worldTransformToEnuEulerRad,
} = require("../src/shared/world-model-transform.ts");

const ORIGIN = { lat: 10.823123, lng: 106.629712 };

async function loadCesiumMathSubset() {
  const base = "../node_modules/@cesium/engine/Source";
  const [Axis, Cartesian3, HeadingPitchRoll, CesiumMath, Matrix4, Quaternion, Transforms, TranslationRotationScale] =
    await Promise.all([
      import(`${base}/Scene/Axis.js`),
      import(`${base}/Core/Cartesian3.js`),
      import(`${base}/Core/HeadingPitchRoll.js`),
      import(`${base}/Core/Math.js`),
      import(`${base}/Core/Matrix4.js`),
      import(`${base}/Core/Quaternion.js`),
      import(`${base}/Core/Transforms.js`),
      import(`${base}/Core/TranslationRotationScale.js`),
    ]);
  return {
    Axis: Axis.default,
    Cartesian3: Cartesian3.default,
    HeadingPitchRoll: HeadingPitchRoll.default,
    Math: CesiumMath.default,
    Matrix4: Matrix4.default,
    Quaternion: Quaternion.default,
    Transforms: Transforms.default,
    TranslationRotationScale: TranslationRotationScale.default,
  };
}

function projectInWorldEditor(worldTransform, spawnM) {
  const worldNorthGroup = new THREE.Group();
  const gltfAxisFix = new THREE.Group();
  gltfAxisFix.rotation.set(Math.PI / 2, 0, 0);
  worldNorthGroup.add(gltfAxisFix);

  const euler = worldTransformToEnuEulerRad(worldTransform);
  worldNorthGroup.rotation.set(euler.x, euler.y, euler.z, euler.order);
  worldNorthGroup.position.set(
    worldTransform.groundOffsetX,
    worldTransform.groundOffsetY,
    worldTransform.groundOffsetZ,
  );
  worldNorthGroup.scale.setScalar(Math.max(0.000001, worldTransform.scale));
  worldNorthGroup.updateMatrixWorld(true);

  const p = new THREE.Vector3(spawnM.x, spawnM.y, spawnM.z).applyMatrix4(gltfAxisFix.matrixWorld);
  return { spawn: { x: p.x, y: p.y }, groundElevationM: p.z };
}

function assertClose(actual, expected, eps = 1e-4, label = "") {
  assert.ok(
    Math.abs(actual - expected) <= eps,
    `${label}: expected ${expected}, got ${actual} (diff ${Math.abs(actual - expected)})`,
  );
}

test("uncalibrated glTF Y-up spawn converts to ENU Z-up consistently between Three.js and Cesium", async () => {
  const Cesium = await loadCesiumMathSubset();
  const transform = {
    groundOffsetX: 0,
    groundOffsetY: 0,
    groundOffsetZ: 0,
    groundRollDeg: 0,
    groundTiltDeg: 0,
    groundYawDeg: 0,
    scale: 1,
    northDeg: 0,
  };
  const spawnM = { x: 34.8, y: 4.6, z: 34.7 };
  const cesiumHome = worldSpawnToMissionHome(Cesium, ORIGIN, transform, spawnM);
  const editorHome = projectInWorldEditor(transform, spawnM);

  assertClose(cesiumHome.spawn.x, 34.8, 1e-4, "cesium x");
  assertClose(cesiumHome.spawn.y, -34.7, 1e-4, "cesium y");
  assertClose(cesiumHome.groundElevationM, 4.6, 1e-4, "cesium elevation");
  assertClose(cesiumHome.spawn.x, editorHome.spawn.x, 1e-4, "parity x");
  assertClose(cesiumHome.spawn.y, editorHome.spawn.y, 1e-4, "parity y");
  assertClose(cesiumHome.groundElevationM, editorHome.groundElevationM, 1e-4, "parity elevation");
});

test("calibrated transform (offset, north, roll, pitch, yaw, scale) matches World Editor and Cesium", async () => {
  const Cesium = await loadCesiumMathSubset();
  const transform = {
    groundOffsetX: 12.5,
    groundOffsetY: -8.25,
    groundOffsetZ: 3.4,
    groundRollDeg: 7.5,
    groundTiltDeg: -11.2,
    groundYawDeg: 23.8,
    scale: 1.35,
    northDeg: 28,
  };
  const spawnM = { x: 34.8, y: 4.6, z: 34.7 };
  const cesiumHome = worldSpawnToMissionHome(Cesium, ORIGIN, transform, spawnM);
  const editorHome = projectInWorldEditor(transform, spawnM);

  assertClose(cesiumHome.spawn.x, editorHome.spawn.x, 1e-4, "parity x");
  assertClose(cesiumHome.spawn.y, editorHome.spawn.y, 1e-4, "parity y");
  assertClose(cesiumHome.groundElevationM, editorHome.groundElevationM, 1e-4, "parity elevation");

  const { modelMatrix } = createWorldModelFrame(Cesium, ORIGIN, transform);
  const modelPoint = Cesium.Matrix4.multiplyByPoint(
    Cesium.Matrix4.multiplyTransformation(modelMatrix, Cesium.Axis.Y_UP_TO_Z_UP, new Cesium.Matrix4()),
    new Cesium.Cartesian3(spawnM.x, spawnM.y, spawnM.z),
    new Cesium.Cartesian3(),
  );
  const invEnu = Cesium.Matrix4.inverse(
    Cesium.Transforms.eastNorthUpToFixedFrame(Cesium.Cartesian3.fromDegrees(ORIGIN.lng, ORIGIN.lat, 0)),
    new Cesium.Matrix4(),
  );
  const modelEnu = Cesium.Matrix4.multiplyByPoint(invEnu, modelPoint, new Cesium.Cartesian3());
  assertClose(modelEnu.x, cesiumHome.spawn.x, 1e-4, "model x");
  assertClose(modelEnu.y, cesiumHome.spawn.y, 1e-4, "model y");
  assertClose(modelEnu.z, cesiumHome.groundElevationM, 1e-4, "model z");
});

test("ENU Euler round-trips World Editor TransformControls rotation readback", () => {
  const cases = [
    { northDeg: 0, groundRollDeg: 0, groundTiltDeg: 0, groundYawDeg: 0 },
    { northDeg: 28, groundRollDeg: 10, groundTiltDeg: -15, groundYawDeg: 40 },
    { northDeg: -150, groundRollDeg: -22.5, groundTiltDeg: 8.2, groundYawDeg: 120 },
  ];
  for (const input of cases) {
    const euler = worldTransformToEnuEulerRad({
      groundOffsetX: 0,
      groundOffsetY: 0,
      groundOffsetZ: 0,
      scale: 1,
      ...input,
    });
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(euler.x, euler.y, euler.z, euler.order));
    const readback = enuEulerRadToWorldGroundRotationDeg(new THREE.Euler().setFromQuaternion(q, "ZYX"), input.northDeg);
    assertClose(readback.groundRollDeg, input.groundRollDeg, 1e-6, "roll");
    assertClose(readback.groundTiltDeg, input.groundTiltDeg, 1e-6, "tilt");
    assertClose(readback.groundYawDeg, input.groundYawDeg, 1e-6, "yaw");
  }
});

test("Cesium world GLB loader disables default Z_UP_TO_X_UP axis correction", () => {
  const src = fs.readFileSync(path.join(__dirname, "../src/features/scene/load-world-glb-model.ts"), "utf8");
  assert.match(src, /upAxis:\s*Cesium\.Axis\.Y/);
  assert.match(src, /forwardAxis:\s*Cesium\.Axis\.X/);
});
