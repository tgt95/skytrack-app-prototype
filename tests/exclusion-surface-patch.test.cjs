const test = require("node:test");
const assert = require("node:assert/strict");
const { selectSurfacePatch } = require("../src/domain/exclusion-surface-patch.ts");
const { queryWorldSurfaceRay } = require("../src/domain/exclusion-surface-query.ts");
const identity = { worldId: "w", revisionId: "r", assetId: "a", transformKey: "t" };
const ring = [
  { x: -1, y: -1 },
  { x: 1, y: -1 },
  { x: 1, y: 1 },
  { x: -1, y: 1 },
];
const tri = (a, b, c, index = 0, primitiveId = "world") => ({ a, b, c, triangleIndex: index, primitiveId });
function road(z = () => 0) {
  const a = { x: -2, y: -2, z: z(-2, -2) },
    b = { x: 2, y: -2, z: z(2, -2) },
    c = { x: 2, y: 2, z: z(2, 2) },
    d = { x: -2, y: 2, z: z(-2, 2) };
  return [tri(a, b, c, 0), tri(a, c, d, 1)];
}
const world = (triangles) => ({ frame: "MISSION_ENU_METERS", identity, triangles });
const seed = (mesh) =>
  queryWorldSurfaceRay(mesh, { origin: { x: -0.3, y: 0.2, z: 10 }, direction: { x: 0, y: 0, z: -1 } }).hit;

test("exact clipping finds interior peak and boundary-created sloping extrema", () => {
  const corners = [
      { x: -2, y: -2, z: 0 },
      { x: 2, y: -2, z: 0 },
      { x: 2, y: 2, z: 0 },
      { x: -2, y: 2, z: 0 },
    ],
    center = { x: 0, y: 0, z: 5 };
  const peak = world(corners.map((p, i) => tri(p, corners[(i + 1) % 4], center, i)));
  const result = selectSurfacePatch(peak, seed(peak), ring);
  assert.equal(result.ok, true);
  assert.equal(result.patch.maxZ, 5);
  assert.equal(result.patch.minZ, 2.5);
  const slope = world(road((x, y) => x + 2 * y));
  const clipped = selectSurfacePatch(slope, seed(slope), ring);
  assert.equal(clipped.ok, true);
  assert.equal(clipped.patch.maxZ, 3);
  assert.equal(clipped.patch.minZ, -3);
});

test("concave footprint, reversed winding and negative coordinates preserve exact coverage", () => {
  const mesh = world(road());
  const l = [
    { x: -1, y: -1 },
    { x: 1, y: -1 },
    { x: 1, y: 0 },
    { x: 0, y: 0 },
    { x: 0, y: 1 },
    { x: -1, y: 1 },
  ];
  const a = selectSurfacePatch(mesh, seed(mesh), l);
  const b = selectSurfacePatch(mesh, seed(mesh), [...l].reverse());
  assert.equal(a.ok, true);
  assert.equal(b.ok, true);
  assert.equal(a.patch.maxZ, 0);
  assert.equal(b.patch.minZ, 0);
});

test("seeded sheet separates floor and roof in one primitive joined by vertical walls", () => {
  const floor = road(),
    roof = road(() => 5).map((t, i) => ({ ...t, triangleIndex: i + 2 }));
  const wall = [tri(floor[0].a, floor[0].b, roof[0].b, 4), tri(floor[0].a, roof[0].b, roof[0].a, 5)];
  const mesh = world([...floor, ...roof, ...wall]);
  const hit = queryWorldSurfaceRay(mesh, { origin: { x: -0.3, y: 0.2, z: 2 }, direction: { x: 0, y: 0, z: -1 } }).hit;
  const result = selectSurfacePatch(mesh, hit, ring);
  assert.equal(result.ok, true);
  assert.deepEqual(result.patch.sourceTriangleIndices, [1, 0]);
  assert.equal(result.patch.maxZ, 0);
  const roofHit = seed(mesh);
  assert.equal(selectSurfacePatch(mesh, hit, ring, [roofHit]).diagnostic.code, "BOUNDARY_LAYER_MISMATCH");
});

