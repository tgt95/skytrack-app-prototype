const test = require("node:test");
const assert = require("node:assert/strict");
const {
  createWorldBaselineGridSegments,
  WORLD_BASELINE_GRID_ALTITUDE_M,
  WORLD_BASELINE_GRID_EXTENT_M,
  WORLD_BASELINE_GRID_SPACING_M,
} = require("../src/features/scene/world-baseline-grid.ts");

test("World baseline grid matches the fixed 100 m World editor grid", () => {
  const segments = createWorldBaselineGridSegments();
  const halfExtent = WORLD_BASELINE_GRID_EXTENT_M / 2;

  assert.equal(WORLD_BASELINE_GRID_EXTENT_M, 100);
  assert.equal(WORLD_BASELINE_GRID_SPACING_M, 5);
  assert.equal(WORLD_BASELINE_GRID_ALTITUDE_M, 0.01);
  assert.equal(segments.length, 42);

  for (let index = 0; index < segments.length; index += 2) {
    const eastWest = segments[index];
    const northSouth = segments[index + 1];
    assert.equal(eastWest.axis, "east-west");
    assert.equal(northSouth.axis, "north-south");
    assert.equal(eastWest.offsetM, northSouth.offsetM);
    assert.deepEqual(eastWest.start, [-halfExtent, eastWest.offsetM, WORLD_BASELINE_GRID_ALTITUDE_M]);
    assert.deepEqual(eastWest.end, [halfExtent, eastWest.offsetM, WORLD_BASELINE_GRID_ALTITUDE_M]);
    assert.deepEqual(northSouth.start, [northSouth.offsetM, -halfExtent, WORLD_BASELINE_GRID_ALTITUDE_M]);
    assert.deepEqual(northSouth.end, [northSouth.offsetM, halfExtent, WORLD_BASELINE_GRID_ALTITUDE_M]);
  }
  assert.equal(segments[0].offsetM, -halfExtent);
  assert.equal(segments.at(-1).offsetM, halfExtent);
});
