const test = require("node:test");
const assert = require("node:assert/strict");
const { queryWorldSurfaceRay } = require("../src/domain/exclusion-surface-query.ts");
const identity = { worldId: "w", revisionId: "r", assetId: "a", transformKey: "t" };
const triangle = (z, primitiveId) => ({
  a: { x: -10, y: -10, z },
  b: { x: 10, y: -10, z },
  c: { x: 0, y: 10, z },
  primitiveId,
  triangleIndex: 0,
});
const mesh = (...triangles) => ({ frame: "MISSION_ENU_METERS", identity, triangles });
const ray = (z, dz) => ({ origin: { x: 0, y: 0, z }, direction: { x: 0, y: 0, z: dz } });

test("inside tunnel ray selects road while exterior ray selects roof at identical XY", () => {
  const source = mesh(triangle(6, "roof"), triangle(0, "road"));
  const inside = queryWorldSurfaceRay(source, ray(2, -3));
  assert.equal(inside.ok, true);
  assert.equal(inside.hit.primitiveId, "road");
  assert.equal(inside.hit.distanceM, 2);
  assert.deepEqual(inside.hit.position, { x: 0, y: 0, z: 0 });
  assert.deepEqual(inside.hit.barycentric, [0.25, 0.25, 0.5]);
  assert.equal(inside.hit.identity, identity);
  assert.equal(queryWorldSurfaceRay(source, ray(10, -1)).hit.primitiveId, "roof");
});

test("wall queries preserve all three dimensions and support explicit face policies", () => {
  const wall = mesh({
    a: { x: 2, y: -2, z: 0 },
    b: { x: 2, y: 2, z: 0 },
    c: { x: 2, y: 0, z: 4 },
    primitiveId: "wall",
    triangleIndex: 3,
  });
  const hit = queryWorldSurfaceRay(wall, { origin: { x: 0, y: 0, z: 1 }, direction: { x: 2, y: 0, z: 0 } });
  assert.equal(hit.hit.side, "back");
  assert.deepEqual(hit.hit.position, { x: 2, y: 0, z: 1 });
  assert.deepEqual(hit.hit.normal, { x: 1, y: 0, z: 0 });
  assert.equal(queryWorldSurfaceRay(mesh(triangle(0, "floor")), ray(-1, 1), { side: "front" }).hit, null);
  assert.equal(queryWorldSurfaceRay(mesh(triangle(0, "floor")), ray(-1, 1), { side: "back" }).hit.side, "back");
});

test("misses, positive distance bounds and equal-hit source ordering are deterministic", () => {
  const source = mesh(triangle(0, "first"), triangle(0, "second"));
  assert.equal(queryWorldSurfaceRay(source, ray(2, -1)).hit.primitiveId, "first");
  assert.equal(queryWorldSurfaceRay(source, ray(2, -1), { maxDistanceM: 1 }).hit, null);
  assert.equal(queryWorldSurfaceRay(source, ray(2, -1), { minDistanceM: 2 }).hit, null);
  assert.equal(queryWorldSurfaceRay(source, ray(0, -1)).hit, null);
  assert.equal(queryWorldSurfaceRay(source, ray(2, 1)).hit, null);
  assert.equal(
    queryWorldSurfaceRay(source, { origin: { x: 30, y: 0, z: 2 }, direction: { x: 0, y: 0, z: -1 } }).hit,
    null,
  );
});

test("invalid inputs return explicit failures without altering caller records", () => {
  const source = mesh(triangle(0, "floor"));
  const original = JSON.stringify(source);
  assert.equal(queryWorldSurfaceRay(source, ray(2, 0)).error, "INVALID_RAY");
  assert.equal(queryWorldSurfaceRay(source, ray(NaN, -1)).error, "INVALID_RAY");
  assert.equal(queryWorldSurfaceRay(source, ray(2, -1), { minDistanceM: -1 }).error, "INVALID_OPTIONS");
  assert.equal(queryWorldSurfaceRay({ ...source, frame: "AGL" }, ray(2, -1)).error, "INVALID_MESH");
  const degenerate = triangle(0, "bad");
  degenerate.c = degenerate.a;
  assert.equal(queryWorldSurfaceRay(mesh(degenerate), ray(2, -1)).error, "INVALID_MESH");
  const nonfinite = triangle(0, "bad");
  nonfinite.a.x = Infinity;
  assert.equal(queryWorldSurfaceRay(mesh(nonfinite), ray(2, -1)).error, "INVALID_MESH");
  assert.equal(JSON.stringify(source), original);
});