test("numerical edge weld joins separate primitives while holes and overlap fail certification", () => {
  const faces = road();
  faces[1] = { ...faces[1], primitiveId: "separate", a: { ...faces[1].a, z: 5e-7 }, c: { ...faces[1].c, z: 5e-7 } };
  const welded = world(faces);
  assert.equal(selectSurfacePatch(welded, seed(welded), ring).ok, true);
  const corners = [
      { x: -2, y: -2, z: 0 },
      { x: 2, y: -2, z: 0 },
      { x: 2, y: 2, z: 0 },
      { x: -2, y: 2, z: 0 },
    ],
    center = { x: 0, y: 0, z: 0 };
  const fan = corners.map((p, i) => tri(p, corners[(i + 1) % 4], center, i));
  const hole = world(fan.slice(1));
  assert.equal(selectSurfacePatch(hole, seed(hole), ring).diagnostic.code, "COVERAGE_HOLE");
  const overlap = world([...fan.slice(1), { ...fan[1], triangleIndex: 4 }]);
  assert.equal(selectSurfacePatch(overlap, seed(overlap), ring).diagnostic.code, "AMBIGUOUS_SHEET");
});

test("invalid/stale/vertical selections are explicit and inputs remain unchanged", () => {
  const mesh = world(road()),
    hit = seed(mesh),
    before = JSON.stringify({ mesh, hit, ring });
  const crossed = [ring[0], ring[2], ring[1], ring[3]];
  assert.equal(selectSurfacePatch(mesh, hit, crossed).diagnostic.code, "INVALID_FOOTPRINT");
  assert.equal(
    selectSurfacePatch(mesh, { ...hit, identity: { ...identity, revisionId: "old" } }, ring).diagnostic.code,
    "STALE_WORLD",
  );
  assert.equal(
    selectSurfacePatch(mesh, { ...hit, position: { ...hit.position, z: 2 } }, ring).diagnostic.code,
    "INVALID_SEED",
  );
  const wall = world([tri({ x: 0, y: -2, z: 0 }, { x: 0, y: 2, z: 0 }, { x: 0, y: 0, z: 4 })]);
  const wallHit = queryWorldSurfaceRay(wall, { origin: { x: 1, y: 0, z: 1 }, direction: { x: -1, y: 0, z: 0 } }).hit;
  assert.equal(selectSurfacePatch(wall, wallHit, ring).diagnostic.code, "UNSUPPORTED_SUPPORT");
  assert.equal(JSON.stringify({ mesh, hit, ring }), before);
});

test("footprint ROI filters distant triangles before adjacency and maps source indices back", () => {
  const far = Array.from({ length: 20010 }, (_, i) =>
    tri({ x: 50 + i, y: 50, z: 0 }, { x: 51 + i, y: 50, z: 0 }, { x: 50 + i, y: 51, z: 0 }, i + 2),
  );
  const mesh = world([...far, ...road()]);
  const result = selectSurfacePatch(mesh, seed(mesh), ring);
  assert.equal(result.ok, true);
  assert.ok(result.patch.sourceTriangleIndices.every((i) => i >= far.length));
});

test("redundant collinear footprint corners preserve the same region", () => {
  const mesh = world(road());
  const redundant = [ring[0], { x: 0, y: -1 }, ...ring.slice(1)];
  const result = selectSurfacePatch(mesh, seed(mesh), redundant);
  assert.equal(result.ok, true);
  assert.equal(result.patch.boundary.length, 4);
});

test("near-plane tolerance crossings stay within the source segment convex hull", () => {
  const { clipSurfaceHalfSpace } = require("../src/domain/exclusion-surface-patch.ts");
  const e = 1e-10;
  for (const factor of [1e-10, 1e-8, 0.1]) {
    const input = [
      { x: 0, y: -e * (1 - factor), z: 0 },
      { x: 1, y: -e * (1 + factor), z: 0 },
      { x: 1, y: 1, z: 0 },
    ];
    const result = clipSurfaceHalfSpace(input, (p) => p.y);
    assert.ok(result.length >= 3);
    assert.ok(result.every((p) => Number.isFinite(p.x) && p.x >= 0 && p.x <= 1 && Number.isFinite(p.y) && p.y >= -e));
  }
});

