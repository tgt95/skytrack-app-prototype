const test = require("node:test");
const assert = require("node:assert/strict");
const THREE = require("three");
const { extractWorldSurfaceMesh } = require("../src/shared/world-surface-mesh.ts");
const { worldSpawnToMissionHome } = require("../src/shared/world-model-transform.ts");
const identity = { worldId: "w", revisionId: "r", assetId: "a", transformKey: "t" };
function makeMesh(indexed = false) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 0, -1], 3));
  if (indexed) geometry.setIndex([0, 1, 2]);
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
}
const close = (actual, expected, epsilon = 1e-7) =>
  assert.ok(Math.abs(actual - expected) < epsilon, `${actual} != ${expected}`);

test("indexed and nonindexed extraction applies glTF up-axis and snapshots immutable provenance", () => {
  for (const indexed of [true, false]) {
    const object = makeMesh(indexed);
    const result = extractWorldSurfaceMesh(object, identity);
    assert.equal(result.ok, true);
    const t = result.mesh.triangles[0];
    assert.deepEqual(t.a, { x: 0, y: 0, z: 0 });
    close(t.c.y, 1);
    close(t.c.z, 0);
    assert.equal(t.primitiveId, "root");
    assert.equal(t.triangleIndex, 0);
    assert.notEqual(result.mesh.identity, identity);
    assert.ok(Object.isFrozen(result.mesh.triangles));
    assert.ok(Object.isFrozen(t.a));
  }
});

test("nested local and explicit matrices resolve without updating caller matrices or resources", () => {
  const root = new THREE.Group();
  const parent = new THREE.Group();
  const object = makeMesh(true);
  root.position.set(2, 3, 4);
  parent.position.set(5, 6, 7);
  object.position.set(1, 2, 3);
  root.add(parent);
  parent.add(object);
  const before = root.toJSON();
  const matrixBefore = object.matrixWorld.toArray();
  let disposed = false;
  object.geometry.addEventListener("dispose", () => {
    disposed = true;
  });
  const result = extractWorldSurfaceMesh(root, identity);
  assert.equal(result.ok, true);
  const a = result.mesh.triangles[0].a;
  close(a.x, 8);
  close(a.y, -14);
  close(a.z, 11);
  assert.equal(result.mesh.triangles[0].primitiveId, "root/0/0");
  assert.deepEqual(root.toJSON(), before);
  assert.deepEqual(object.matrixWorld.toArray(), matrixBefore);
  assert.equal(disposed, false);
  object.matrixAutoUpdate = false;
  object.matrix.makeTranslation(10, 0, 0);
  close(extractWorldSurfaceMesh(root, identity).mesh.triangles[0].a.x, 17);
  object.matrixWorldAutoUpdate = false;
  object.matrixWorld.makeTranslation(20, 0, 0);
  close(extractWorldSurfaceMesh(root, identity).mesh.triangles[0].a.x, 20);
});

test("calibrated extraction matches rendered Cesium frame including nested node transform", async () => {
  const base = "../node_modules/@cesium/engine/Source";
  const names = [
    "Cartesian3",
    "HeadingPitchRoll",
    "Math",
    "Matrix4",
    "Quaternion",
    "Transforms",
    "TranslationRotationScale",
  ];
  const modules = await Promise.all(names.map((name) => import(`${base}/Core/${name}.js`)));
  const Cesium = Object.fromEntries(names.map((name, index) => [name, modules[index].default]));
  const calibration = {
    groundOffsetX: 13,
    groundOffsetY: -7,
    groundOffsetZ: 9,
    groundRollDeg: 12,
    groundTiltDeg: -18,
    groundYawDeg: 37,
    scale: 2.4,
    northDeg: 21,
  };
  const root = new THREE.Group();
  const child = makeMesh(true);
  root.add(child);
  root.position.set(3, -4, 5);
  root.rotation.set(0.1, -0.2, 0.3);
  child.position.set(-2, 3, 1);
  const result = extractWorldSurfaceMesh(root, identity, calibration);
  assert.equal(result.ok, true);
  const independent = root.clone(true);
  independent.updateMatrixWorld(true);
  const childCopy = independent.children[0];
  const positions = childCopy.geometry.getAttribute("position");
  for (const [index, key] of ["a", "b", "c"].entries()) {
    const nodePoint = new THREE.Vector3().fromBufferAttribute(positions, index).applyMatrix4(childCopy.matrixWorld);
    const expected = worldSpawnToMissionHome(Cesium, { lat: 10.823123, lng: 106.629712 }, calibration, nodePoint);
    const actual = result.mesh.triangles[0][key];
    close(actual.x, expected.spawn.x, 1e-6);
    close(actual.y, expected.spawn.y, 1e-6);
    close(actual.z, expected.groundElevationM, 1e-6);
  }
});

