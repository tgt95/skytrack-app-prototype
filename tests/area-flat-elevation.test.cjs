const test = require("node:test");
const assert = require("node:assert/strict");
const Cesium = require("cesium");
const { emptyMission, lngLatToEnu } = require("../src/domain/mission-model.ts");
const {
  missionAreaReferenceGroundElevation,
  missionAreaRenderedHeight,
  missionGroundElevation,
  missionWaypointRenderedHeight,
} = require("../src/features/scene/mission-ground-elevation.ts");
const { missionGroundElevationForSample } = require("../src/features/scene/mission-leg-elevation.ts");
const { syncCaptureEntities } = require("../src/features/scene/sync-capture-layer.ts");
const { MOCK_FOOTPRINT_RENDER_LIFT_M } = require("../src/features/scene/mission-scene-helpers.ts");

const origin = { lat: 0, lng: 0 };
const viewer = { scene: { globe: { getHeight: () => 0 } } };

function slopedMission(terrainAwareness = false) {
  const mission = {
    ...emptyMission(),
    origin,
    terrainLayer: {
      bbox: [-0.02, -0.02, 0.02, 0.02],
      gridSize: 2,
      widthM: 4000,
      baseElevationM: 0,
      sourceResolutionM: 1000000,
      elevationsM: [0, 0, 300, 300],
    },
    areas: [
      {
        id: "a1",
        label: "Area 1",
        points: [
          { x: -800, y: -500 },
          { x: 800, y: -500 },
          { x: 800, y: 500 },
          { x: -800, y: 500 },
        ],
        scanLines: [
          [
            { x: 0, y: -800 },
            { x: 0, y: 800 },
          ],
        ],
        reconnaissance: { enabled: true, terrainAwareness },
      },
    ],
    waypoints: [
      { id: "a-wp-1", seq: 1, x: 0, y: -800, z: 40, actions: [], generatedByArea: "a1" },
      { id: "a-wp-2", seq: 2, x: 0, y: 800, z: 40, actions: [], generatedByArea: "a1" },
      { id: "r-wp-1", seq: 3, routeId: "r1", x: -800, y: 0, z: 40, actions: [] },
    ],
  };
  return mission;
}

test("flat Area reference uses highest sampled terrain and keeps waypoint height constant", () => {
  const mission = slopedMission();
  const area = mission.areas[0];
  const flat = missionAreaReferenceGroundElevation(viewer, Cesium, mission, origin, area);
  assert.equal(typeof flat, "number");
  const heights = area.scanLines[0].map((point) =>
    missionAreaRenderedHeight(viewer, Cesium, mission, origin, area, { ...point, z: 40 }),
  );
  assert.deepEqual(new Set(heights), new Set([flat + 40]));
  assert.equal(missionWaypointRenderedHeight(viewer, Cesium, mission, origin, mission.waypoints[0]), flat + 40);
});

test("terrain-aware Area samples terrain per point; flat Area simulation leg stays level", () => {
  const mission = slopedMission(true);
  const area = mission.areas[0];
  const heights = area.scanLines[0].map((point) =>
    missionAreaRenderedHeight(viewer, Cesium, mission, origin, area, { ...point, z: 40 }),
  );
  assert.notEqual(heights[0], heights[1]);
  area.reconnaissance.terrainAwareness = false;
  const ground = missionAreaReferenceGroundElevation(viewer, Cesium, mission, origin, area);
  const plan = {
    duration: 10,
    legs: [{ t0: 0, t1: 10, dwell: 0, ax: 0, ay: -800, bx: 0, by: 800, curveGroup: "area:a1" }],
  };
  assert.equal(missionGroundElevationForSample(viewer, Cesium, mission, origin, plan, 5, { x: 0, y: 0 }), ground);
  const routePlan = {
    duration: 10,
    legs: [{ t0: 0, t1: 10, dwell: 0, ax: -800, ay: -500, bx: 800, by: -500, curveGroup: "route:r1" }],
  };
  const routeGround = missionGroundElevationForSample(viewer, Cesium, mission, origin, routePlan, 5, { x: 0, y: -500 });
  assert.equal(routeGround, missionGroundElevation(viewer, Cesium, mission, origin, { x: 0, y: -500 }));
});

