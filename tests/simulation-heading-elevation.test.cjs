const test = require("node:test");
const assert = require("node:assert/strict");
const { emptyMission, missionOrigin } = require("../src/domain/mission-model.ts");
const { buildFleetSimPlan, buildSimPlan, samplePlan } = require("../src/features/simulation/simulation-model.ts");
const {
  activeLegForTime,
  missionGroundElevationForSample,
  missionRenderedHeightForSample,
} = require("../src/features/scene/mission-leg-elevation.ts");
const riceFieldMission = require("../src/features/library/database/seeds/missions/rice-field.json");
const leevilleMission = require("../src/features/library/database/seeds/missions/leeville-pike-flight.json");

const close = (actual, expected, epsilon = 1e-4) =>
  assert.ok(Math.abs(actual - expected) < epsilon, `${actual} != ${expected}`);

const angleDiff = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

function makeCesiumMock(globeHeightFn = () => 0) {
  return {
    Cesium: {
      Math: { toRadians: (deg) => (deg * Math.PI) / 180 },
      Cartographic: { fromDegrees: (lng, lat) => ({ lng, lat }) },
      Rectangle: { fromDegrees: (west, south, east, north) => ({ west, south, east, north }) },
    },
    viewer: {
      scene: {
        globe: {
          getHeight: globeHeightFn,
        },
      },
    },
  };
}

test("vertical takeoff, transfer/RTL seq:null legs, landing, and post-end preserve horizontal heading", () => {
  const mission = {
    ...emptyMission(),
    spawn: { x: 0, y: 0 },
    takeoffAltM: 10,
    targetSpeedMS: 2,
    returnHomeOnEnd: true,
    routes: [
      { id: "r1", label: "Route 1" },
      { id: "r2", label: "Route 2" },
    ],
    sequenceOrder: [
      { type: "route", id: "r1" },
      { type: "route", id: "r2" },
    ],
    areas: [],
    avoids: [],
    waypoints: [
      { id: "w1", seq: 1, routeId: "r1", x: 10, y: -10, z: 10, actions: [] },
      { id: "w2", seq: 2, routeId: "r1", x: 20, y: -10, z: 10, actions: [] },
      { id: "w3", seq: 3, routeId: "r2", x: 20, y: 10, z: 10, actions: [] },
      { id: "w4", seq: 4, routeId: "r2", x: 0, y: 10, z: 10, actions: [] },
    ],
  };

  const plan = buildSimPlan(mission);
  assert.ok(plan);

  // Takeoff climb (leg 0: vertical at 0,0) looks ahead to departure (0,0 -> 10,-10 => 135 deg SE)
  const expectedDepartureYaw = (Math.atan2(10, -10) * 180) / Math.PI;
  const takeoffSample = samplePlan(plan, 2);
  assert.equal(takeoffSample.targetSeq, null);
  assert.equal(takeoffSample.moving, true);
  assert.ok(angleDiff(takeoffSample.yawDeg, expectedDepartureYaw) < 1e-4);
  assert.deepEqual(Object.keys(takeoffSample).sort(), ["moving", "pos", "speedMS", "targetSeq", "yawDeg"]);

  // Departure transfer (leg 1: 0,0 -> 10,-10) stays aligned along path
  const departureLeg = plan.legs[1];
  const departureMid = samplePlan(plan, (departureLeg.t0 + departureLeg.t1) / 2);
  assert.equal(departureMid.targetSeq, null);
  assert.ok(angleDiff(departureMid.yawDeg, expectedDepartureYaw) < 1e-4);

  // Inter-block transfer (w2 20,-10 -> w3 20,10 => 0 deg N) has seq:null and aligns North
  const transferLeg = plan.legs.find((leg) => leg.ax === 20 && leg.ay === -10 && leg.bx === 20 && leg.by === 10);
  assert.ok(transferLeg);
  assert.equal(transferLeg.seq, null);
  const transferSample = samplePlan(plan, (transferLeg.t0 + transferLeg.t1) / 2);
  assert.equal(transferSample.targetSeq, null);
  assert.ok(angleDiff(transferSample.yawDeg, 0) < 1e-4);

  // RTL horizontal leg (w4 0,10 -> 0,0 => 180 deg S)
  const rtlLeg = plan.legs.find((leg) => leg.ax === 0 && leg.ay === 10 && leg.bx === 0 && leg.by === 0);
  assert.ok(rtlLeg);
  const rtlSample = samplePlan(plan, (rtlLeg.t0 + rtlLeg.t1) / 2);
  assert.equal(rtlSample.targetSeq, null);
  assert.ok(angleDiff(rtlSample.yawDeg, 180) < 1e-4);

  // Vertical landing descent (0,0,10 -> 0,0,0) keeps RTL 180 deg heading instead of snapping to 0
  const landLeg = plan.legs.at(-1);
  assert.equal(landLeg.ax, 0);
  assert.equal(landLeg.ay, 0);
  const landSample = samplePlan(plan, (landLeg.t0 + landLeg.t1) / 2);
  assert.equal(landSample.targetSeq, null);
  assert.ok(angleDiff(landSample.yawDeg, 180) < 1e-4);

  // Post-end (t >= plan.duration) preserves last horizontal heading (180 deg) instead of 0
  const endSample = samplePlan(plan, plan.duration + 1);
  assert.equal(endSample.moving, false);
  assert.equal(endSample.targetSeq, null);
  assert.ok(angleDiff(endSample.yawDeg, 180) < 1e-4);
});

