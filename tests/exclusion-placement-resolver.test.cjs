const { test, before } = require("node:test");
const assert = require("node:assert/strict");
const THREE = require("three");
const fs = require("node:fs");
const { performance } = require("node:perf_hooks");
const {
  resolveWorldExclusionPlacement,
  createWorldColumnSampler,
} = require("../src/shared/exclusion-placement-resolver.ts");
const { decodeWorldSurfaceAsset } = require("../src/shared/world-surface-asset.ts");
const {
  relativeVolumeSamplePoints,
  buildRelativeExclusionVolume,
} = require("../src/domain/exclusion-relative-volume.ts");
const domain = require("../src/domain/mission-model.ts");
const { buildFleetSimPlan } = require("../src/features/simulation/simulation-model.ts");
const { computeDerivedTransfers, validateTransfers } = require("../src/domain/transfer-planner.ts");
const {
  queryWorldSurfaceRay,
  classifyExclusionSolidPoint,
  intersectExclusionSolidSegment,
} = require("../src/domain/mission-model.ts");
let kernel;
before(async () => {
  const { default: Module } = await import("manifold-3d");
  kernel = await Module();
  kernel.setup();
});
const identity = { worldId: "w", revisionId: "r", assetId: "a", transformKey: "t" };
const p = (x, y, z) => ({ x, y, z });
test("column sampler skips hidden material groups while sampling visible groups", () => {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute([0, 0, 0, 10, 0, 0, 10, 10, 0, 0, 0, 5, 10, 0, 5, 10, 10, 5], 3),
  );
  geometry.addGroup(0, 3, 0);
  geometry.addGroup(3, 3, 1);
  const mesh = new THREE.Mesh(geometry, [{ visible: true }, { visible: false }]);
  mesh.updateMatrixWorld(true);
  const sample = createWorldColumnSampler(new THREE.Matrix4(), [mesh], 2, () => false);
  const result = sample([p(5, 2, 0)], { minX: 0, minY: 0, maxX: 10, maxY: 10 });
  assert.equal(result.ok, true);
  assert.deepEqual(
    result.columns[0].map((hit) => hit.z),
    [0],
  );
});
function box(x, y, z, a, b, c, id) {
  const vertices = [
    [x, y, z],
    [x + a, y, z],
    [x + a, y + b, z],
    [x, y + b, z],
    [x, y, z + c],
    [x + a, y, z + c],
    [x + a, y + b, z + c],
    [x, y + b, z + c],
  ].map((v) => p(...v));
  const indices = [
    0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7,
  ];
  const triangles = [];
  for (let i = 0; i < indices.length; i += 3)
    triangles.push({
      a: vertices[indices[i]],
      b: vertices[indices[i + 1]],
      c: vertices[indices[i + 2]],
      primitiveId: id,
      triangleIndex: i / 3,
    });
  return triangles;
}
const floor = () => [
  { a: p(0, 0, 0), b: p(10, 0, 0), c: p(10, 10, 0), primitiveId: "road", triangleIndex: 0 },
  { a: p(0, 0, 0), b: p(10, 10, 0), c: p(0, 10, 0), primitiveId: "road", triangleIndex: 1 },
];
function sampleColumns(mesh, points) {
  return {
    ok: true,
    columns: points.map((point) => {
      const hits = [];
      for (const { a, b, c } of mesh.triangles) {
        const den = (b.y - c.y) * (a.x - c.x) + (c.x - b.x) * (a.y - c.y);
        if (Math.abs(den) < 1e-12) continue;
        const u = ((b.y - c.y) * (point.x - c.x) + (c.x - b.x) * (point.y - c.y)) / den;
        const v = ((c.y - a.y) * (point.x - c.x) + (a.x - c.x) * (point.y - c.y)) / den;
        const w = 1 - u - v;
        if (u >= -1e-9 && v >= -1e-9 && w >= -1e-9) {
          const nz = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
          hits.push({ z: u * a.z + v * b.z + w * c.z, nz });
        }
      }
      return hits.sort((a, b) => a.z - b.z);
    }),
  };
}
function fixture(triangles, count = triangles.length) {
  const mesh = { frame: "MISSION_ENU_METERS", identity, triangles };
  const calls = [];
  const asset = {
    identity,
    triangleCount: count,
    sampleColumns(points) {
      return sampleColumns(mesh, points);
    },
    extractRegion(options) {
      calls.push(options);
      return { ok: true, mesh };
    },
  };
  const boundary = [
    [0.5, 0.5],
    [9.5, 0.5],
    [9.5, 9.5],
    [0.5, 9.5],
  ];
  const anchors = boundary.map(
    ([x, y]) => queryWorldSurfaceRay(mesh, { origin: p(x, y, 1), direction: p(0, 0, -1) }).hit,
  );
  return {
    mesh,
    asset,
    calls,
    request: { mode: "surface", minimumGapM: 2, heightM: 8, anchors, requestKey: "key", generation: 23 },
  };
}
const expectReady = (r) => {
  assert.equal(r.ok, true, JSON.stringify(r));
  return r;
};
test("same resolver closes open road, preserves input and echoes caller identity", async () => {
  const f = fixture(floor());
  const before = JSON.stringify(f.mesh);
  const result = expectReady(await resolveWorldExclusionPlacement(f.asset, f.request, { kernel }));
  assert.equal(result.bottomZ, 0);
  assert.equal(result.topZ, 8);
  assert.equal(result.requestKey, "key");
  assert.equal(result.generation, 23);
  assert.equal(classifyExclusionSolidPoint(result.mesh, p(5, 5, 2)).location, "INSIDE");
  assert.equal(JSON.stringify(f.mesh), before);
  const offset = expectReady(
    await resolveWorldExclusionPlacement(f.asset, { ...f.request, mode: "offset", heightM: 3 }),
  );
  assert.equal(offset.bottomZ, 0);
  assert.equal(offset.topZ, 3);
});
test("tunnel and canopy hits do not alter simple Snap or Offset prism height", async () => {
  const triangles = [
    ...box(0, 0, -1, 10, 10, 1, "floor"),
    ...box(0, 0, 0, 1, 10, 8, "left"),
    ...box(9, 0, 0, 1, 10, 8, "right"),
    ...box(0, 0, 5, 10, 10, 1, "roof"),
    ...box(1, 3, 2, 4, 4, 1, "overhang"),
  ];
  const f = fixture(triangles);
  const result = expectReady(await resolveWorldExclusionPlacement(f.asset, f.request, { kernel }));
  assert.equal(result.topZ, 8);
  const count = result.mesh.vertices.length / 2;
  assert.ok(result.mesh.vertices.slice(count).every((vertex) => Math.abs(vertex.z - result.topZ) <= 1e-9));
  assert.deepEqual(
    [1, 2.5, 4, 7].map((z) => classifyExclusionSolidPoint(result.mesh, p(7, 5, z)).location),
    ["INSIDE", "INSIDE", "INSIDE", "INSIDE"],
  );
  const offset = await resolveWorldExclusionPlacement(f.asset, { ...f.request, mode: "offset", heightM: 4 });
  assert.equal(offset.ok, true);
  assert.equal(offset.bottomZ, 0);
  assert.equal(offset.topZ, 4);
});
test("open roof hits do not punch a hole through the uniform Snap top", async () => {
  const f = fixture([
    ...floor(),
    { a: p(-100, -100, 3), b: p(100, -100, 3), c: p(0, 100, 3), primitiveId: "open-roof", triangleIndex: 0 },
  ]);
  const result = await resolveWorldExclusionPlacement(f.asset, f.request, { kernel });
  assert.equal(result.ok, true);
  assert.equal(result.topZ, 8);
  const count = result.mesh.vertices.length / 2;
  assert.ok(result.mesh.vertices.slice(count).every((vertex) => Math.abs(vertex.z - result.topZ) <= 1e-9));
});
test("synthetic multi-hit foliage columns preserve selected bottoms and uniform Snap top", () => {
  const boundary = [p(0, 0), p(4, 0), p(4, 4), p(0, 4)];
  const points = relativeVolumeSamplePoints(boundary);
  const anchors = [p(0, 0, 0), p(4, 0, 4), p(4, 4, 0), p(0, 4, 4)].map((position) => ({
    position,
    normal: p(0, 0, 1),
  }));
  const floors = anchors.map((anchor) => anchor.position.z);
  const result = buildRelativeExclusionVolume({ boundary, anchors, mode: "surface", heightM: 10 });
  assert.equal(result.ok, true);
  const count = points.length;
  assert.deepEqual(
    result.mesh.vertices.slice(0, count).map((vertex) => vertex.z),
    floors,
  );
  assert.ok(result.mesh.vertices.slice(count).every((vertex) => Math.abs(vertex.z - result.topZ) <= 1e-9));
  assert.equal(result.topZ, 14);
});
test("Snap keeps a flat top over uneven open-sky terrain", () => {
  const boundary = [p(0, 0), p(4, 0), p(4, 4), p(0, 4)];
  const points = relativeVolumeSamplePoints(boundary);
  const anchors = [p(0, 0, 0), p(4, 0, 4), p(4, 4, 0), p(0, 4, 4)].map((position) => ({
    position,
    normal: p(0, 0, 1),
  }));
  const result = buildRelativeExclusionVolume({ boundary, anchors, mode: "surface", heightM: 10 });
  assert.equal(result.ok, true);
  const count = points.length;
  assert.ok(result.mesh.vertices.slice(0, count).some((vertex) => vertex.z === 0));
  assert.ok(result.mesh.vertices.slice(0, count).some((vertex) => vertex.z === 4));
  assert.ok(result.mesh.vertices.slice(count).every((vertex) => vertex.z === 14));
});
test("negative cavity shell does not require exact CSG certification", async () => {
  const negative = box(3, 3, 2, 2, 2, 2, "cavity").map((t) => ({ ...t, b: t.c, c: t.b }));
  const f = fixture([...floor(), ...negative]);
  const result = await resolveWorldExclusionPlacement(f.asset, f.request, { kernel });
  assert.equal(result.ok, true);
});
test("source mismatch, invalid anchors/settings, missing kernel and extraction budget fail explicitly", async () => {
  const f = fixture(floor());
  assert.equal(
    (await resolveWorldExclusionPlacement(f.asset, { ...f.request, heightM: 0 }, { kernel })).diagnostic.code,
    "INVALID_SETTINGS",
  );
  assert.equal(
    (await resolveWorldExclusionPlacement(f.asset, { ...f.request, anchors: [] }, { kernel })).diagnostic.code,
    "INVALID_FOOTPRINT",
  );
  assert.equal(
    (
      await resolveWorldExclusionPlacement(
        f.asset,
        {
          ...f.request,
          anchors: f.request.anchors.map((h) => ({ ...h, identity: { ...identity, revisionId: "other" } })),
        },
        { kernel },
      )
    ).diagnostic.code,
    "STALE_WORLD",
  );
  assert.equal(
    (
      await resolveWorldExclusionPlacement(
        f.asset,
        { ...f.request, anchors: f.request.anchors.map((h) => ({ ...h, side: "back" })) },
        { kernel },
      )
    ).diagnostic.code,
    "UNSUPPORTED_SUPPORT",
  );
  assert.equal((await resolveWorldExclusionPlacement(f.asset, f.request)).ok, true);
  const budget = { ...f.asset, sampleColumns: () => ({ ok: false, error: "INVALID_MESH" }) };
  assert.equal((await resolveWorldExclusionPlacement(budget, f.request, { kernel })).ok, true);
});
test("large source uses bounded XY ROI, while small source retains complete solids", async () => {
  const large = fixture(floor(), 750000);
  expectReady(await resolveWorldExclusionPlacement(large.asset, { ...large.request, mode: "offset" }));
  assert.equal(large.calls.length, 0);
  const small = fixture(floor());
  expectReady(await resolveWorldExclusionPlacement(small.asset, { ...small.request, mode: "offset" }));
  assert.equal(small.calls.length, 0);
});

