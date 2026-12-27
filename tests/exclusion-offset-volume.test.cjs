const test = require("node:test");
const assert = require("node:assert/strict");
const { selectSurfacePatch } = require("../src/domain/exclusion-surface-patch.ts");
const { resolveOffsetVolume } = require("../src/domain/exclusion-offset-volume.ts");
const { queryWorldSurfaceRay } = require("../src/domain/exclusion-surface-query.ts");
const identity = { worldId: "w", revisionId: "r", assetId: "a", transformKey: "t" };
const ring = [
  { x: -1, y: -1 },
  { x: 1, y: -1 },
  { x: 1, y: 1 },
  { x: -1, y: 1 },
];
const tri = (a, b, c, index = 0, primitiveId = "world") => ({ a, b, c, triangleIndex: index, primitiveId });
const floor = [
  tri({ x: -2, y: -2, z: 0 }, { x: 2, y: -2, z: 0 }, { x: 2, y: 2, z: 0 }, 0),
  tri({ x: -2, y: -2, z: 0 }, { x: 2, y: 2, z: 0 }, { x: -2, y: 2, z: 0 }, 1),
];
function setup(extra = []) {
  const world = { frame: "MISSION_ENU_METERS", identity, triangles: [...floor, ...extra] };
  const seed = queryWorldSurfaceRay(
    { ...world, triangles: floor },
    { origin: { x: -0.3, y: 0.2, z: 1 }, direction: { x: 0, y: 0, z: -1 } },
  ).hit;
  const result = selectSurfacePatch(world, seed, ring);
  assert.equal(result.ok, true);
  return { world, patch: result.patch };
}
function box(min, max, start = 10) {
  const v = [
    { x: min, y: min, z: min },
    { x: max, y: min, z: min },
    { x: max, y: max, z: min },
    { x: min, y: max, z: min },
    { x: min, y: min, z: max },
    { x: max, y: min, z: max },
    { x: max, y: max, z: max },
    { x: min, y: max, z: max },
  ];
  const faces = [
    [2, 1, 0],
    [3, 2, 0],
    [4, 5, 6],
    [4, 6, 7],
    [0, 1, 5],
    [0, 5, 4],
    [1, 2, 6],
    [1, 6, 5],
    [2, 3, 7],
    [2, 7, 6],
    [3, 0, 4],
    [3, 4, 7],
  ];
  return faces.map((ids, i) => tri(v[ids[0]], v[ids[1]], v[ids[2]], start + i, "shell"));
}

test("Offset uses maximum support plus gap and builds closed outward-wound prism", () => {
  const { world, patch } = setup(),
    before = JSON.stringify({ world, patch });
  const result = resolveOffsetVolume(world, patch, 2, 3);
  assert.equal(result.ok, true);
  assert.equal(result.volume.baseZ, 2);
  assert.equal(result.volume.topZ, 5);
  const { vertices, indices } = result.volume.mesh;
  const edges = new Map();
  let signedVolume = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const ids = indices.slice(i, i + 3);
    for (let j = 0; j < 3; j++) {
      const a = ids[j],
        b = ids[(j + 1) % 3],
        key = [Math.min(a, b), Math.max(a, b)].join(":");
      edges.set(key, [...(edges.get(key) ?? []), a < b ? 1 : -1]);
    }
    const [a, b, c] = ids.map((id) => vertices[id]);
    signedVolume += (a.x * (b.y * c.z - b.z * c.y) + a.y * (b.z * c.x - b.x * c.z) + a.z * (b.x * c.y - b.y * c.x)) / 6;
  }
  assert.ok([...edges.values()].every((v) => v.length === 2 && v[0] + v[1] === 0));
  assert.ok(Math.abs(signedVolume - 12) < 1e-9);
  assert.equal(JSON.stringify({ world, patch }), before);
  assert.equal(resolveOffsetVolume(world, patch, 0, 2).ok, true);
});

