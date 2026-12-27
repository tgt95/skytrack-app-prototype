const test = require("node:test");
const assert = require("node:assert/strict");
const { parseMissionViewSearch, serializeMissionViewSearch } = require("../src/features/studio/mission-view-url.ts");
const wind = require("../src/domain/wind-direction.ts");

test("report and simulation suppress conflicting design views", () => {
  assert.deepEqual(parseMissionViewSearch("?tab=report&stage=simulation&view=code"), {
    appTab: "report",
    stage: "design",
    panelView: "design",
  });
  assert.deepEqual(parseMissionViewSearch("?stage=simulation&view=code"), {
    appTab: "plan",
    stage: "simulation",
    panelView: "design",
  });
});

test("preview serialization removes stale view keys and retains unrelated parameters", () => {
  const view = { appTab: "plan", stage: "design", panelView: "preview" };
  const query = serializeMissionViewSearch(view, "?tab=fly&stage=simulation&view=code&ref=1");
  assert.deepEqual([...new URLSearchParams(query)].sort(), [
    ["ref", "1"],
    ["view", "preview"],
  ]);
});

test("wind azimuth conversion normalizes and round trips cardinal angles", () => {
  for (const [angle, from] of [
    [0, 270],
    [90, 180],
    [270, 0],
    [360, 270],
    [-90, 0],
  ]) {
    assert.equal(wind.enuPushToAzimuthToMeteorologicalFrom(angle), from);
    assert.equal(wind.meteorologicalFromAzimuthToEnuPushTo(from), ((angle % 360) + 360) % 360);
  }
});
