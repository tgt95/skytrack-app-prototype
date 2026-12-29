const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { resolveInitialMissionBasemapStyle } = require("../src/features/studio/use-studio-basemap-state.ts");

test("resolveInitialMissionBasemapStyle respects saved basemap before map scene and theme", () => {
  assert.equal(resolveInitialMissionBasemapStyle("satellite", true, true), "satellite");
  assert.equal(resolveInitialMissionBasemapStyle("light", false, true), "light");
  assert.equal(resolveInitialMissionBasemapStyle("dark", false, false), "dark");
});

test("resolveInitialMissionBasemapStyle falls back to basic for map scene or current theme once", () => {
  assert.equal(resolveInitialMissionBasemapStyle(undefined, true, true), "basic");
  assert.equal(resolveInitialMissionBasemapStyle(undefined, false, true), "dark");
  assert.equal(resolveInitialMissionBasemapStyle(undefined, false, false), "light");
});

test("useStudioBasemapState does not subscribe to themePreference or overwrite basemapStyle on theme switch", () => {
  const source = fs.readFileSync(path.join(__dirname, "../src/features/studio/use-studio-basemap-state.ts"), "utf8");
  assert.doesNotMatch(source, /themePreference/);
  assert.doesNotMatch(source, /matchMedia/);
  assert.doesNotMatch(source, /setBasemapStyle/);
  assert.match(source, /baselineRef/);
});