test("Rice Field and Leeville Pike Flight departure legs report exact path heading", () => {
  for (const seed of [riceFieldMission, leevilleMission]) {
    const plan = buildSimPlan(seed);
    assert.ok(plan);
    const takeoff = plan.legs[0];
    const departure = plan.legs[1];
    const expectedYaw = (Math.atan2(departure.bx - departure.ax, departure.by - departure.ay) * 180) / Math.PI;
    const takeoffMid = samplePlan(plan, (takeoff.t0 + takeoff.t1) / 2);
    const departureMid = samplePlan(plan, (departure.t0 + departure.t1) / 2);
    assert.ok(angleDiff(takeoffMid.yawDeg, expectedYaw) < 1e-4);
    assert.ok(angleDiff(departureMid.yawDeg, expectedYaw) < 1e-4);
  }
});

test("3D World sample elevation smoothly interpolates elevated Home -> WP1 and RTL without cliff drop", () => {
  const plan = buildSimPlan(riceFieldMission);
  assert.ok(plan);
  const origin = missionOrigin(riceFieldMission);
  const { viewer, Cesium } = makeCesiumMock(() => 0);

  // Takeoff climb at (-52.99, 54): stays at homeElevationM = 26.49 m
  const takeoffLeg = plan.legs[0];
  const takeoffT = (takeoffLeg.t0 + takeoffLeg.t1) / 2;
  const takeoffSample = samplePlan(plan, takeoffT);
  close(
    missionGroundElevationForSample(viewer, Cesium, riceFieldMission, origin, plan, takeoffT, takeoffSample.pos),
    26.49,
  );

  // Just after departure starts (0.05 s into departure leg): no cliff drop to 0 m!
  const depLeg = plan.legs[1];
  const depStartT = depLeg.t0 + 0.05;
  const depStartSample = samplePlan(plan, depStartT);
  const depStartGround = missionGroundElevationForSample(
    viewer,
    Cesium,
    riceFieldMission,
    origin,
    plan,
    depStartT,
    depStartSample.pos,
  );
  assert.ok(depStartGround > 26.4, `expected smooth start near 26.49, got ${depStartGround}`);

  // Departure midpoint (u = 0.5): ground = 13.245 m, rendered height = 25.245 m
  const depMidT = (depLeg.t0 + depLeg.t1) / 2;
  const depMidSample = samplePlan(plan, depMidT);
  close(
    missionGroundElevationForSample(viewer, Cesium, riceFieldMission, origin, plan, depMidT, depMidSample.pos),
    13.245,
  );
  close(
    missionRenderedHeightForSample(viewer, Cesium, riceFieldMission, origin, plan, depMidT, depMidSample.pos),
    25.245,
  );

  // RTL leg midpoint: smoothly interpolates 0 -> 26.49 m back up to elevated Home
  const rtlLeg = plan.legs[plan.legs.length - 2];
  const rtlMidT = (rtlLeg.t0 + rtlLeg.t1) / 2;
  const rtlMidSample = samplePlan(plan, rtlMidT);
  close(
    missionGroundElevationForSample(viewer, Cesium, riceFieldMission, origin, plan, rtlMidT, rtlMidSample.pos),
    13.245,
  );

  // Landing descent leg at Home: stays at 26.49 m
  const landLeg = plan.legs.at(-1);
  const landMidT = (landLeg.t0 + landLeg.t1) / 2;
  const landSample = samplePlan(plan, landMidT);
  close(
    missionGroundElevationForSample(viewer, Cesium, riceFieldMission, origin, plan, landMidT, landSample.pos),
    26.49,
  );
});

