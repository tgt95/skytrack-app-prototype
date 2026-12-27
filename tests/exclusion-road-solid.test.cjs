const test = require("node:test"),
  assert = require("node:assert/strict");
const { closeSelectedRoadPatch, buildPlacementEnvelope } = require("../src/domain/exclusion-road-solid.ts");
const { selectSurfacePatch } = require("../src/domain/exclusion-surface-patch.ts");
const { queryWorldSurfaceRay } = require("../src/domain/exclusion-surface-query.ts");
const identity = { worldId: "w", revisionId: "r", assetId: "a", transformKey: "t" };
const ring = [
  { x: -1, y: -1 },
  { x: 1, y: -1 },
  { x: 1, y: 1 },
  { x: -1, y: 1 },
];
const tri = (a, b, c, index = 0) => ({ a, b, c, primitiveId: "road", triangleIndex: index });
function patch(triangles, boundary = ring) {
  const world = { frame: "MISSION_ENU_METERS", identity, triangles };
  const seed = queryWorldSurfaceRay(world, {
    origin: { x: -0.3, y: 0.2, z: 30 },
    direction: { x: 0, y: 0, z: -1 },
  }).hit;
  const selected = selectSurfacePatch(world, seed, boundary);
  assert.equal(selected.ok, true, JSON.stringify(selected));
  return selected.patch;
}
function floor(z = (x, y) => x + 2 * y) {
  const a = { x: -2, y: -2, z: z(-2, -2) },
    b = { x: 2, y: -2, z: z(2, -2) },
    c = { x: 2, y: 2, z: z(2, 2) },
    d = { x: -2, y: 2, z: z(-2, 2) };
  return [tri(a, b, c, 0), tri(a, c, d, 1)];
}
function assertClosed(mesh) {
  const edges = new Map();
  let volume = 0;
  const origin = mesh.vertices[0];
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const ids = mesh.indices.slice(i, i + 3),
      [a, b, c] = ids.map((index) => mesh.vertices[index]);
    const ux = b.x - a.x,
      uy = b.y - a.y,
      uz = b.z - a.z,
      vx = c.x - a.x,
      vy = c.y - a.y,
      vz = c.z - a.z;
    assert.ok(Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) > 1e-12);
    for (let j = 0; j < 3; j++) {
      const a = ids[j],
        b = ids[(j + 1) % 3],
        key = `${Math.min(a, b)}:${Math.max(a, b)}`;
      edges.set(key, [...(edges.get(key) ?? []), [a, b]]);
    }
    const aa = { x: a.x - origin.x, y: a.y - origin.y, z: a.z - origin.z },
      bb = { x: b.x - origin.x, y: b.y - origin.y, z: b.z - origin.z },
      cc = { x: c.x - origin.x, y: c.y - origin.y, z: c.z - origin.z };
    volume +=
      (aa.x * (bb.y * cc.z - bb.z * cc.y) + aa.y * (bb.z * cc.x - bb.x * cc.z) + aa.z * (bb.x * cc.y - bb.y * cc.x)) /
      6;
  }
  for (const owners of edges.values()) {
    assert.equal(owners.length, 2);
    assert.equal(owners[0][0], owners[1][1]);
    assert.equal(owners[0][1], owners[1][0]);
  }
  assert.ok(volume > 0);
  return volume;
}
function assertContact(result, source) {
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(result.faceProvenance.length, result.mesh.indices.length / 3);
  result.faceProvenance.forEach((face, index) => {
    if (face.role !== "contact") return;
    assert.deepEqual(face.source.identity, identity);
    const original = source.find(
      (t) => t.triangleIndex === face.source.triangleIndex && t.primitiveId === face.source.primitiveId,
    );
    assert.ok(original);
    const a = original.a,
      u = { x: original.b.x - a.x, y: original.b.y - a.y, z: original.b.z - a.z },
      v = { x: original.c.x - a.x, y: original.c.y - a.y, z: original.c.z - a.z },
      n = { x: u.y * v.z - u.z * v.y, y: u.z * v.x - u.x * v.z, z: u.x * v.y - u.y * v.x };
    for (const id of result.mesh.indices.slice(index * 3, index * 3 + 3)) {
      const p = result.mesh.vertices[id],
        distance = Math.abs((p.x - a.x) * n.x + (p.y - a.y) * n.y + (p.z - a.z) * n.z) / Math.hypot(n.x, n.y, n.z);
      assert.ok(distance <= 1e-6 + 1e-12, `contact error ${distance}`);
    }
  });
}