function createEntityViewer() {
  const list = [];
  return {
    scene: { globe: { getHeight: () => 0 } },
    entities: {
      values: list,
      add(entity) {
        list.push(entity);
        return entity;
      },
      remove(entity) {
        const index = list.indexOf(entity);
        if (index < 0) return false;
        list.splice(index, 1);
        return true;
      },
    },
  };
}

function heightOf(cartesian) {
  return Cesium.Cartographic.fromCartesian(cartesian).height;
}

function enuAt(cartesian) {
  const carto = Cesium.Cartographic.fromCartesian(cartesian);
  return lngLatToEnu(Cesium.Math.toDegrees(carto.longitude), Cesium.Math.toDegrees(carto.latitude), origin);
}

function surfaceAt(mission, cartesian) {
  const pt = enuAt(cartesian);
  return missionGroundElevation(viewer, Cesium, mission, origin, pt) + MOCK_FOOTPRINT_RENDER_LIFT_M;
}

function steepCliffMission(terrainAwareness = false) {
  const mission = slopedMission(terrainAwareness);
  mission.terrainLayer = { ...mission.terrainLayer, sourceResolutionM: 10 };
  return mission;
}

test("syncCaptureEntities keeps compact frustum rigid while draping expanded beam and footprints onto sloped DEM", () => {
  const mission = steepCliffMission(false);
  mission.waypoints = [
    {
      id: "a-wp-1",
      seq: 1,
      x: 0,
      y: 800,
      z: 40,
      generatedByArea: "a1",
      actions: [{ id: "act-p1", kind: "photo", label: "Photo capture" }],
    },
    {
      id: "a-wp-2",
      seq: 2,
      x: 0,
      y: 700,
      z: 40,
      generatedByArea: "a1",
      actions: [{ id: "act-p2", kind: "photo", label: "Photo capture" }],
    },
  ];
  const area = mission.areas[0];
  const flatGround = missionAreaReferenceGroundElevation(viewer, Cesium, mission, origin, area);
  const localGround = missionGroundElevation(viewer, Cesium, mission, origin, mission.waypoints[0]);
  assert.ok(
    flatGround - localGround > 100,
    `test DEM has steep slope beneath Area waypoint (flat=${flatGround}, local=${localGround})`,
  );

  const compactViewer = createEntityViewer();
  syncCaptureEntities({
    viewer: compactViewer,
    Cesium,
    mission,
    focusedPhotoWaypointId: null,
    selectedWaypointId: null,
    showPhotoMarkers: true,
    showCameraFootprint: true,
    footprintOpacity: 40,
  });

  const base = compactViewer.entities.values.find((e) => e.id === "ms-photo-base-a-wp-1");
  const rays = compactViewer.entities.values.find((e) => e.id === "ms-photo-rays-a-wp-1");
  const footprint = compactViewer.entities.values.find((e) => e.id === "ms-camera-footprint-a-wp-1");
  const footprintOutline = compactViewer.entities.values.find((e) => e.id === "ms-camera-footprint-outline-a-wp-1");
  assert.ok(base && rays && footprint && footprintOutline);

  const compactOriginH = heightOf(rays.polyline.positions[0]);
  assert.ok(Math.abs(compactOriginH - (flatGround + 40)) < 1e-3);
  for (const pos of base.polyline.positions) {
    assert.ok(
      Math.abs(heightOf(pos) - compactOriginH) <= 5,
      `compact frustum corner height ${heightOf(pos)} stays within 5 m of origin ${compactOriginH}`,
    );
  }
  assert.equal(footprint.polygon.classificationType, Cesium.ClassificationType.TERRAIN);
  assert.equal(footprint.polygon.perPositionHeight, undefined);
  for (const pos of footprint.polygon.hierarchy.positions) {
    const expected = surfaceAt(mission, pos);
    assert.ok(Math.abs(heightOf(pos) - expected) < 0.2, `footprint vertex ${heightOf(pos)} matches DEM ${expected}`);
  }
  const fpHeights = footprint.polygon.hierarchy.positions.map(heightOf);
  assert.ok(Math.max(...fpHeights) - Math.min(...fpHeights) > 1, "footprint drapes across sloped terrain heights");

  const focusedViewer = createEntityViewer();
  syncCaptureEntities({
    viewer: focusedViewer,
    Cesium,
    mission,
    focusedPhotoWaypointId: "a-wp-1",
    selectedWaypointId: null,
    showPhotoMarkers: true,
    showCameraFootprint: true,
    footprintOpacity: 40,
  });
  const focusRays = focusedViewer.entities.values.filter((e) => e.id.startsWith("ms-photo-focus-ray-a-wp-1-"));
  const focusFootprint = focusedViewer.entities.values.find((e) => e.id === "ms-photo-hover-footprint-a-wp-1");
  const focusOutline = focusedViewer.entities.values.find((e) => e.id === "ms-photo-hover-footprint-outline-a-wp-1");
  const camFootprint = focusedViewer.entities.values.find((e) => e.id === "ms-camera-footprint-a-wp-1");
  assert.equal(focusRays.length, 4);
  assert.ok(focusFootprint && focusOutline && camFootprint);

  const rayEndHeights = focusRays.map((ray) => heightOf(ray.polyline.positions[1]));
  for (const ray of focusRays) {
    assert.ok(Math.abs(heightOf(ray.polyline.positions[0]) - (flatGround + 40)) < 1e-3);
    const endPos = ray.polyline.positions[1];
    const expected = surfaceAt(mission, endPos);
    assert.ok(Math.abs(heightOf(endPos) - expected) < 0.2, `ray end ${heightOf(endPos)} matches DEM ${expected}`);
  }
  assert.ok(
    Math.max(...rayEndHeights) - Math.min(...rayEndHeights) > 1,
    "focused ray ends follow the slope rather than a flat plane",
  );
  assert.equal(focusFootprint.polygon.classificationType, Cesium.ClassificationType.TERRAIN);
  assert.equal(focusFootprint.polygon.perPositionHeight, undefined);
  for (const pos of focusFootprint.polygon.hierarchy.positions) {
    const expected = surfaceAt(mission, pos);
    assert.ok(
      Math.abs(heightOf(pos) - expected) < 0.2,
      `focus footprint vertex ${heightOf(pos)} matches DEM ${expected}`,
    );
  }
  for (const pos of camFootprint.polygon.hierarchy.positions) {
    const expected = surfaceAt(mission, pos);
    assert.ok(
      Math.abs(heightOf(pos) - expected) < 0.2,
      `camera footprint vertex ${heightOf(pos)} matches DEM ${expected}`,
    );
  }

  // Fallback to perPositionHeight when Cesium stub omits ClassificationType.
  const CesiumWithoutClassification = { ...Cesium, ClassificationType: undefined };
  const fallbackViewer = createEntityViewer();
  syncCaptureEntities({
    viewer: fallbackViewer,
    Cesium: CesiumWithoutClassification,
    mission,
    focusedPhotoWaypointId: "a-wp-1",
    selectedWaypointId: null,
    showPhotoMarkers: true,
    showCameraFootprint: true,
    footprintOpacity: 40,
  });
  const fallbackFocusFp = fallbackViewer.entities.values.find((e) => e.id === "ms-photo-hover-footprint-a-wp-1");
  const fallbackFocusOutline = fallbackViewer.entities.values.find(
    (e) => e.id === "ms-photo-hover-footprint-outline-a-wp-1",
  );
  assert.ok(fallbackFocusFp);
  assert.equal(fallbackFocusFp.polygon.perPositionHeight, true);
  assert.equal(fallbackFocusFp.polygon.outline, true);
  assert.equal(fallbackFocusOutline, undefined);

  // Also verify oblique capture where farCap (`ms-photo-focus-ground-*`) is emitted.
  mission.waypoints[0].actions = [
    {
      id: "act-g1",
      kind: "gimbal-angle",
      label: "Gimbal angle",
      gimbalRollDeg: 0,
      gimbalPitchDeg: -11,
      gimbalYawDeg: 0,
    },
    { id: "act-p1", kind: "photo", label: "Photo capture" },
  ];
  const obliqueViewer = createEntityViewer();
  syncCaptureEntities({
    viewer: obliqueViewer,
    Cesium,
    mission,
    focusedPhotoWaypointId: "a-wp-1",
    selectedWaypointId: null,
    showPhotoMarkers: true,
    showCameraFootprint: false,
    footprintOpacity: 40,
  });
  const focusGround = obliqueViewer.entities.values.find((e) => e.id === "ms-photo-focus-ground-a-wp-1");
  assert.ok(focusGround);
  for (const pos of focusGround.polyline.positions) {
    const h = heightOf(pos);
    const expected = surfaceAt(mission, pos);
    assert.ok(
      h >= expected - 0.2 && h <= flatGround + 100,
      `oblique farCap vertex height ${h} stays above actual terrain ${expected}`,
    );
  }
});