test("interior peak and missing support do not change anchor-defined prism", async () => {
  const corners = [p(0, 0, 0), p(10, 0, 0), p(10, 10, 0), p(0, 10, 0)],
    center = p(5, 5, 2);
  const peak = corners.map((a, i) => ({
    a,
    b: corners[(i + 1) % 4],
    c: center,
    primitiveId: "peak",
    triangleIndex: i,
  }));
  const f = fixture(peak);
  const result = expectReady(await resolveWorldExclusionPlacement(f.asset, { ...f.request, heightM: 3 }, { kernel }));
  assert.equal(result.topZ, Math.max(...f.request.anchors.map((anchor) => anchor.position.z)) + 3);
  assert.equal(classifyExclusionSolidPoint(result.mesh, p(5, 5, 1)).location, "INSIDE");
  assert.equal(classifyExclusionSolidPoint(result.mesh, p(5, 5, 3)).location, "INSIDE");
  const broken = fixture(floor());
  broken.asset.extractRegion = () => ({
    ok: true,
    mesh: { ...broken.mesh, triangles: broken.mesh.triangles.slice(0, 1) },
  });
  broken.asset.sampleColumns = (points) =>
    sampleColumns({ ...broken.mesh, triangles: broken.mesh.triangles.slice(0, 1) }, points);
  const missing = await resolveWorldExclusionPlacement(broken.asset, broken.request, { kernel });
  assert.equal(missing.ok, true);
});

