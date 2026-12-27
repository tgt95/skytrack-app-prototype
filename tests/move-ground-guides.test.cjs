const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  syncMoveTargetGroundGuides,
  clearMoveTargetGroundGuides,
} = require("../src/features/scene/scene-move-guides.ts");

const source = (name) => fs.readFileSync(path.join(__dirname, "../src/features/scene", name), "utf8");
const pointDrag = source("scene-point-drag.ts");

test("authored XY drag updates its shared ground guide", () => {
  const body = pointDrag.slice(pointDrag.indexOf("const previewWpDrag"), pointDrag.indexOf("const commitWpDrag"));
  assert.match(body, /if \(wd\.mode === "z"\)[\s\S]*?updateWaypointGroundGuide\(wd\.id\)/);
  assert.match(body, /else \{[\s\S]*?pos\.setValue\(next\);\s*updateWaypointGroundGuide\(wd\.id\)/);
});

test("pending XY and Z previews send their updated Cartesian3 to the shared guide", () => {
  const body = pointDrag.slice(
    pointDrag.indexOf("const previewPendingDrag"),
    pointDrag.indexOf("const commitPendingDrag"),
  );
  assert.equal((body.match(/updatePositionGroundGuide\(next\)/g) || []).length, 2);
  assert.equal((body.match(/const next = Cesium\.Cartesian3\.fromDegrees/g) || []).length, 2);
});

test("pending waypoint drag is enabled for every draft tool and stays within the gesture line budget", () => {
  const gestures = source("scene-edit-gestures.ts");
  assert.match(
    gestures,
    /const isDraftTool = \(tool: SceneTool\) => tool === "route" \|\| tool === "area" \|\| isZoneTool\(tool\)/,
  );
  assert.match(
    gestures,
    /const pendingPressIdx = isDraftTool\(toolRef\.current\) && raw !== "ms-pending-remove" \? pendingIndex : null/,
  );
  assert.ok(gestures.split("\n").length - 1 <= 565);
});

function testCesium() {
  return {
    Color: { WHITE: { withAlpha: (alpha) => ({ alpha }) } },
    PolylineDashMaterialProperty: class {
      constructor(options) {
        Object.assign(this, options);
      }
    },
    Cartesian3: { fromDegrees: (lng, lat, z) => ({ lng, lat, z }), fromDegreesArrayHeights: (a) => a },
    Cartographic: { fromDegrees: (longitude, latitude) => ({ longitude, latitude }) },
    ArcType: { NONE: 0 },
  };
}
function setup() {
  const entities = [];
  const viewer = {
    isDestroyed: () => false,
    scene: {
      sampleHeightSupported: false,
      globe: { getHeight: () => 2 },
      requestRender() {},
      primitives: { length: 0 },
    },
    entities: {
      values: entities,
      add(entity) {
        entities.push(entity);
        return entity;
      },
      remove(entity) {
        const i = entities.indexOf(entity);
        if (i >= 0) entities.splice(i, 1);
      },
    },
  };
  const mission = {
    waypoints: [{ id: "wp", x: 1, y: 2, z: 12, seq: 0, routeId: "r" }],
    routes: [{ id: "r", label: "R" }],
    areas: [
      {
        id: "a",
        label: "A",
        points: [
          { x: 0, y: 0 },
          { x: 4, y: 0 },
          { x: 2, y: 4 },
        ],
      },
    ],
    avoids: [
      {
        id: "z",
        points: [
          { x: 0, y: 0 },
          { x: 2, y: 0 },
          { x: 1, y: 2 },
        ],
        shape: "polygon",
        heightM: 10,
      },
      { id: "c", points: [], shape: "cylinder", center: { x: 8, y: 9 }, radiusM: 5, heightM: 4 },
    ],
    takeoffAltM: 10,
    worldType: "3D",
    spawn: { x: 0, y: 0, z: 0 },
    origin: { lat: 0, lng: 0 },
    drones: [],
  };
  return { viewer, mission, entities, Cesium: testCesium() };
}

test("move guide sync and clear covers route, area, zone kinds, and cylinder samples", () => {
  const state = setup();
  for (const target of [
    { kind: "route", id: "r" },
    { kind: "area", id: "a" },
    { kind: "avoid", id: "z" },
    { kind: "inclusion", id: "z" },
    { kind: "noLanding", id: "z" },
    { kind: "avoid", id: "c" },
  ]) {
    syncMoveTargetGroundGuides(state.viewer, state.Cesium, state.mission, target);
    assert.ok(
      state.entities.some((entity) => entity.id.startsWith("ms-move-guide-line-")),
      target.kind,
    );
    assert.ok(
      state.entities.some((entity) => entity.id.startsWith("ms-move-guide-dot-")),
      target.kind,
    );
    assert.ok(
      state.entities.every((entity) => entity.polyline?.material?.dashLength === 12 || entity.point),
      "lines are dashed and anchors are points",
    );
    clearMoveTargetGroundGuides(state.viewer);
    assert.equal(state.entities.length, 0);
  }
  syncMoveTargetGroundGuides(state.viewer, state.Cesium, state.mission, { kind: "avoid", id: "c" });
  assert.equal(state.entities.filter((entity) => entity.id.startsWith("ms-move-guide-line-")).length, 5);
});