test("roof and vertical wall contact block rather than reselect support", () => {
  const roof = [
    tri({ x: -2, y: -2, z: 3 }, { x: 2, y: -2, z: 3 }, { x: 2, y: 2, z: 3 }, 2),
    tri({ x: -2, y: -2, z: 3 }, { x: 2, y: 2, z: 3 }, { x: -2, y: 2, z: 3 }, 3),
  ];
  const a = setup(roof);
  const blocked = resolveOffsetVolume(a.world, a.patch, 2, 2);
  assert.equal(blocked.ok, false);
  assert.equal(blocked.diagnostic.code, "OTHER_LAYER_COLLISION");
  assert.ok(blocked.collisions.length > 0);
  const wall = [tri({ x: 0, y: -2, z: 1 }, { x: 0, y: 2, z: 1 }, { x: 0, y: 0, z: 6 }, 4)];
  const b = setup(wall);
  assert.equal(resolveOffsetVolume(b.world, b.patch, 2, 2).diagnostic.code, "OTHER_LAYER_COLLISION");
});

test("closed containment blocks and open enclosing surfaces remain unresolved", () => {
  const closed = setup(box(-5, 5));
  assert.equal(resolveOffsetVolume(closed.world, closed.patch, 1, 1).diagnostic.code, "OTHER_LAYER_COLLISION");
  const open = setup(box(-5, 5).slice(1));
  assert.equal(resolveOffsetVolume(open.world, open.patch, 1, 1).diagnostic.code, "UNRESOLVED_CONTAINMENT");
});

test("invalid settings and stale selection do not create usable Offset geometry", () => {
  const { world, patch } = setup();
  assert.equal(resolveOffsetVolume(world, patch, -1, 1).diagnostic.code, "INVALID_SETTINGS");
  assert.equal(resolveOffsetVolume(world, patch, 1, 0).diagnostic.code, "INVALID_SETTINGS");
  assert.equal(resolveOffsetVolume(world, patch, Infinity, 1).diagnostic.code, "INVALID_SETTINGS");
  assert.equal(
    resolveOffsetVolume({ ...world, identity: { ...identity, assetId: "other" } }, patch, 1, 1).diagnostic.code,
    "STALE_WORLD",
  );
});

test("clipped slope maximum drives Offset and concave notch is not filled", () => {
  const slope = floor.map((t) => ({
    ...t,
    a: { ...t.a, z: t.a.x + 2 * t.a.y },
    b: { ...t.b, z: t.b.x + 2 * t.b.y },
    c: { ...t.c, z: t.c.x + 2 * t.c.y },
  }));
  const world = { frame: "MISSION_ENU_METERS", identity, triangles: slope };
  const hit = queryWorldSurfaceRay(world, { origin: { x: -0.3, y: 0.2, z: 10 }, direction: { x: 0, y: 0, z: -1 } }).hit;
  const patch = selectSurfacePatch(world, hit, ring).patch;
  const volume = resolveOffsetVolume(world, patch, 2, 2);
  assert.equal(volume.ok, true);
  assert.equal(volume.volume.baseZ, 5);
  const notch = tri({ x: 0.2, y: 0.2, z: 2 }, { x: 0.8, y: 0.2, z: 2 }, { x: 0.5, y: 0.8, z: 2 }, 5, "notch");
  const setupResult = setup([notch]);
  const l = [
    { x: -1, y: -1 },
    { x: 1, y: -1 },
    { x: 1, y: 0 },
    { x: 0, y: 0 },
    { x: 0, y: 1 },
    { x: -1, y: 1 },
  ];
  const selected = selectSurfacePatch(setupResult.world, setupResult.patch.seed, l);
  assert.equal(selected.ok, true);
  assert.equal(resolveOffsetVolume(setupResult.world, selected.patch, 1, 2).ok, true);
});

test("gap zero can touch adjacent triangles of the same support outside footprint", () => {
  const a = { x: -1, y: -1, z: 0 },
    b = { x: 1, y: -1, z: 0 },
    c = { x: 1, y: 1, z: 0 },
    d = { x: -1, y: 1, z: 0 };
  const source = [tri(a, b, c, 0), tri(a, c, d, 1), tri(b, { x: 3, y: -1, z: 0 }, c, 2)];
  const world = { frame: "MISSION_ENU_METERS", identity, triangles: source };
  const hit = queryWorldSurfaceRay(world, { origin: { x: -0.3, y: 0.2, z: 1 }, direction: { x: 0, y: 0, z: -1 } }).hit;
  const patch = selectSurfacePatch(world, hit, ring);
  assert.equal(patch.ok, true);
  assert.equal(resolveOffsetVolume(world, patch.patch, 0, 1).ok, true);
});
