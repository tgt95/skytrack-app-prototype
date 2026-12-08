const test = require("node:test");
const assert = require("node:assert/strict");
const {
  doesGimbalActionAffectWaypoint,
  emptyMission,
  getAreaScanSpacingM,
  getMockCameraRayEnu,
  getMockReconGsdCmPerPx,
  projectMockReconFootprintToGround,
} = require("../src/domain/mission-model.ts");
const {
  syncCaptureEntities,
} = require("../src/features/scene/sync-capture-layer.ts");
const {
  DEFAULT_BEAM_CAMERA_PROFILE,
  computeCameraBeamTanHalfFov,
  resolveDroneCameraProfile,
} = require("../src/features/library/database/drone-camera-catalog.ts");
const {
  seedDroneCatalogProfiles,
} = require("../src/features/library/database/drone-catalog-seed.ts");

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
  Cartographic: {
    fromDegrees(lng, lat) {
      return { longitude: lng, latitude: lat, height: 0 };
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
    scene: {
      globe: {
        getHeight() {
          return 0;
        },
      },
    },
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
    const arrowTip = arrow.polyline.positions[1];
    const rayEndHeights = rays.map((ray) => ray.polyline.positions[1].height);
    const maxRayZ = Math.max(...rayEndHeights);
    const minRayZ = Math.min(...rayEndHeights);
    assert.ok(
      arrowTip.height >= minRayZ - 1e-6 && arrowTip.height <= maxRayZ + 1e-6,
      `arrow tip Z (${arrowTip.height}) stays inside beam vertical bounds [${minRayZ}, ${maxRayZ}] at pitch ${pitchDeg}`,
    );

    if (expectGround) {
      assert.ok(footprint && footprint.show === true, `pitch ${pitchDeg} sweeps onto surface`);
      for (const pos of footprint.polygon.hierarchy.positions) {
        assert.equal(pos.height, 2);
      }
      if (pitchDeg <= -28) {
        assert.equal(arrowTip.height, 2);
      } else {
        assert.ok(
          arrowTip.height > 2 && arrowTip.height < maxRayZ,
          `shallow downward pitch ${pitchDeg} keeps center axis inside beam height`,
        );
      }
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

function pointOnOrInsideQuad(point, quad) {
  let pos = 0;
  let neg = 0;
  for (let i = 0; i < quad.length; i += 1) {
    const a = quad[i];
    const b = quad[(i + 1) % quad.length];
    const cross =
      (b.lng - a.lng) * (point.lat - a.lat) -
      (b.lat - a.lat) * (point.lng - a.lng);
    if (cross > 1e-9) pos += 1;
    else if (cross < -1e-9) neg += 1;
  }
  return pos === 0 || neg === 0;
}

test("syncCaptureEntities keeps center arrow inside clipped beam across shallow, rolled, and nadir angles", () => {
  for (const [pitchDeg, rollDeg, yawDeg] of [
    [-4, 0, 0],
    [-11, 0, 0],
    [-15, 0, 0],
    [-15, 25, 0],
    [-28, 25, 35],
    [-90, 0, 0],
  ]) {
    const mission = {
      ...emptyMission("m-quad", "Quad containment"),
      waypoints: [
        {
          id: "wp-1",
          seq: 1,
          x: 0,
          y: 0,
          z: 50,
          routeId: "route-1",
          actions: [
            {
              id: "act-g1",
              kind: "gimbal-angle",
              label: "Gimbal angle",
              gimbalRollDeg: rollDeg,
              gimbalPitchDeg: pitchDeg,
              gimbalYawDeg: yawDeg,
            },
          ],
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
    const footprint = viewer.entities.values.find(
      (e) => e.id === "ms-photo-hover-footprint-wp-1",
    );
    const cap = viewer.entities.values.find(
      (e) => e.id === "ms-photo-focus-cap-wp-1",
    );
    const arrow = viewer.entities.values.find(
      (e) => e.id === "ms-photo-focus-arrow-wp-1",
    );
    const rays = viewer.entities.values.filter((e) =>
      e.id.startsWith("ms-photo-focus-ray-wp-1-"),
    );
    assert.ok(arrow && rays.length === 4);
    const tip = arrow.polyline.positions[1];
    const heights = rays.map((ray) => ray.polyline.positions[1].height);
    assert.ok(
      tip.height >= Math.min(...heights) - 1e-6 &&
        tip.height <= Math.max(...heights) + 1e-6,
      `center arrow height stays within beam bounds at pitch=${pitchDeg}, roll=${rollDeg}, yaw=${yawDeg}`,
    );
    if (footprint && tip.height <= 2 + 1e-6) {
      const quad = footprint.polygon.hierarchy.positions;
      assert.ok(
        pointOnOrInsideQuad(tip, quad),
        `ground center arrow stays inside/on footprint at pitch=${pitchDeg}, roll=${rollDeg}, yaw=${yawDeg}`,
      );
    } else {
      assert.ok(cap, `far cap closes non-ground beam at pitch=${pitchDeg}, roll=${rollDeg}, yaw=${yawDeg}`);
      const capPts = cap.polygon.hierarchy.positions;
      const minCapZ = Math.min(...capPts.map((pt) => pt.height));
      const maxCapZ = Math.max(...capPts.map((pt) => pt.height));
      assert.ok(
        tip.height > minCapZ - 1e-6 && tip.height < maxCapZ + 1e-6,
        `far-cap center arrow stays strictly between top/bottom edges at pitch=${pitchDeg}, roll=${rollDeg}, yaw=${yawDeg}`,
      );
    }
  }
});

test("hover expanded frustum rays stay collinear with compact resting beam rays", () => {
  for (const pitchDeg of [-90, -28, -11]) {
    const mission = {
      ...emptyMission("m-uniform", "Uniform beam"),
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
              gimbalPitchDeg: pitchDeg,
              gimbalYawDeg: 0,
            },
            { id: "act-p1", kind: "photo", label: "Photo capture" },
          ],
        },
      ],
    };
    const viewer = createFakeViewer();
    const geomMap = syncCaptureEntities({
      viewer,
      Cesium,
      mission,
      focusedPhotoWaypointId: null,
      selectedWaypointId: null,
      showPhotoMarkers: true,
      showCameraFootprint: false,
      footprintOpacity: 20,
    });
    const geom = geomMap.get("wp-1");
    assert.ok(geom);
    assert.equal(geom.compactRays.length, 8);
    assert.equal(geom.expandedRays.length, 8);
    assert.equal(geom.compactBase.length, 5, "compact base closes 4-edge loop");
    assert.ok(geom.expandedBase.length >= 4, "expanded base forms closed loop");

    for (let i = 0; i < 8; i += 2) {
      const origin = geom.compactRays[i];
      const cEnd = geom.compactRays[i + 1];
      const eEnd = geom.expandedRays[i + 1];
      const cx = cEnd.lng - origin.lng;
      const cy = cEnd.lat - origin.lat;
      const cz = cEnd.height - origin.height;
      const ex = eEnd.lng - origin.lng;
      const ey = eEnd.lat - origin.lat;
      const ez = eEnd.height - origin.height;
      const crossX = cy * ez - cz * ey;
      const crossY = cz * ex - cx * ez;
      const crossZ = cx * ey - cy * ex;
      const normCross = Math.hypot(crossX, crossY, crossZ);
      const normProd = Math.hypot(cx, cy, cz) * Math.hypot(ex, ey, ez);
      assert.ok(
        normCross / normProd < 1e-6 && cx * ex + cy * ey + cz * ez > 0,
        `compact and expanded ray ${i / 2} must be collinear at pitch=${pitchDeg}`,
      );
    }
  }
});

test("drone seed catalog covers all 7 drones and drives distinct beam FOV per camera", () => {
  const catalog = seedDroneCatalogProfiles();
  assert.equal(catalog.length, 7);

  const byId = new Map(catalog.map((d) => [d.id, d]));
  assert.equal(byId.get("tiny-whoop").cameraProfiles.length, 0);
  assert.equal(byId.get("matrice-4e").cameraProfiles.length, 3);
  assert.equal(byId.get("mavic-3-enterprise").cameraProfiles.length, 2);

  const x500 = resolveDroneCameraProfile("x500-livox", "Drone x500 Livox Mid 360");
  const air2s = resolveDroneCameraProfile("dji-air-2s", "DJI Air 2S");
  const miniPro = resolveDroneCameraProfile("mini-pro-v6", "Mini-Pro");
  const matrice4e = resolveDroneCameraProfile("matrice-4e", "DJI Matrice 4 Series");
  const fallback = resolveDroneCameraProfile("unknown-drone", "Unknown Vehicle");

  assert.equal(fallback.id, DEFAULT_BEAM_CAMERA_PROFILE.id);
  const x500Fov = computeCameraBeamTanHalfFov(x500);
  const air2sFov = computeCameraBeamTanHalfFov(air2s);
  const miniProFov = computeCameraBeamTanHalfFov(miniPro);
  const m4eFov = computeCameraBeamTanHalfFov(matrice4e);

  assert.ok(Math.abs(x500Fov.tanHalfHfov - 0.36) < 0.005);
  assert.ok(air2sFov.tanHalfHfov > m4eFov.tanHalfHfov);
  assert.ok(miniProFov.tanHalfHfov > air2sFov.tanHalfHfov);
  assert.ok(m4eFov.tanHalfHfov > x500Fov.tanHalfHfov);

  const baseMission = {
    ...emptyMission("m-focal", "Focal beam scaling"),
    waypoints: [
      {
        id: "wp-1",
        seq: 1,
        x: 0,
        y: 0,
        z: 50,
        routeId: "route-1",
        actions: [
          {
            id: "act-g1",
            kind: "gimbal-angle",
            label: "Gimbal angle",
            gimbalRollDeg: 0,
            gimbalPitchDeg: -90,
            gimbalYawDeg: 0,
          },
        ],
      },
    ],
  };

  const renderSpanLng = (droneId, vehicle) => {
    const viewer = createFakeViewer();
    syncCaptureEntities({
      viewer,
      Cesium,
      mission: { ...baseMission, droneId, vehicle },
      focusedPhotoWaypointId: null,
      selectedWaypointId: "wp-1",
      showPhotoMarkers: true,
      showCameraFootprint: false,
      footprintOpacity: 20,
    });
    const fp = viewer.entities.values.find(
      (e) => e.id === "ms-photo-hover-footprint-wp-1",
    );
    const lngs = fp.polygon.hierarchy.positions.map((p) => p.lng);
    return Math.max(...lngs) - Math.min(...lngs);
  };

  const spanX500 = renderSpanLng("x500-livox", "Drone x500 Livox Mid 360");
  const spanM4E = renderSpanLng("matrice-4e", "DJI Matrice 4 Series");
  const spanAir2S = renderSpanLng("dji-air-2s", "DJI Air 2S");
  assert.ok(spanX500 < spanM4E && spanM4E < spanAir2S);
});

test("GSD, Area scan spacing, and 2D ground footprint use active drone camera profile specs", () => {
  const x500Cam = resolveDroneCameraProfile("x500-livox", "Drone x500 Livox Mid 360");
  const m4eCam = resolveDroneCameraProfile("matrice-4e", "DJI Matrice 4 Series");
  const air2sCam = resolveDroneCameraProfile("dji-air-2s", "DJI Air 2S");

  assert.equal(x500Cam.sensorWidthMm, 17.3);
  assert.equal(x500Cam.focalLengthMm, 24.03);
  assert.equal(x500Cam.resolutionWidthPx, 1920);
  // 30m * 100 * 17.3 / (24.03 * 1920) ≈ 1.125 cm/px
  assert.ok(Math.abs(getMockReconGsdCmPerPx(30, x500Cam) - 1.125) < 0.01);
  // 30m * 100 * 17.3 / (12.29 * 5280) ≈ 0.800 cm/px
  assert.ok(Math.abs(getMockReconGsdCmPerPx(30, m4eCam) - 0.8) < 0.01);
  // 30m * 100 * 13.2 / (8.38 * 5472) ≈ 0.864 cm/px
  assert.ok(Math.abs(getMockReconGsdCmPerPx(30, air2sCam) - 0.864) < 0.01);

  const area = {
    lineSpacingM: 6,
    reconnaissance: { enabled: true, altitudeM: 30, sideOverlapPct: 50, frontOverlapPct: 50 },
  };
  const spacingX500 = getAreaScanSpacingM(area, x500Cam);
  const spacingM4E = getAreaScanSpacingM(area, m4eCam);
  assert.ok(spacingX500 < spacingM4E);

  // Non-square sensor profile projects a rectangular footprint matching 3D beam FOV aspect.
  const fp = projectMockReconFootprintToGround(
    { x: 0, y: 0, z: 30 },
    { x: 0, y: 1 },
    -90,
    0,
    {},
    x500Cam,
  );
  const widthM = Math.abs(fp[1].x - fp[0].x);
  const heightM = Math.abs(fp[0].y - fp[3].y);
  assert.ok(Math.abs(widthM / heightM - x500Cam.sensorWidthMm / x500Cam.sensorHeightMm) < 1e-3);
});
