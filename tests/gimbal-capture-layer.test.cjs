const test = require("node:test");
const assert = require("node:assert/strict");
const {
  doesGimbalActionAffectWaypoint,
  emptyMission,
  getMockCameraRayEnu,
} = require("../src/domain/mission-model.ts");
const {
  syncCaptureEntities,
} = require("../src/features/scene/sync-capture-layer.ts");

function color(value, alpha = 1) {
  return {
    value,
    alpha,
    withAlpha(nextAlpha) {
      return color(value, nextAlpha);
    },
  };
}

class FakePolygonHierarchy {
  constructor(positions) {
    this.positions = positions;
  }
}

class FakePolylineDashMaterialProperty {
  constructor(options) {
    this.options = options;
  }
}

class FakePolylineArrowMaterialProperty {
  constructor(colorValue) {
    this.color = colorValue;
  }
}

const Cesium = {
  ArcType: { NONE: "NONE" },
  Cartesian3: {
    fromDegrees(lng, lat, height) {
      return { lng, lat, height };
    },
  },
  Color: {
    fromCssColorString(value) {
      return color(value);
    },
  },
  PolygonHierarchy: FakePolygonHierarchy,
  PolylineDashMaterialProperty: FakePolylineDashMaterialProperty,
  PolylineArrowMaterialProperty: FakePolylineArrowMaterialProperty,
};