test("connected vertical road step selects both treads without treating a roof as support", () => {
  const { resolveOffsetVolume } = require("../src/domain/exclusion-offset-volume.ts");
  const p = (x, y, z) => ({ x, y, z });
  const triangles = [];
  const quad = (a, b, c, d) => {
    const i = triangles.length;
    triangles.push(tri(a, b, c, i), tri(a, c, d, i + 1));
  };
  quad(p(0, 0, 0), p(1, 0, 0), p(1, 1, 0), p(0, 1, 0));
  quad(p(1, 0, 0), p(1, 0, 1), p(1, 1, 1), p(1, 1, 0));
  quad(p(1, 0, 1), p(2, 0, 1), p(2, 1, 1), p(1, 1, 1));
  const mesh = world(triangles);
  const hit = queryWorldSurfaceRay(mesh, { origin: p(0.4, 0.5, 3), direction: p(0, 0, -1) }).hit;
  const boundary = [p(0.25, 0.25, 0), p(1.75, 0.25, 1), p(1.75, 0.75, 1), p(0.25, 0.75, 0)];
  const result = selectSurfacePatch(mesh, hit, boundary);
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(result.patch.minZ, 0);
  assert.equal(result.patch.maxZ, 1);
  assert.ok(result.patch.riserTriangles.length > 0);
  assert.deepEqual(
    [...result.patch.sourceTriangleIndices].sort((a, b) => a - b),
    [0, 1, 2, 3, 4, 5],
  );
  const offset = resolveOffsetVolume(mesh, result.patch, 2, 3);
  assert.equal(offset.ok, true, JSON.stringify(offset));
  assert.equal(offset.volume.baseZ, 3);
});

test("step riser pruning excludes outside-footprint seams and parapet extensions above maxZ", () => {
  const { resolveOffsetVolume } = require("../src/domain/exclusion-offset-volume.ts");
  const p = (x, y, z) => ({ x, y, z });
  const quad = (arr, a, b, c, d) => {
    const i = arr.length;
    arr.push(tri(a, b, c, i), tri(a, c, d, i + 1));
  };
  const splitTris = [];
  quad(splitTris, p(0, 0, 0), p(1, 0, 0), p(1, 0.75, 0), p(0, 0.75, 0));
  quad(splitTris, p(0, 0.75, 0), p(1, 0.75, 0), p(1, 2, 0), p(0, 2, 0));
  quad(splitTris, p(1, 0, 0), p(1, 0, 1), p(1, 0.75, 1), p(1, 0.75, 0));
  quad(splitTris, p(1, 0.75, 0), p(1, 0.75, 1), p(1, 2, 1), p(1, 2, 0));
  quad(splitTris, p(1, 0, 1), p(2, 0, 1), p(2, 0.75, 1), p(1, 0.75, 1));
  quad(splitTris, p(1, 0.75, 1), p(2, 0.75, 1), p(2, 2, 1), p(1, 2, 1));
  const splitMesh = world(splitTris);
  const boundary = [p(0.25, 0.25, 0), p(1.75, 0.25, 1), p(1.75, 0.75, 1), p(0.25, 0.75, 0)];
  const splitHit = queryWorldSurfaceRay(splitMesh, { origin: p(0.4, 0.5, 3), direction: p(0, 0, -1) }).hit;
  const splitPatch = selectSurfacePatch(splitMesh, splitHit, boundary);
  assert.equal(splitPatch.ok, true, JSON.stringify(splitPatch));
  assert.ok(!splitPatch.patch.sourceTriangleIndices.includes(6));
  assert.ok(!splitPatch.patch.sourceTriangleIndices.includes(7));
  const splitOffset = resolveOffsetVolume(splitMesh, splitPatch.patch, 2, 3);
  assert.equal(splitOffset.ok, true, JSON.stringify(splitOffset));

  const parapetTris = [];
  quad(parapetTris, p(0, 0, 0), p(1, 0, 0), p(1, 1, 0), p(0, 1, 0));
  quad(parapetTris, p(1, 0, 0), p(1, 0, 1), p(1, 1, 1), p(1, 1, 0));
  quad(parapetTris, p(1, 0, 1), p(2, 0, 1), p(2, 1, 1), p(1, 1, 1));
  quad(parapetTris, p(1, 0, 1), p(1, 0, 5), p(1, 1, 5), p(1, 1, 1));
  const parapetMesh = world(parapetTris);
  const parapetHit = queryWorldSurfaceRay(parapetMesh, { origin: p(0.4, 0.5, 3), direction: p(0, 0, -1) }).hit;
  const parapetPatch = selectSurfacePatch(parapetMesh, parapetHit, boundary);
  assert.equal(parapetPatch.ok, true, JSON.stringify(parapetPatch));
  assert.ok(!parapetPatch.patch.sourceTriangleIndices.includes(6));
  assert.ok(!parapetPatch.patch.sourceTriangleIndices.includes(7));
  assert.ok(parapetPatch.patch.riserTriangles.every((t) => ![6, 7].includes(t.triangleIndex)));
  const wallHit = queryWorldSurfaceRay(parapetMesh, { origin: p(0.5, 0.5, 3), direction: p(1, 0, 0) }).hit;
  assert.equal(
    selectSurfacePatch(parapetMesh, parapetHit, boundary, [wallHit]).diagnostic.code,
    "BOUNDARY_LAYER_MISMATCH",
  );
});