test("sloped clipped road closes without moving source contact and inputs remain immutable", () => {
  const source = floor(),
    selected = patch(source),
    before = JSON.stringify(selected),
    result = closeSelectedRoadPatch(selected);
  assertContact(result, source);
  assertClosed(result.mesh);
  assert.equal(result.bottomZ, selected.minZ - 1);
  assert.equal(JSON.stringify(selected), before);
});

test("interior peak and clipping-created source intersections retain original contact planes", () => {
  const corners = [
      { x: -2, y: -2, z: 0 },
      { x: 2, y: -2, z: 0 },
      { x: 2, y: 2, z: 0 },
      { x: -2, y: 2, z: 0 },
    ],
    center = { x: 0, y: 0, z: 5 };
  const source = corners.map((p, i) => tri(p, corners[(i + 1) % 4], center, i)),
    selected = patch(source);
  const result = closeSelectedRoadPatch(selected);
  assertContact(result, source);
  assertClosed(result.mesh);
  assert.ok(result.mesh.vertices.some((p) => p.z === 5));
});

test("concave road and concave authored envelope remain closed and outward wound", () => {
  const l = [
      { x: -1, y: -1 },
      { x: 1, y: -1 },
      { x: 1, y: 0 },
      { x: 0, y: 0 },
      { x: 0, y: 1 },
      { x: -1, y: 1 },
    ],
    selected = patch(
      floor(() => 0),
      l,
    );
  const road = closeSelectedRoadPatch(selected);
  assert.equal(road.ok, true, JSON.stringify(road));
  assert.ok(Math.abs(assertClosed(road.mesh) - 3) < 1e-9);
  const envelope = buildPlacementEnvelope(selected, -2, 2);
  assert.equal(envelope.ok, true);
  assert.ok(Math.abs(assertClosed(envelope.mesh) - 12) < 1e-9);
  assert.ok(envelope.faceProvenance.every((face) => face.role === "envelope"));
});

test("explicit T-junction edges are split before closing the top and bottom", () => {
  const a = { x: -1, y: -1, z: 0 },
    b = { x: 1, y: -1, z: 0 },
    c = { x: 1, y: 1, z: 0 },
    d = { x: -1, y: 1, z: 0 },
    m = { x: 0, y: 0, z: 0 };
  const source = [tri(a, b, c, 0), tri(a, m, d, 1), tri(m, c, d, 2)];
  // B2 selection requires shared whole edges. This fixture isolates the certified-sheet closure contract.
  const selected = { ...patch(floor(() => 0)), clippedTriangles: source, minZ: 0, maxZ: 0 };
  const result = closeSelectedRoadPatch(selected);
  assertContact(result, source);
  assertClosed(result.mesh);
  assert.ok(
    result.faceProvenance.filter((face) => face.role === "contact" && face.source.triangleIndex === 0).length > 1,
  );
});

test("near-weld shared seams close within the source-plane tolerance", () => {
  const source = floor(() => 0);
  source[1] = { ...source[1], a: { ...source[1].a, z: 4e-7 }, c: { ...source[1].c, z: 4e-7 } };
  const selected = patch(source),
    result = closeSelectedRoadPatch(selected);
  assertContact(result, source);
  assertClosed(result.mesh);
});

test("missing coverage, inconsistent source and invalid bottom/bounds return typed failures", () => {
  const selected = patch(floor(() => 0));
  assert.equal(closeSelectedRoadPatch(selected, 0).diagnostic.code, "INVALID_BOUNDS");
  assert.equal(closeSelectedRoadPatch(selected, NaN).diagnostic.code, "INVALID_BOUNDS");
  assert.equal(buildPlacementEnvelope(selected, 2, 1).diagnostic.code, "INVALID_BOUNDS");
  assert.equal(buildPlacementEnvelope(selected, -Infinity, 2).diagnostic.code, "INVALID_BOUNDS");
  assert.equal(closeSelectedRoadPatch({ ...selected, clippedTriangles: selected.clippedTriangles.slice(1) }).ok, false);
  const bad = selected.clippedTriangles.map((t, i) => (i ? t : { ...t, a: { ...t.a, z: Infinity } }));
  assert.equal(closeSelectedRoadPatch({ ...selected, clippedTriangles: bad }).diagnostic.code, "INVALID_PATCH");
});

test("contact size budget fails explicitly", () => {
  const selected = patch(floor(() => 0));
  const many = Array.from({ length: 4097 }, (_, i) => ({ ...selected.clippedTriangles[0], triangleIndex: i }));
  assert.equal(closeSelectedRoadPatch({ ...selected, clippedTriangles: many }).diagnostic.code, "GEOMETRY_BUDGET");
});

