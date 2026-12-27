const test = require("node:test");
const assert = require("node:assert/strict");
const { addAreaWaypointGroundGuides } = require("../src/features/scene/area-waypoint-ground-guides.ts");

const Cesium = {
  Color: {
    WHITE: { withAlpha: (alpha) => ({ color: "white", alpha }) },
    BLACK: { withAlpha: (alpha) => ({ color: "black", alpha }) },
  },
  Cartesian3: {
    fromDegrees: (longitude, latitude, height) => [longitude, latitude, height],
    fromDegreesArrayHeights: (values) => values,
  },
  Cartographic: { fromDegrees: (longitude, latitude) => ({ longitude, latitude }) },
  PolylineDashMaterialProperty: class PolylineDashMaterialProperty {
    constructor(options) {
      Object.assign(this, options);
    }
  },
  ArcType: { NONE: "none" },
};

function viewerWithWorld(sampleHeight, extraPrimitives = []) {
  const world = { _msSurfaceRole: "world", show: true, ready: true };
  const overlay = { show: true };
  const globe = { show: true };
  const entities = [];
  const viewer = {
    scene: {
      sampleHeightSupported: true,
      sampleHeight,
      primitives: {
        length: 2 + extraPrimitives.length,
        get(index) {
          return [world, overlay, ...extraPrimitives][index];
        },
      },
      globe,
    },
    entities: { add: (entity) => entities.push(entity) },
  };
  return { viewer, entities, world, overlay, globe };
}

test("adds finite guides at each waypoint using World surface and restores hidden scene surfaces", () => {
  const state = viewerWithWorld(() => 12);
  const waypoints = [
    { id: "wp-1", x: 0, y: 0, z: 40 },
    { id: "wp-2", x: 3, y: 4, z: 50 },
  ];
  addAreaWaypointGroundGuides({
    viewer: state.viewer,
    Cesium,
    mission: {
      drones: [],
      waypoints: waypoints.map((waypoint, seq) => ({ ...waypoint, seq, generatedByArea: "area-1" })),
    },
    origin: { lat: 0, lng: 0 },
    area: { id: "area-1", assignedDroneId: null },
    worldModelActive: true,
    renderedHeight: (point) => point.z + 100,
    cssColor: () => "semantic-color",
  });
  assert.equal(state.entities.length, 4);
  assert.equal(state.entities[0].id, "ms-area-ground-guide-area-1-wp-1");
  assert.deepEqual(state.entities[0].polyline.positions, [0, 0, 140, 0, 0, 12]);
  assert.equal(state.entities[0].polyline.width, 1);
  assert.deepEqual(state.entities[0].polyline.material, { color: "white", alpha: 0.68 });
  assert.ok(state.entities[0].polyline.depthFailMaterial instanceof Cesium.PolylineDashMaterialProperty);
  assert.equal(state.entities[0].polyline.depthFailMaterial.color.alpha, 0.25);
  assert.equal(state.entities[0].polyline.depthFailMaterial.dashLength, 10);
  assert.notEqual(state.entities[0].polyline.material, state.entities[0].polyline.depthFailMaterial);
  assert.equal(state.entities[1].id, "ms-area-ground-guide-point-area-1-wp-1");
  assert.deepEqual(state.entities[1].point.color, { color: "white", alpha: 0.48 });
  assert.equal(Object.hasOwn(state.entities[1].point, "disableDepthTestDistance"), false);
  assert.equal(state.entities[2].polyline.positions[2], 150);
  assert.equal(state.entities[2].polyline.positions[5], 12);
  assert.equal(state.world.show, true);
  assert.equal(state.overlay.show, true);
  assert.equal(state.globe.show, true);
});

test("falls back safely for unavailable World and keeps zero or below-surface waypoint tops exact", () => {
  const viewer = {
    scene: { sampleHeightSupported: false, primitives: [], globe: { show: true, getHeight: () => 30 } },
    entities: { add: (entity) => entities.push(entity) },
  };
  const entities = [];
  addAreaWaypointGroundGuides({
    viewer,
    Cesium,
    mission: {
      drones: [],
      waypoints: [
        { id: "zero", x: 1, y: 2, z: 0, seq: 1, generatedByArea: "area-2" },
        { id: "low", x: 2, y: 3, z: -5, seq: 2, generatedByArea: "area-2" },
        { id: "bad", x: Number.NaN, y: 0, z: 10, seq: 3, generatedByArea: "area-2" },
      ],
    },
    origin: { lat: 0, lng: 0 },
    area: { id: "area-2", assignedDroneId: null },
    worldModelActive: true,
    renderedHeight: (point) => 100 + point.z,
    cssColor: () => "color",
  });
  assert.equal(entities.length, 4);
  assert.deepEqual(
    entities.filter((entity) => entity.polyline).map((entity) => entity.polyline.positions[2]),
    [100, 95],
  );
  assert.deepEqual(
    entities.filter((entity) => entity.polyline).map((entity) => entity.polyline.positions[5]),
    [30, 30],
  );
});

test("empty routes and failed World sampling add no invalid entities", () => {
  const state = viewerWithWorld(() => {
    throw new Error("sample unavailable");
  });
  addAreaWaypointGroundGuides({
    viewer: state.viewer,
    Cesium,
    mission: { drones: [], waypoints: [] },
    origin: { lat: 0, lng: 0 },
    area: { id: "empty", assignedDroneId: null },
    worldModelActive: true,
    renderedHeight: () => 10,
    cssColor: () => "color",
  });
  addAreaWaypointGroundGuides({
    viewer: state.viewer,
    Cesium,
    mission: { drones: [], waypoints: [{ id: "wp", x: 0, y: 0, z: 10, seq: 1, generatedByArea: "area-3" }] },
    origin: { lat: 0, lng: 0 },
    area: { id: "area-3", assignedDroneId: null },
    worldModelActive: true,
    renderedHeight: () => 10,
    cssColor: () => "color",
  });
  assert.equal(state.entities.length, 2);
  assert.deepEqual(state.entities[0].polyline.positions, [0, 0, 10, 0, 0, 0]);
});
