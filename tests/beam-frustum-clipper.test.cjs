const test = require("node:test");
const assert = require("node:assert/strict");
const { computeClippedSweepEnu } = require("../src/features/scene/beam-frustum-clipper.ts");

test("clipped sweep with no corner rays returns an empty geometry shape", () => {
  assert.deepEqual(computeClippedSweepEnu({ x: 0, y: 0, z: 1 }, [], { x: 1, y: 0 }, 0, 100), {
    rayEnds: [],
    faces: [],
    groundFootprint: [],
    farCap: [],
  });
});
