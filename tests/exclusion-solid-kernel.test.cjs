const { test, before } = require("node:test");
const assert = require("node:assert/strict");
const { resolveExclusionFreeSpace, checkExclusionSolidCollision } = require("../src/shared/exclusion-solid-kernel.ts");
const {
  classifyExclusionSolidPoint,
  intersectExclusionSolidSegment,
  validateExclusionSolidMesh,
} = require("../src/domain/exclusion-solid-query.ts");
let kernel;
before(async () => {
  const { default: Module } = await import("manifold-3d");
  kernel = await Module();
  kernel.setup();
});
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
function tunnel(beam = false) {
  const obstacles = [
    { id: "floor", mesh: box([0, 0, -1], [10, 10, 1]) },
    { id: "left", mesh: box([0, 0, 0], [1, 10, 8]) },
    { id: "right", mesh: box([9, 0, 0], [1, 10, 8]) },
    { id: "roof", mesh: box([0, 0, 5], [10, 10, 1]) },
  ];
  if (beam) obstacles.push({ id: "beam", mesh: box([1, 3, 2], [4, 4, 1]) });
  return { envelope: box([0, 0, 0], [10, 10, 8]), obstacles, seed: p(5, 5, 0.001) };
}
const close = (actual, expected, epsilon = 1e-8) =>
  assert.ok(Math.abs(actual - expected) <= epsilon, `${actual} != ${expected}`);