function createFakeViewer() {
  const list = [];
  return {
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

test("getMockCameraRayEnu aligns Pitch, Yaw, and Roll with ENU axes", () => {
  const north = { x: 0, y: 1 };

  const horizontal = getMockCameraRayEnu(north, 0);
  assert.ok(Math.abs(horizontal.x) < 1e-6);
  assert.ok(Math.abs(horizontal.y - 1) < 1e-6);
  assert.ok(Math.abs(horizontal.z) < 1e-6);

  const nadir = getMockCameraRayEnu(north, -90);
  assert.ok(Math.abs(nadir.z + 1) < 1e-6);

  const upward = getMockCameraRayEnu(north, 30);
  assert.ok(upward.z > 0.49 && upward.y > 0.85);

  const yawRight = getMockCameraRayEnu(north, 0, 0, 0, { yawDeg: 90 });
  assert.ok(Math.abs(yawRight.x - 1) < 1e-6);
  assert.ok(Math.abs(yawRight.y) < 1e-6);

  const rolledRightEdge = getMockCameraRayEnu(north, 0, 1, 0, { rollDeg: 30 });
  assert.ok(rolledRightEdge.z < -0.49);
});

test("syncCaptureEntities sweeps surface below cutoff, stays airborne above cutoff, and renders dashed center arrow", () => {
  const cases = [
    { pitchDeg: -90, z: 50, expectGround: true },
    { pitchDeg: -28, z: 30, expectGround: true },
    { pitchDeg: -11, z: 78, expectGround: true },
    { pitchDeg: -2, z: 50, expectGround: false },
    { pitchDeg: 0, z: 50, expectGround: false },
    { pitchDeg: 25, z: 50, expectGround: false },
  ];

  for (const { pitchDeg, z, expectGround } of cases) {
    const mission = {
      ...emptyMission("m-gimbal", "Gimbal beam"),
      waypoints: [
        {
          id: "wp-1",
          seq: 1,
          x: 0,
          y: 0,
          z,
          routeId: "route-1",
          actions: [
            {
              id: "act-g1",
              kind: "gimbal-angle",
              label: "Gimbal angle",
              gimbalRollDeg: 0,
              gimbalPitchDeg: pitchDeg,
              gimbalYawDeg: 0,
            },
          ],
        },
        {
          id: "wp-2",
          seq: 2,
          x: 0,
          y: 80,
          z,
          routeId: "route-1",
          actions: [{ id: "act-p2", kind: "photo", label: "Photo capture" }],
        },
      ],
    };

    const viewer = createFakeViewer();
    syncCaptureEntities({
      viewer,
      Cesium,
      mission,
      focusedPhotoWaypointId: null,
      selectedWaypointId: "wp-1",
      showPhotoMarkers: true,
      showCameraFootprint: false,
      footprintOpacity: 20,
    });

    const rays = viewer.entities.values.filter((e) =>
      e.id.startsWith("ms-photo-focus-ray-wp-1-"),
    );
    const faces = viewer.entities.values.filter((e) =>
      e.id.startsWith("ms-photo-focus-face-wp-1-"),
    );
    const axis = viewer.entities.values.find(
      (e) => e.id === "ms-photo-focus-axis-wp-1",
    );
    const arrow = viewer.entities.values.find(
      (e) => e.id === "ms-photo-focus-arrow-wp-1",
    );
    assert.equal(rays.length, 4);
    assert.equal(faces.length, 4);
    assert.equal(rays[0].polyline.material.value, "#25d885");
    assert.ok(axis, `dashed axis present at pitch ${pitchDeg}`);
    assert.ok(arrow, `directional arrow tip present at pitch ${pitchDeg}`);

    const footprint = viewer.entities.values.find(
      (e) => e.id === "ms-photo-hover-footprint-wp-1",
    );
    if (expectGround) {
      assert.ok(footprint && footprint.show === true, `pitch ${pitchDeg} sweeps onto surface`);
      for (const ray of rays) {
        assert.equal(ray.polyline.positions[1].height, 2);
      }
      assert.equal(arrow.polyline.positions[1].height, 2);
    } else {
      assert.equal(footprint, undefined, `pitch ${pitchDeg} stays airborne`);
      const cap = viewer.entities.values.find(
        (e) => e.id === "ms-photo-focus-cap-wp-1",
      );
      assert.ok(cap, `airborne cap present at pitch ${pitchDeg}`);
    }

    if (pitchDeg === 25) {
      const maxCornerZ = Math.max(
        ...rays.map((r) => r.polyline.positions[1].height),
      );
      assert.ok(maxCornerZ > z, "upward beam projects above waypoint altitude");
    }

    const unfocusedCyan = viewer.entities.values.find(
      (e) => e.id === "ms-photo-base-wp-2",
    );
    assert.ok(unfocusedCyan, "unfocused photo waypoint keeps compact cyan frustum");
    assert.equal(unfocusedCyan.polyline.material.value, "#68d7e2");
  }
});

test("doesGimbalActionAffectWaypoint preserves downstream photo selection until next gimbal action", () => {
  const mission = {
    ...emptyMission("m-inherit", "Gimbal inheritance"),
    waypoints: [
      {
        id: "wp-1",
        seq: 1,
        x: 0,
        y: 0,
        z: 30,
        routeId: "route-1",
        actions: [
          {
            id: "act-g1",
            kind: "gimbal-angle",
            label: "Gimbal angle",
            gimbalRollDeg: 0,
            gimbalPitchDeg: -28,
            gimbalYawDeg: 0,
          },
          { id: "act-p1", kind: "photo", label: "Photo capture" },
        ],
      },
      {
        id: "wp-5",
        seq: 2,
        x: 50,
        y: 0,
        z: 30,
        routeId: "route-1",
        actions: [{ id: "act-p5", kind: "photo", label: "Photo capture" }],
      },
      {
        id: "wp-6",
        seq: 3,
        x: 100,
        y: 0,
        z: 30,
        routeId: "route-1",
        actions: [
          {
            id: "act-g6",
            kind: "gimbal-angle",
            label: "Gimbal angle",
            gimbalRollDeg: 0,
            gimbalPitchDeg: -90,
            gimbalYawDeg: 0,
          },
          { id: "act-p6", kind: "photo", label: "Photo capture" },
        ],
      },
    ],
  };

  assert.equal(doesGimbalActionAffectWaypoint(mission, "act-g1", "wp-1"), true);
  assert.equal(doesGimbalActionAffectWaypoint(mission, "act-g1", "wp-5"), true);
  assert.equal(doesGimbalActionAffectWaypoint(mission, "act-g1", "wp-6"), false);
  assert.equal(doesGimbalActionAffectWaypoint(mission, "act-g6", "wp-5"), false);
  assert.equal(doesGimbalActionAffectWaypoint(mission, "act-g6", "wp-6"), true);
});