test("edge-stitch work budget stops an adversarial dense source arrangement", () => {
  const selected = patch(floor(() => 0)),
    source = [];
  for (let i = 0; i < 1800; i++) {
    const y = -1 + (2 * i) / 1800,
      nextY = -1 + (2 * (i + 1)) / 1800;
    const a = { x: -1, y, z: 0 },
      b = { x: 1, y, z: 0 },
      c = { x: 1, y: nextY, z: 0 },
      d = { x: -1, y: nextY, z: 0 };
    source.push(tri(a, b, c, 2 * i), tri(a, c, d, 2 * i + 1));
  }
  const result = closeSelectedRoadPatch({ ...selected, clippedTriangles: source });
  assert.equal(result.ok, false);
  assert.equal(result.diagnostic.code, "GEOMETRY_BUDGET");
});

test("stepped road closes with exact riser provenance, outward volume and non-degenerate bottom cap", () => {
  const p = (x, y, z) => ({ x, y, z });
  const quad = (arr, a, b, c, d) => {
    const i = arr.length;
    arr.push(tri(a, b, c, i), tri(a, c, d, i + 1));
  };
  const source = [];
  quad(source, p(0, 0, 0), p(1, 0, 0), p(1, 1, 0), p(0, 1, 0));
  quad(source, p(1, 0, 0), p(1, 0, 1), p(1, 1, 1), p(1, 1, 0));
  quad(source, p(1, 0, 1), p(2, 0, 1), p(2, 1, 1), p(1, 1, 1));
  const world = { frame: "MISSION_ENU_METERS", identity, triangles: source };
  const seed = queryWorldSurfaceRay(world, { origin: p(0.4, 0.5, 3), direction: p(0, 0, -1) }).hit;
  const boundary = [p(0.25, 0.25, 0), p(1.75, 0.25, 1), p(1.75, 0.75, 1), p(0.25, 0.75, 0)];
  const selected = selectSurfacePatch(world, seed, boundary);
  assert.equal(selected.ok, true, JSON.stringify(selected));
  const before = JSON.stringify(selected.patch);
  const result = closeSelectedRoadPatch(selected.patch);
  assertContact(result, source);
  const volume = assertClosed(result.mesh);
  // Lower [0.25,1]x[0.25,0.75]x[-1,0] = 0.375; upper [1,1.75]x[0.25,0.75]x[-1,1] = 0.75
  assert.ok(Math.abs(volume - 1.125) < 1e-9, `expected 1.125, got ${volume}`);
  assert.ok(
    result.faceProvenance.some((f) => f.role === "contact" && [2, 3].includes(f.source.triangleIndex)),
    "riser contact provenance must be retained",
  );
  assert.equal(JSON.stringify(selected.patch), before);

  // Removing risers must fail as an unclosed sheet; inverting a riser must fail as non-manifold.
  assert.equal(
    closeSelectedRoadPatch({ ...selected.patch, riserTriangles: undefined }).diagnostic.code,
    "COVERAGE_HOLE",
  );
  const inverted = {
    ...selected.patch,
    riserTriangles: selected.patch.riserTriangles.map((t) => ({ ...t, b: t.c, c: t.b })),
  };
  assert.equal(closeSelectedRoadPatch(inverted).diagnostic.code, "NON_MANIFOLD_ROAD");

  // Near-weld riser drift within WELD must not corrupt projected coverage check.
  const nearWeld = {
    ...selected.patch,
    riserTriangles: selected.patch.riserTriangles.map((t) => ({
      ...t,
      a: t.a.z > 0.5 ? { ...t.a, x: t.a.x + 5e-7 } : t.a,
      b: t.b.z > 0.5 ? { ...t.b, x: t.b.x + 5e-7 } : t.b,
      c: t.c.z > 0.5 ? { ...t.c, x: t.c.x + 5e-7 } : t.c,
    })),
  };
  const nearResult = closeSelectedRoadPatch(nearWeld);
  assert.equal(nearResult.ok, true, JSON.stringify(nearResult));
  assertClosed(nearResult.mesh);
});