const requireResolved = (result) => {
  assert.equal(result.ok, true, JSON.stringify(result));
  return result;
};
test("tunnel chooses road component, retains source provenance and inputs", () => {
  const input = tunnel();
  input.obstacles[3].sourceFaceIds = Array.from({ length: 12 }, (_, i) => 800 + i);
  const before = JSON.stringify(input);
  const result = requireResolved(resolveExclusionFreeSpace(kernel, input));
  close(result.volumeM3, 400);
  assert.equal(result.componentCount, 2);
  assert.equal(validateExclusionSolidMesh(result.mesh).ok, true);
  assert.equal(classifyExclusionSolidPoint(result.mesh, p(5, 5, 2)).location, "INSIDE");
  assert.equal(classifyExclusionSolidPoint(result.mesh, p(5, 5, 7)).location, "OUTSIDE");
  assert.ok(result.sourceFaces.some((f) => f.sourceId === "roof" && f.faceId >= 800));
  assert.equal(JSON.stringify(input), before);
  close(requireResolved(resolveExclusionFreeSpace(kernel, { ...input, seed: p(5, 5, 6.001) })).volumeM3, 160);
});
test("overhang output agrees with pure point and segment queries at identical XY", () => {
  const result = requireResolved(resolveExclusionFreeSpace(kernel, tunnel(true)));
  close(result.volumeM3, 384);
  assert.deepEqual(
    [1, 2.5, 4].map((z) => classifyExclusionSolidPoint(result.mesh, p(3, 5, z)).location),
    ["INSIDE", "OUTSIDE", "INSIDE"],
  );
  assert.equal(intersectExclusionSolidSegment(result.mesh, p(3, 5, 2.2), p(3, 5, 2.8)).intersects, false);
  assert.equal(intersectExclusionSolidSegment(result.mesh, p(3, 5, -1), p(3, 5, 6)).intersects, true);
});
test("closed road input keeps exact contact and source IDs after envelope clipping", () => {
  const vertices = [
    [0, 0, 0],
    [4, 0, 0],
    [4, 4, 0],
    [0, 4, 0],
    [2, 2, 2],
    [0, 0, -1],
    [4, 0, -1],
    [4, 4, -1],
    [0, 4, -1],
    [2, 2, -1],
  ].map(([x, y, z]) => p(x, y, z));
  const indices = [0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    indices.push(i, 5 + i, 5 + j, i, 5 + j, j, 9, 5 + j, 5 + i);
  }
  const result = requireResolved(
    resolveExclusionFreeSpace(kernel, {
      envelope: box([0.5, 0.5, 0.5], [3, 3, 4.5]),
      obstacles: [
        {
          id: "road",
          mesh: { frame: "MISSION_ENU_METERS", vertices, indices },
          sourceFaceIds: Array.from({ length: 16 }, (_, i) => 100 + i),
        },
      ],
      seed: p(2, 2, 2.001),
    }),
  );
  close(result.volumeM3, 36);
  assert.equal(classifyExclusionSolidPoint(result.mesh, p(2, 2, 2)).location, "BOUNDARY");
  assert.equal(classifyExclusionSolidPoint(result.mesh, p(1, 1, 1)).location, "BOUNDARY");
  assert.deepEqual(
    [...new Set(result.sourceFaces.filter((f) => f.sourceId === "road").map((f) => f.faceId))].sort((a, b) => a - b),
    [100, 101, 102, 103],
  );
});
test("coordinate normalization preserves translated local shape", () => {
  const input = tunnel(true),
    shift = p(1e7, -2e7, 3e7),
    translate = (mesh) => ({
      ...mesh,
      vertices: mesh.vertices.map((v) => p(v.x + shift.x, v.y + shift.y, v.z + shift.z)),
    });
  const result = requireResolved(
    resolveExclusionFreeSpace(kernel, {
      envelope: translate(input.envelope),
      obstacles: input.obstacles.map((v) => ({ ...v, mesh: translate(v.mesh) })),
      seed: p(input.seed.x + shift.x, input.seed.y + shift.y, input.seed.z + shift.z),
    }),
  );
  close(result.volumeM3, 384);
  assert.ok(result.toleranceM >= 1e-7);
  assert.equal(
    classifyExclusionSolidPoint(result.mesh, p(3 + shift.x, 5 + shift.y, 2.5 + shift.z), result.toleranceM).location,
    "OUTSIDE",
  );
});
test("open input, geometry budgets and invalid/ambiguous seeds fail explicitly", () => {
  const input = tunnel(),
    open = {
      ...input.obstacles[0],
      mesh: { ...input.obstacles[0].mesh, indices: input.obstacles[0].mesh.indices.slice(3) },
    };
  assert.equal(
    resolveExclusionFreeSpace(kernel, { ...input, obstacles: [open] }).diagnostic.code,
    "NON_MANIFOLD_INPUT",
  );
  assert.equal(resolveExclusionFreeSpace(kernel, input, { maxTriangles: 20 }).diagnostic.code, "GEOMETRY_BUDGET");
  assert.equal(resolveExclusionFreeSpace(kernel, input, { toleranceM: NaN }).diagnostic.code, "INVALID_SETTINGS");
  assert.equal(resolveExclusionFreeSpace(kernel, { ...input, seed: p(100, 100, 100) }).diagnostic.code, "INVALID_SEED");
  assert.equal(resolveExclusionFreeSpace(kernel, { ...input, seed: p(5, 5, 0) }).diagnostic.code, "AMBIGUOUS_SEED");
  assert.equal(resolveExclusionFreeSpace(kernel, { ...input, seed: p(NaN, 0, 0) }).diagnostic.code, "INVALID_SEED");
});
test("Offset collision includes roof intersection and zero-volume contact", () => {
  const obstacles = [{ id: "roof", mesh: box([0, 0, 5], [10, 10, 1]) }];
  const overlap = checkExclusionSolidCollision(kernel, { candidate: box([2, 1, 2], [6, 8, 4]), obstacles });
  assert.equal(overlap.ok, true);
  assert.equal(overlap.blocked, true);
  close(overlap.collisions[0].intersectionVolumeM3, 48);
  const touching = checkExclusionSolidCollision(kernel, { candidate: box([2, 1, 2], [6, 8, 3]), obstacles });
  assert.equal(touching.ok, true);
  assert.equal(touching.blocked, true);
  close(touching.collisions[0].intersectionVolumeM3, 0);
  close(touching.collisions[0].gapM, 0);
  const clear = checkExclusionSolidCollision(kernel, { candidate: box([2, 1, 0.5], [6, 8, 2]), obstacles });
  assert.equal(clear.ok, true);
  assert.equal(clear.blocked, false);
});
test("finally cleans ingested solids on kernel failure and boundary early return", () => {
  const Native = kernel.Manifold,
    probe = Native.cube();
  let deleteOwner = Object.getPrototypeOf(probe);
  while (!Object.hasOwn(deleteOwner, "delete")) deleteOwner = Object.getPrototypeOf(deleteOwner);
  const originalDelete = deleteOwner.delete;
  probe.delete();
  let constructed = 0,
    deleted = 0;
  deleteOwner.delete = function () {
    if (typeof this.volume === "function" && typeof this.getMesh64 === "function") deleted++;
    return originalDelete.call(this);
  };
  const proxy = new Proxy(Native, {
    construct(target, args) {
      constructed++;
      return Reflect.construct(target, args);
    },
    get(target, key) {
      if (key === "union")
        return () => {
          throw new Error("injected union failure");
        };
      return Reflect.get(target, key);
    },
  });
  try {
    const result = resolveExclusionFreeSpace(
      { ...kernel, Manifold: proxy },
      { envelope: box(), obstacles: [{ id: "obstacle", mesh: box([3, 3, 3], [2, 2, 2]) }], seed: p(1, 1, 1) },
    );
    assert.equal(result.ok, false);
    assert.equal(result.diagnostic.code, "KERNEL_ERROR");
    assert.equal(constructed, 2);
    assert.equal(deleted, 2);
    deleted = 0;
    const boundary = resolveExclusionFreeSpace(kernel, { envelope: box(), obstacles: [], seed: p(0, 5, 5) });
    assert.equal(boundary.diagnostic.code, "AMBIGUOUS_SEED");
    assert.equal(deleted, 2);
  } finally {
    deleteOwner.delete = originalDelete;
  }
});