test("2D DEM mode keeps continuous terrain sampling and fleet sub-plans interpolate independently", () => {
  const demMission = {
    ...emptyMission(),
    worldType: "2D",
    spawn: { x: 0, y: 0 },
    takeoffAltM: 10,
    targetSpeedMS: 2,
    returnHomeOnEnd: false,
    routes: [{ id: "r1", label: "Route 1" }],
    sequenceOrder: [{ type: "route", id: "r1" }],
    waypoints: [
      { id: "w1", seq: 1, routeId: "r1", x: 10, y: 0, z: 10, actions: [] },
      { id: "w2", seq: 2, routeId: "r1", x: 20, y: 0, z: 10, actions: [] },
    ],
    drones: [
      {
        id: "d1",
        name: "One",
        airframe: "Quad",
        colorToken: "blue",
        home: { x: 0, y: 0 },
        homeElevationM: 20,
      },
    ],
    terrainLayer: {
      bbox: [-1, -1, 1, 1],
      gridSize: 2,
      widthM: 1000,
      baseElevationM: 100,
      elevationsM: [0, 0, 0, 0],
    },
  };
  const demPlan = buildSimPlan(demMission);
  assert.ok(demPlan);
  const origin = missionOrigin(demMission);
  const { viewer, Cesium } = makeCesiumMock(() => 0);
  const depLeg = demPlan.legs[1];
  const midT = (depLeg.t0 + depLeg.t1) / 2;
  const midSample = samplePlan(demPlan, midT);
  // Because terrainLayer is present, continuous point elevation (100 m) is returned rather than interpolating from homeElevationM (20 m)
  close(missionGroundElevationForSample(viewer, Cesium, demMission, origin, demPlan, midT, midSample.pos), 100);

  // Fleet plan secondary drone interpolation
  const fleetMission = {
    ...emptyMission(),
    spawn: { x: 0, y: 0 },
    takeoffAltM: 10,
    targetSpeedMS: 2,
    returnHomeOnEnd: false,
    drones: [
      { id: "d1", name: "One", airframe: "Quad", colorToken: "blue", home: { x: 0, y: 0 }, homeElevationM: 10 },
      { id: "d2", name: "Two", airframe: "Quad", colorToken: "orange", home: { x: 50, y: 0 }, homeElevationM: 40 },
    ],
    routes: [
      { id: "r1", label: "R1", assignedDroneId: "d1" },
      { id: "r2", label: "R2", assignedDroneId: "d2" },
    ],
    sequenceOrder: [
      { type: "route", id: "r1" },
      { type: "route", id: "r2" },
    ],
    waypoints: [
      { id: "w1", seq: 1, routeId: "r1", x: 10, y: 0, z: 10, actions: [] },
      { id: "w2", seq: 2, routeId: "r2", x: 60, y: 0, z: 10, actions: [] },
    ],
  };
  const fleetPlan = buildFleetSimPlan(fleetMission);
  assert.ok(fleetPlan);
  const secondaryPlan = fleetPlan.dronePlans[1];
  const secDepLeg = secondaryPlan.legs[1];
  const secMidT = (secDepLeg.t0 + secDepLeg.t1) / 2;
  const active = activeLegForTime(secondaryPlan, secMidT);
  assert.ok(active);
  close(active.u, 0.5);
  close(
    missionGroundElevationForSample(
      viewer,
      Cesium,
      fleetMission,
      missionOrigin(fleetMission),
      secondaryPlan,
      secMidT,
      samplePlan(secondaryPlan, secMidT).pos,
    ),
    20,
  );
});