test("invalid and unsupported meshes fail explicitly rather than yielding partial surfaces", () => {
  const badIndex = makeMesh(true);
  badIndex.geometry.setIndex([0, 1, 50]);
  assert.equal(extractWorldSurfaceMesh(badIndex, identity).error.code, "INVALID_GEOMETRY");
  const degenerate = makeMesh(true);
  degenerate.geometry.setIndex([0, 0, 0]);
  assert.equal(extractWorldSurfaceMesh(degenerate, identity).error.code, "DEGENERATE_TRIANGLE");
  const nonfinite = makeMesh();
  nonfinite.geometry.getAttribute("position").setX(0, Infinity);
  assert.equal(extractWorldSurfaceMesh(nonfinite, identity).error.code, "INVALID_GEOMETRY");
  const morph = makeMesh();
  morph.geometry.morphAttributes.position = [morph.geometry.getAttribute("position")];
  assert.equal(extractWorldSurfaceMesh(morph, identity).error.code, "UNSUPPORTED_GEOMETRY");
  const skinned = new THREE.SkinnedMesh(makeMesh().geometry, new THREE.MeshBasicMaterial());
  assert.equal(extractWorldSurfaceMesh(skinned, identity).error.code, "UNSUPPORTED_GEOMETRY");
  const instanced = new THREE.InstancedMesh(makeMesh().geometry, new THREE.MeshBasicMaterial(), 2);
  assert.equal(extractWorldSurfaceMesh(instanced, identity).error.code, "UNSUPPORTED_GEOMETRY");
  const hidden = makeMesh();
  hidden.visible = false;
  assert.equal(extractWorldSurfaceMesh(hidden, identity).error.code, "EMPTY_MESH");
  assert.equal(extractWorldSurfaceMesh(new THREE.Group(), identity).error.code, "EMPTY_MESH");
  assert.equal(extractWorldSurfaceMesh(makeMesh(), { ...identity, assetId: "" }).error.code, "INVALID_IDENTITY");
  const transform = {
    groundOffsetX: 0,
    groundOffsetY: 0,
    groundOffsetZ: 0,
    groundRollDeg: 0,
    groundTiltDeg: 0,
    groundYawDeg: 0,
    scale: NaN,
    northDeg: 0,
  };
  assert.equal(extractWorldSurfaceMesh(makeMesh(), identity, transform).error.code, "INVALID_TRANSFORM");
});

test("visible material groups and draw ranges determine the extracted source faces", () => {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 0, -1, 0, 2, 0, 1, 2, 0, 0, 2, -1], 3),
  );
  geometry.addGroup(0, 3, 0);
  geometry.addGroup(3, 3, 1);
  const hidden = new THREE.MeshBasicMaterial();
  hidden.visible = false;
  const object = new THREE.Mesh(geometry, [hidden, new THREE.MeshBasicMaterial()]);
  const result = extractWorldSurfaceMesh(object, identity);
  assert.equal(result.ok, true);
  assert.equal(result.mesh.triangles.length, 1);
  assert.equal(result.mesh.triangles[0].triangleIndex, 1);
  close(result.mesh.triangles[0].a.z, 2);
  geometry.setDrawRange(0, 3);
  assert.equal(extractWorldSurfaceMesh(object, identity).error.code, "EMPTY_MESH");
  geometry.setDrawRange(1, 3);
  assert.equal(extractWorldSurfaceMesh(object, identity).error.code, "INVALID_GEOMETRY");
});

test("ROI extraction is conservative, preserves source triangle indices and limits output allocation", () => {
  const root = new THREE.Group();
  root.add(makeMesh(), makeMesh());
  root.children[1].position.x = 100;
  const selected = extractWorldSurfaceMesh(root, identity, undefined, {
    boundsXY: { minX: 99, minY: -1, maxX: 102, maxY: 2 },
    maxTriangles: 1,
  });
  assert.equal(selected.ok, true);
  assert.equal(selected.mesh.triangles.length, 1);
  assert.equal(selected.mesh.triangles[0].primitiveId, "root/1");
  assert.equal(selected.mesh.triangles[0].triangleIndex, 0);
  assert.equal(extractWorldSurfaceMesh(root, identity, undefined, { maxTriangles: 1 }).error.code, "GEOMETRY_BUDGET");
  assert.equal(
    extractWorldSurfaceMesh(root, identity, undefined, { boundsXY: { minX: 50, minY: 50, maxX: 51, maxY: 51 } }).error
      .code,
    "EMPTY_MESH",
  );
  assert.equal(
    extractWorldSurfaceMesh(root, identity, undefined, { boundsXY: { minX: 5, minY: 0, maxX: 1, maxY: 1 } }).error.code,
    "INVALID_GEOMETRY",
  );
  assert.equal(extractWorldSurfaceMesh(root, identity).mesh.triangles.length, 2);
});
