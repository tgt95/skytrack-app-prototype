const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { describeSiteChangeImpact, clearMissionGeometry } = require("../src/domain/mission-site-change.ts");
const { deduplicateAddressSuggestions } = require("../src/features/search/use-address-search.ts");

const read = (path) => fs.readFileSync(path, "utf8");
const mission = (overrides = {}) => ({
  routes: [{ id: "r1" }, { id: "r2" }],
  waypoints: [{ id: "a" }, { id: "generated", generatedByArea: "area1" }],
  areas: [{ id: "area1" }],
  avoids: [{ id: "avoid1" }],
  sequenceOrder: [{ type: "route", id: "r1" }],
  ...overrides,
});

test("site impact counts authored geometry and clear returns a detached empty geometry", () => {
  const source = mission();
  assert.deepEqual(describeSiteChangeImpact(source), {
    routes: 2,
    authoredWaypoints: 1,
    areas: 1,
    avoids: 1,
    total: 5,
  });
  const cleared = clearMissionGeometry(source);
  assert.notEqual(cleared, source);
  assert.deepEqual([cleared.waypoints, cleared.areas, cleared.avoids, cleared.sequenceOrder], [[], [], [], []]);
  assert.equal(source.waypoints.length, 2);
});

test("world picker stages mode and world edits until apply and offers keep or clear choices", () => {
  const source = read("src/features/studio/mission-world-picker-dialog.tsx");
  assert.match(source, /stagedWorldType/);
  assert.match(source, /stagedWorldId/);
  assert.match(source, /onValueChange=\{\(value\) => setStagedWorldId/);
  assert.match(source, /onApplyWorldSelection\(/);
  assert.match(source, /Keep existing geometry/);
  assert.match(source, /Clear geometry/);
  assert.match(source, /Review site change/);
  assert.match(source, /RadioGroup/);
  assert.match(source, /RadioRoot/);
  assert.match(source, /reviewOpen/);
  assert.match(source, /<Button/);
  assert.match(source, /Mission mode/);
  assert.match(source, /Cancel/);
  assert.match(source, /Apply changes/);
});

test("address search stages populated mission moves and deduplicates normalized place coordinates", () => {
  const controls = read("src/features/search/address-search-controls.tsx");
  const hook = read("src/features/search/use-address-search.ts");
  assert.match(controls, /Move site to \{pendingAddressJump\.name\}/);
  assert.match(controls, /Keep geometry &amp; move/);
  assert.match(controls, /Clear geometry &amp; move/);
  assert.match(controls, /cancelAddressJump/);
  assert.match(
    hook,
    /if \(describeSiteChangeImpact\(currentMission\)\.total > 0\)\s*\{\s*setPendingAddressJump\(jump\)/,
  );
  assert.match(hook, /deduplicateAddressSuggestions/);
  const results = deduplicateAddressSuggestions([
    { displayName: "Leeville Pike, Lebanon", lat: 36.2, lon: -86.3 },
    { displayName: " leeville  pike, Lebanon ", lat: 36.2000001, lon: -86.3000001 },
    { displayName: "Old Leeville Pike, Lebanon", lat: 36.21, lon: -86.31 },
    { displayName: "Leeville Pike, Lebanon", lat: 36.1911797, lon: -86.3144342 },
  ]);
  assert.equal(results.length, 2);
});
