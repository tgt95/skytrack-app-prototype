const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");

const root = path.resolve(__dirname, "../src");
const source = (file) => fs.readFileSync(path.join(root, file), "utf8");
const { shiftRouteWaypointsToFloor, routeFloorM } = require("../src/features/design/use-route-edit-actions.ts");
const { emptyMission } = require("../src/domain/mission-model.ts");
test("AreaEditPanel uses SliderField for line spacing, orientation and scan padding", () => {
  const panel = source("features/design/panels/area-edit-panel.tsx");
  assert.equal((panel.match(/<SliderField/g) || []).length, 3);
  for (const label of ["Line spacing", "Orientation", "Scan padding"])
    assert.match(panel, new RegExp(`label="${label}"`));
  assert.match(panel, /updateDistance\("lineSpacingM", value/);
  assert.match(panel, /orientationDeg\) => onDraftChange/);
  assert.match(panel, /updateDistance\("paddingM", value/);
});

test("Route menu exposes Edit route and route edit panel has commit and cancel actions", () => {
  const menu = source("features/design/sequence/route-sequence-card-header.tsx");
  assert.match(menu, /<MenuItem onClick=\{onEditRoute\}>Edit route<\/MenuItem>/);
  const panel = source("features/design/panels/route-edit-panel.tsx");
  assert.match(panel, /onClick=\{onCancel\}/);
  assert.match(panel, /event\.preventDefault\(\);[\s\S]*onCommit\(\);/);
  assert.match(panel, /label="Floor altitude"/);
});

test("route floor shift moves only authored route waypoints and clamps altitude", () => {
  const mission = {
    ...emptyMission(),
    takeoffAltM: 8,
    routes: [
      { id: "r1", label: "Route 1" },
      { id: "r2", label: "Route 2" },
    ],
    waypoints: [
      { id: "a", routeId: "r1", x: 0, y: 0, z: 5, seq: 1, actions: [] },
      { id: "b", routeId: "r1", x: 1, y: 0, z: 7, seq: 2, actions: [] },
      { id: "c", routeId: "r2", x: 2, y: 0, z: 10, seq: 3, actions: [] },
      { id: "area", routeId: "r1", generatedByArea: "area-1", x: 3, y: 0, z: 4, seq: 4, actions: [] },
      { id: "avoid", routeId: "r1", generatedByAvoid: "avoid-1", x: 4, y: 0, z: 3, seq: 5, actions: [] },
    ],
  };
  const shifted = shiftRouteWaypointsToFloor(mission, "r1", 9);
  assert.equal(routeFloorM(shifted.waypoints.slice(0, 2), mission.takeoffAltM), 9);
  assert.deepEqual(
    shifted.waypoints.map((waypoint) => waypoint.z),
    [9, 11, 10, 4, 3],
  );
  const clamped = shiftRouteWaypointsToFloor(mission, "r1", 0);
  assert.deepEqual(
    clamped.waypoints.slice(0, 2).map((waypoint) => waypoint.z),
    [0, 2],
  );
});

test("scene floor plane stays visible while an edited exclusion ruler is active", () => {
  const viewport = source("features/studio/studio-shell-scene-viewport.tsx");
  assert.match(viewport, /\(drawingActive \|\| Boolean\(editedExclusionRuler\)\)/);
});

test("Route and Area edit rulers publish a zero minimum while exclusion rulers retain their negative floor", () => {
  const editActions = source("features/design/use-route-edit-actions.ts");
  const viewport = source("features/studio/studio-scene-viewport.tsx");
  assert.match(editActions, /valueM: Math\.max\(0, area\.baseAltM \?\? 0\),\s*min: 0,/);
  assert.match(editActions, /valueM,\s*min: 0,\s*points:/);
  assert.match(viewport, /min: editedExclusionRuler\.min \?\? EXCLUSION_FLOOR_MIN/);
  assert.match(viewport, /\? \{ min: EXCLUSION_FLOOR_MIN, clampValue: clampExclusionFloor \}/);
  assert.match(viewport, /\? clampSnapRuler : clampExclusionFloor/);
});