test("multi-step, split-riser, raised-curb, diagonal, upper-seed and downward-wound steps close cleanly", () => {
  const p = (x, y, z) => ({ x, y, z });
  const quad = (arr, a, b, c, d) => {
    const i = arr.length;
    arr.push(tri(a, b, c, i), tri(a, c, d, i + 1));
  };
  const run = (source, origin, boundary, expectedVolume) => {
    const world = { frame: "MISSION_ENU_METERS", identity, triangles: source };
    const seed = queryWorldSurfaceRay(world, { origin, direction: p(0, 0, -1) }).hit;
    const selected = selectSurfacePatch(world, seed, boundary);
    assert.equal(selected.ok, true, JSON.stringify(selected));
    const result = closeSelectedRoadPatch(selected.patch);
    assertContact(result, source);
    const volume = assertClosed(result.mesh);
    assert.ok(Math.abs(volume - expectedVolume) < 1e-9, `expected ${expectedVolume}, got ${volume}`);
  };

  // Multi-step staircase z=0 -> 1 -> 2 with riser split at z=0.5 (3-vertex side-wall column)
  const stairs = [];
  quad(stairs, p(0, 0, 0), p(1, 0, 0), p(1, 1, 0), p(0, 1, 0));
  quad(stairs, p(1, 0, 0), p(1, 0, 0.5), p(1, 1, 0.5), p(1, 1, 0));
  quad(stairs, p(1, 0, 0.5), p(1, 0, 1), p(1, 1, 1), p(1, 1, 0.5));
  quad(stairs, p(1, 0, 1), p(2, 0, 1), p(2, 1, 1), p(1, 1, 1));
  quad(stairs, p(2, 0, 1), p(2, 0, 2), p(2, 1, 2), p(2, 1, 1));
  quad(stairs, p(2, 0, 2), p(3, 0, 2), p(3, 1, 2), p(2, 1, 2));
  const stairRing = [p(0.25, 0.25, 0), p(2.75, 0.25, 2), p(2.75, 0.75, 2), p(0.25, 0.75, 0)];
  // Volume: (0.75*1 + 1*2 + 0.75*3) * 0.5 = 2.5
  run(stairs, p(0.4, 0.5, 5), stairRing, 2.5);

  // Raised curb z=0 -> 1 -> 0
  const curb = [];
  quad(curb, p(0, 0, 0), p(1, 0, 0), p(1, 1, 0), p(0, 1, 0));
  quad(curb, p(1, 0, 0), p(1, 0, 1), p(1, 1, 1), p(1, 1, 0));
  quad(curb, p(1, 0, 1), p(2, 0, 1), p(2, 1, 1), p(1, 1, 1));
  quad(curb, p(2, 0, 1), p(2, 0, 0), p(2, 1, 0), p(2, 1, 1));
  quad(curb, p(2, 0, 0), p(3, 0, 0), p(3, 1, 0), p(2, 1, 0));
  // Volume: (0.75*1 + 1*2 + 0.75*1) * 0.5 = 1.75
  run(curb, p(0.4, 0.5, 5), [p(0.25, 0.25, 0), p(2.75, 0.25, 0), p(2.75, 0.75, 0), p(0.25, 0.75, 0)], 1.75);

  // Upper-tread seed & downward-wound single step
  const single = [];
  quad(single, p(0, 0, 0), p(1, 0, 0), p(1, 1, 0), p(0, 1, 0));
  quad(single, p(1, 0, 0), p(1, 0, 1), p(1, 1, 1), p(1, 1, 0));
  quad(single, p(1, 0, 1), p(2, 0, 1), p(2, 1, 1), p(1, 1, 1));
  const singleRing = [p(0.25, 0.25, 0), p(1.75, 0.25, 1), p(1.75, 0.75, 1), p(0.25, 0.75, 0)];
  run(single, p(1.5, 0.5, 3), singleRing, 1.125);
  run(
    single.map((t) => ({ ...t, b: t.c, c: t.b })),
    p(0.4, 0.5, 3),
    singleRing,
    1.125,
  );

  // Diagonal step cutting footprint along y = x
  const diag = [
    tri(p(0, 0, 0), p(2, 0, 0), p(2, 2, 0), 0),
    tri(p(0, 0, 0), p(2, 2, 0), p(2, 2, 1), 1),
    tri(p(0, 0, 0), p(2, 2, 1), p(0, 0, 1), 2),
    tri(p(0, 0, 1), p(2, 2, 1), p(0, 2, 1), 3),
  ];
  // Square [0.5,1.75]x[0.25,1.5]: upper (y>x) is right triangle with legs 1 => area 0.5; lower = 1.5625 - 0.5 = 1.0625
  // Volume with bottomZ=-1: 1.0625*1 + 0.5*2 = 2.0625
  run(diag, p(1.5, 0.5, 3), [p(0.5, 0.25, 0), p(1.75, 0.25, 0), p(1.75, 1.5, 0), p(0.5, 1.5, 1)], 2.0625);
});
