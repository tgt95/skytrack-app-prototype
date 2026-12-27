const test = require("node:test");
const assert = require("node:assert/strict");
const {
  validateExclusionSolidMesh,
  freezeExclusionSolidMesh,
  classifyExclusionSolidPoint,
  intersectExclusionSolidSegment,
} = require("../src/domain/exclusion-solid-query.ts");
const p = (x, y, z) => ({ x, y, z });
function box(min = [0, 0, 0], size = [10, 10, 10]) {
  const [x, y, z] = min,
    [a, b, c] = size;
  return {
    frame: "MISSION_ENU_METERS",
    vertices: [
      [x, y, z],
      [x + a, y, z],
      [x + a, y + b, z],
      [x, y + b, z],
      [x, y, z + c],
      [x + a, y, z + c],
      [x + a, y + b, z + c],
      [x, y + b, z + c],
    ].map(([x, y, z]) => p(x, y, z)),
    indices: [
      0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7,
    ],
  };
}
function cavityMesh() {
  const outer = box(),
    hole = box([3, 3, 3], [4, 4, 4]);
  const reversed = [];
  for (let i = 0; i < hole.indices.length; i += 3)
    reversed.push(hole.indices[i] + 8, hole.indices[i + 2] + 8, hole.indices[i + 1] + 8);
  return {
    frame: "MISSION_ENU_METERS",
    vertices: [...outer.vertices, ...hole.vertices],
    indices: [...outer.indices, ...reversed],
  };
}
const location = (mesh, point, tolerance) => {
  const result = classifyExclusionSolidPoint(mesh, point, tolerance);
  assert.equal(result.ok, true);
  return result.location;
};
const intersects = (mesh, a, b, tolerance) => {
  const result = intersectExclusionSolidSegment(mesh, a, b, tolerance);
  assert.equal(result.ok, true);
  return result.intersects;
};
test("pure solid validation checks frame, finite data, closed edge incidence and budgets", () => {
  assert.equal(validateExclusionSolidMesh(box()).ok, true);
  assert.equal(validateExclusionSolidMesh({ ...box(), frame: "AGL" }).diagnostic.code, "INVALID_MESH");
  assert.equal(
    validateExclusionSolidMesh({ ...box(), indices: box().indices.slice(3) }).diagnostic.code,
    "NON_MANIFOLD_INPUT",
  );
  const invalid = box();
  invalid.vertices[0].z = NaN;
  assert.equal(validateExclusionSolidMesh(invalid).diagnostic.code, "INVALID_MESH");
  assert.equal(validateExclusionSolidMesh(box(), { maxTriangles: 10 }).diagnostic.code, "GEOMETRY_BUDGET");
  assert.equal(validateExclusionSolidMesh(box(), { maxExtentM: 5 }).diagnostic.code, "GEOMETRY_BUDGET");
  assert.equal(validateExclusionSolidMesh(box(), { maxTriangles: Infinity }).diagnostic.code, "INVALID_QUERY");
});
test("solid membership preserves cavity and two free intervals at identical XY", () => {
  const mesh = cavityMesh();
  assert.equal(validateExclusionSolidMesh(mesh).ok, true);
  assert.equal(location(mesh, p(5, 5, 1)), "INSIDE");
  assert.equal(location(mesh, p(5, 5, 5)), "OUTSIDE");
  assert.equal(location(mesh, p(5, 5, 9)), "INSIDE");
  assert.equal(location(mesh, p(11, 5, 5)), "OUTSIDE");
  assert.equal(location(mesh, p(3, 5, 5)), "BOUNDARY");
});
test("boundary tolerance is explicit and caller geometry stays immutable", () => {
  const mesh = box();
  for (const v of mesh.vertices) Object.freeze(v);
  Object.freeze(mesh.vertices);
  Object.freeze(mesh.indices);
  Object.freeze(mesh);
  const before = JSON.stringify(mesh);
  assert.equal(location(mesh, p(-1e-8, 5, 5), 1e-7), "BOUNDARY");
  assert.equal(location(mesh, p(-1e-8, 5, 5), 0), "OUTSIDE");
  assert.equal(location(mesh, p(1e-8, 5, 5), 0), "INSIDE");
  assert.equal(classifyExclusionSolidPoint(mesh, p(0, 0, NaN)).diagnostic.code, "INVALID_QUERY");
  assert.equal(intersectExclusionSolidSegment(mesh, p(1, 1, 1), p(2, 2, 2), -1).diagnostic.code, "INVALID_QUERY");
  assert.equal(JSON.stringify(mesh), before);
});
test("segments detect thin crossing and include touching/coplanar paths", () => {
  const mesh = box([0, 0, 0], [0.001, 10, 10]);
  assert.equal(intersects(mesh, p(-1, 5, 5), p(1, 5, 5)), true);
  assert.equal(intersects(mesh, p(-1, 5, 11), p(1, 5, 11)), false);
  const cube = box();
  assert.equal(intersects(cube, p(-1, 5, 0), p(11, 5, 0)), true);
  assert.equal(intersects(cube, p(-1, -1, -1), p(0, 0, 0)), true);
  assert.equal(intersects(cube, p(-1, 5, -1e-8), p(11, 5, -1e-8), 1e-7), true);
  assert.equal(intersects(cube, p(-1, 5, -1e-3), p(11, 5, -1e-3), 1e-7), false);
});
test("mutable meshes never reuse stale validation bounds or topology", () => {
  const mesh = box();
  assert.equal(location(mesh, p(105, 5, 5)), "OUTSIDE");
  for (const vertex of mesh.vertices) vertex.x += 100;
  assert.equal(location(mesh, p(105, 5, 5)), "INSIDE");
  mesh.indices[0] = 999;
  assert.equal(validateExclusionSolidMesh(mesh).diagnostic.code, "INVALID_MESH");
  const immutable = freezeExclusionSolidMesh(box());
  assert.equal(Object.isFrozen(immutable.vertices[0]), true);
  assert.equal(location(immutable, p(5, 5, 5)), "INSIDE");
});
test("zero-length and cavity-only segments distinguish actual free space", () => {
  const mesh = cavityMesh();
  assert.equal(intersects(mesh, p(1, 1, 1), p(1, 1, 1)), true);
  assert.equal(intersects(mesh, p(5, 5, 5), p(5, 5, 5)), false);
  assert.equal(intersects(mesh, p(0, 5, 5), p(0, 5, 5)), true);
  assert.equal(intersects(mesh, p(4, 5, 5), p(6, 5, 5)), false);
  assert.equal(intersects(mesh, p(5, 5, 5), p(5, 5, 11)), true);
});