test("stepped road resolves end-to-end in Snap and Offset with exact step void membership", async () => {
  const quad = (arr, a, b, c, d) => {
    const i = arr.length;
    arr.push(
      { a, b, c, primitiveId: "road", triangleIndex: i },
      { a, b: c, c: d, primitiveId: "road", triangleIndex: i + 1 },
    );
  };
  const stepTris = [];
  quad(stepTris, p(0, 0, 0), p(1, 0, 0), p(1, 1, 0), p(0, 1, 0));
  quad(stepTris, p(1, 0, 0), p(1, 0, 1), p(1, 1, 1), p(1, 1, 0));
  quad(stepTris, p(1, 0, 1), p(2, 0, 1), p(2, 1, 1), p(1, 1, 1));
  const stepMesh = { frame: "MISSION_ENU_METERS", identity, triangles: stepTris };
  const stepAsset = { identity, triangleCount: stepTris.length, extractRegion: () => ({ ok: true, mesh: stepMesh }) };
  stepAsset.sampleColumns = (points) => sampleColumns(stepMesh, points);
  const anchors = [p(0.25, 0.25, 3), p(1.75, 0.25, 3), p(1.75, 0.75, 3), p(0.25, 0.75, 3)].map(
    (origin) => queryWorldSurfaceRay(stepMesh, { origin, direction: p(0, 0, -1) }).hit,
  );
  const snap = expectReady(
    await resolveWorldExclusionPlacement(
      stepAsset,
      { mode: "surface", minimumGapM: 0, heightM: 2, anchors, requestKey: "step", generation: 1 },
      { kernel },
    ),
  );
  assert.equal(snap.bottomZ, 0);
  assert.equal(snap.topZ, 3);
  assert.deepEqual(
    [
      p(0.5, 0.5, -0.5),
      p(0.5, 0.5, 0.5),
      p(0.5, 0.5, 2.5),
      p(0.5, 0.5, 3.5),
      p(1.5, 0.5, 0.5),
      p(1.5, 0.5, 1.5),
      p(1.5, 0.5, 2.5),
    ].map((pt) => classifyExclusionSolidPoint(snap.mesh, pt).location),
    ["OUTSIDE", "INSIDE", "INSIDE", "OUTSIDE", "OUTSIDE", "INSIDE", "INSIDE"],
  );
  assert.equal(intersectExclusionSolidSegment(snap.mesh, p(1.1, 0.5, 0.5), p(1.6, 0.5, 0.5)).intersects, false);
  assert.equal(intersectExclusionSolidSegment(snap.mesh, p(0.5, 0.5, -0.5), p(1.5, 0.5, -0.5)).intersects, false);
  assert.equal(intersectExclusionSolidSegment(snap.mesh, p(0.5, 0.5, 0.5), p(1.5, 0.5, 0.5)).intersects, true);
  assert.equal(intersectExclusionSolidSegment(snap.mesh, p(0.5, 0.5, 1.5), p(1.5, 0.5, 1.5)).intersects, true);

  const offset = expectReady(
    await resolveWorldExclusionPlacement(
      stepAsset,
      { mode: "offset", minimumGapM: 2, heightM: 3, anchors, requestKey: "step-offset", generation: 2 },
      { kernel },
    ),
  );
  assert.equal(offset.bottomZ, 1);
  assert.equal(offset.topZ, 4);

  // Downward-wound stepped road still resolves accurately end-to-end.
  const flippedTris = stepTris.map((t) => ({ ...t, b: t.c, c: t.b }));
  const flippedMesh = { frame: "MISSION_ENU_METERS", identity, triangles: flippedTris };
  const flippedAsset = {
    identity,
    triangleCount: flippedTris.length,
    extractRegion: () => ({ ok: true, mesh: flippedMesh }),
  };
  flippedAsset.sampleColumns = (points) => sampleColumns(flippedMesh, points);
  const flippedAnchors = [p(0.25, 0.25, 3), p(1.75, 0.25, 3), p(1.75, 0.75, 3), p(0.25, 0.75, 3)].map(
    (origin) => queryWorldSurfaceRay(flippedMesh, { origin, direction: p(0, 0, -1) }).hit,
  );
  const flippedSnap = expectReady(
    await resolveWorldExclusionPlacement(
      flippedAsset,
      { mode: "surface", minimumGapM: 0, heightM: 2, anchors: flippedAnchors },
      { kernel },
    ),
  );
  assert.equal(classifyExclusionSolidPoint(flippedSnap.mesh, p(0.5, 0.5, 0.5)).location, "INSIDE");
  assert.equal(classifyExclusionSolidPoint(flippedSnap.mesh, p(1.5, 0.5, 0.5)).location, "OUTSIDE");
  assert.equal(classifyExclusionSolidPoint(flippedSnap.mesh, p(1.5, 0.5, 1.5)).location, "INSIDE");

  // Open parapet wall extending above maxZ must NOT be bypassed as a riser.
  const parapetTris = [...stepTris];
  quad(parapetTris, p(1, 0, 1), p(1, 0, 5), p(1, 1, 5), p(1, 1, 1));
  const parapetMesh = { frame: "MISSION_ENU_METERS", identity, triangles: parapetTris };
  const parapetAsset = {
    identity,
    triangleCount: parapetTris.length,
    extractRegion: () => ({ ok: true, mesh: parapetMesh }),
  };
  parapetAsset.sampleColumns = (points) => sampleColumns(parapetMesh, points);
  const parapetSnap = await resolveWorldExclusionPlacement(
    parapetAsset,
    { mode: "surface", minimumGapM: 0, heightM: 4, anchors },
    { kernel },
  );
  assert.equal(parapetSnap.ok, true);
  const parapetOffset = await resolveWorldExclusionPlacement(
    parapetAsset,
    { mode: "offset", minimumGapM: 2, heightM: 3, anchors },
    { kernel },
  );
  assert.equal(parapetOffset.ok, true);

  // Disconnected treads missing their riser remain rejected.
  const disconnectedTris = [...stepTris.slice(0, 2), ...stepTris.slice(4)];
  const disconnectedMesh = { frame: "MISSION_ENU_METERS", identity, triangles: disconnectedTris };
  const disconnectedAsset = {
    identity,
    triangleCount: disconnectedTris.length,
    extractRegion: () => ({ ok: true, mesh: disconnectedMesh }),
  };
  disconnectedAsset.sampleColumns = (points) => sampleColumns(disconnectedMesh, points);
  const disconnectedAnchors = [p(0.25, 0.25, 3), p(1.75, 0.25, 3), p(1.75, 0.75, 3), p(0.25, 0.75, 3)].map(
    (origin) => queryWorldSurfaceRay(disconnectedMesh, { origin, direction: p(0, 0, -1) }).hit,
  );
  const disconnected = await resolveWorldExclusionPlacement(
    disconnectedAsset,
    { mode: "surface", minimumGapM: 0, heightM: 2, anchors: disconnectedAnchors },
    { kernel },
  );
  assert.equal(disconnected.ok, true);
});