test("syncCaptureEntities drapes terrain-aware Area beam and footprint onto local DEM heights", () => {
  const mission = steepCliffMission(true);
  mission.waypoints = [
    {
      id: "a-wp-1",
      seq: 1,
      x: 0,
      y: -800,
      z: 40,
      generatedByArea: "a1",
      actions: [{ id: "act-p1", kind: "photo", label: "Photo capture" }],
    },
    {
      id: "a-wp-2",
      seq: 2,
      x: 0,
      y: -700,
      z: 40,
      generatedByArea: "a1",
      actions: [{ id: "act-p2", kind: "photo", label: "Photo capture" }],
    },
  ];
  const localGround = missionGroundElevation(viewer, Cesium, mission, origin, mission.waypoints[0]);

  const entityViewer = createEntityViewer();
  syncCaptureEntities({
    viewer: entityViewer,
    Cesium,
    mission,
    focusedPhotoWaypointId: "a-wp-1",
    selectedWaypointId: null,
    showPhotoMarkers: true,
    showCameraFootprint: true,
    footprintOpacity: 40,
  });
  const focusRays = entityViewer.entities.values.filter((e) => e.id.startsWith("ms-photo-focus-ray-a-wp-1-"));
  const camFootprint = entityViewer.entities.values.find((e) => e.id === "ms-camera-footprint-a-wp-1");
  assert.equal(focusRays.length, 4);
  assert.ok(camFootprint);

  const rayEndHeights = focusRays.map((ray) => heightOf(ray.polyline.positions[1]));
  for (const ray of focusRays) {
    assert.ok(Math.abs(heightOf(ray.polyline.positions[0]) - (localGround + 40)) < 1e-3);
    const expected = surfaceAt(mission, ray.polyline.positions[1]);
    assert.ok(
      Math.abs(heightOf(ray.polyline.positions[1]) - expected) < 0.2,
      `ray end ${heightOf(ray.polyline.positions[1])} matches DEM ${expected}`,
    );
  }
  assert.ok(Math.max(...rayEndHeights) - Math.min(...rayEndHeights) > 1, "ray ends follow sloped terrain");
  for (const pos of camFootprint.polygon.hierarchy.positions) {
    const expected = surfaceAt(mission, pos);
    assert.ok(
      Math.abs(heightOf(pos) - expected) < 0.2,
      `camera footprint vertex ${heightOf(pos)} matches DEM ${expected}`,
    );
  }
});