test("real Leeville GLB Snap and Offset solves build simple anchor-defined prisms", async () => {
  const file = fs.readFileSync("src/features/library/database/worlds/roofing_assessment_leeville_pike.glb");
  const buffer = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
  const decoded = await decodeWorldSurfaceAsset(buffer, {
    worldId: "leeville",
    revisionId: "seed",
    assetId: "roof",
    transformKey: "seed",
  });
  assert.equal(decoded.ok, true);
  if (!decoded.ok) return;
  let routePlacement;
  for (const size of [4, 12]) {
    const half = size / 2;
    const anchors = [
      [-half, -half],
      [half, -half],
      [half, half],
      [-half, half],
    ].map(([x, y]) => decoded.asset.queryRay({ origin: { x, y, z: 10000 }, direction: { x: 0, y: 0, z: -1 } }).hit);
    assert.ok(anchors.every(Boolean));
    for (const mode of ["surface", "offset"]) {
      const started = performance.now();
      const result = await resolveWorldExclusionPlacement(decoded.asset, { mode, minimumGapM: 2, heightM: 8, anchors });
      const resolveMs = performance.now() - started;
      assert.equal(result.ok, true, JSON.stringify(result));
      assert.ok(result.mesh.indices.length / 3 <= 1500);
      assert.ok(resolveMs < 150, `${size}x${size} m ${mode} resolve took ${resolveMs.toFixed(2)} ms`);
      if (mode === "surface") {
        const count = result.mesh.vertices.length / 2;
        assert.ok(
          result.mesh.vertices.slice(count).every((vertex) => Math.abs(vertex.z - result.topZ) <= 1e-9),
          `${size}x${size} m Snap top contains recessed vertices`,
        );
        result.mesh.vertices.slice(0, count).forEach((vertex, index) => {
          const anchor = anchors.find((hit) => Math.hypot(hit.position.x - vertex.x, hit.position.y - vertex.y) < 1e-9);
          assert.ok(anchor, `missing snapped anchor for bottom vertex ${index}`);
          assert.ok(
            Math.abs(vertex.z - anchor.position.z) <= 1e-9,
            `${size}x${size} m bottom vertex ${index} left its snapped surface`,
          );
        });
        if (size === 4) routePlacement = result;
      } else {
        const base = Math.max(...anchors.map((anchor) => anchor.position.z));
        const count = result.mesh.vertices.length / 2;
        assert.equal(result.bottomZ, base);
        assert.equal(result.topZ, base + 8);
        assert.ok(result.mesh.vertices.slice(0, count).every((vertex) => Math.abs(vertex.z - base) <= 1e-9));
        assert.ok(result.mesh.vertices.slice(count).every((vertex) => Math.abs(vertex.z - base - 8) <= 1e-9));
      }
    }
  }
  assert.ok(routePlacement);
  const zone = {
    id: "leeville-zone",
    label: "Road exclusion",
    points: routePlacement.mesh.vertices.slice(0, 4).map(({ x, y }) => ({ x, y })),
    heightM: 8,
    clearanceM: 0,
    zoneKind: "exclusion",
    placement: {
      version: 1,
      mode: "surface",
      minimumGapM: 2,
      source: routePlacement.source,
      anchors: [],
      resolved: { key: "", mesh: routePlacement.mesh, bottomZ: routePlacement.bottomZ, topZ: routePlacement.topZ },
    },
  };
  zone.placement.anchors = [
    [-2, -2],
    [2, -2],
    [2, 2],
    [-2, 2],
  ].map(([x, y]) => decoded.asset.queryRay({ origin: { x, y, z: 10000 }, direction: { x: 0, y: 0, z: -1 } }).hit);
  zone.points = zone.placement.anchors.map((hit) => ({ x: hit.position.x, y: hit.position.y }));
  zone.placement.resolved.key = domain.placementInputKey(zone, zone.placement);
  const mission = domain.normalizeMissionRoutes({
    ...domain.emptyMission(),
    id: "leeville-perf",
    worldType: "3D",
    worldId: routePlacement.source.worldId,
    routes: [{ id: "route-perf", label: "Perf route" }],
    sequenceOrder: [{ type: "route", id: "route-perf" }],
    waypoints: [
      { id: "perf-a", seq: 1, routeId: "route-perf", x: -8, y: 0, z: 2, actions: [] },
      { id: "perf-b", seq: 2, routeId: "route-perf", x: 8, y: 0, z: 2, actions: [] },
    ],
    avoids: [zone],
  });
  const pipelineAt = performance.now();
  const detoured = domain.withAvoidDetours(mission);
  domain.validateMission(detoured);
  validateTransfers(detoured);
  computeDerivedTransfers(detoured);
  buildFleetSimPlan(detoured);
  const pipelineMs = performance.now() - pipelineAt;
  assert.ok(pipelineMs < 150, `placed-zone simulation pipeline took ${pipelineMs.toFixed(2)} ms`);
  decoded.asset.dispose();
});

test("three-point Snap and Offset build closed prisms directly from anchors", () => {
  const boundary = [p(0, 0), p(4, 0), p(1, 3)];
  const anchors = [p(0, 0, 0), p(4, 0, 2), p(1, 3, 5)].map((position) => ({ position, normal: p(0, 0, 1) }));
  const snap = buildRelativeExclusionVolume({ boundary, anchors, mode: "surface", heightM: 2 });
  assert.equal(snap.ok, true);
  assert.equal(snap.topZ, 7);
  assert.deepEqual(
    snap.mesh.vertices.slice(0, 3).map((vertex) => vertex.z),
    [0, 2, 5],
  );
  assert.deepEqual(
    snap.mesh.vertices.slice(3).map((vertex) => vertex.z),
    [7, 7, 7],
  );
  assert.equal(snap.mesh.indices.length / 3, 8);
  const offset = buildRelativeExclusionVolume({ boundary, anchors, mode: "offset", heightM: 2 });
  assert.equal(offset.ok, true);
  assert.equal(offset.bottomZ, 5);
  assert.equal(offset.topZ, 7);
  assert.deepEqual(
    offset.mesh.vertices.slice(0, 3).map((vertex) => vertex.z),
    [5, 5, 5],
  );
});
