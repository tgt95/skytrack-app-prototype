const test = require("node:test");
const assert = require("node:assert/strict");
const {
  assignMissionBlock,
  emptyMission,
  missionFromCode,
  missionToCode,
  normalizeMissionRoutes,
  promoteMissionDrone,
  removeMissionDrone,
  simGate,
  validateMission,
} = require("../src/domain/mission-model.ts");

function waypoint(id, seq, routeId, x, actions = []) {
  return { id, seq, routeId, x, y: 0, z: 10, actions };
}

function missionFixture() {
  return normalizeMissionRoutes({
    ...emptyMission(),
    id: "ontology-r3-b",
    name: "Inspection",
    drones: [
      { id: "drone-a", profileId: "profile-a", name: "Alpha", airframe: "Quad A", colorToken: "blue" },
      { id: "drone-b", profileId: "profile-b", name: "Bravo", airframe: "Quad B", colorToken: "orange" },
    ],
    routes: [
      { id: "route-a", label: "Alpha route", assignedDroneId: "drone-a" },
      { id: "route-b", label: "Bravo route", assignedDroneId: "drone-b" },
    ],
    sequenceOrder: [
      { type: "route", id: "route-a" },
      { type: "route", id: "route-b" },
    ],
    waypoints: [
      waypoint("a-1", 1, "route-a", 10, [{ id: "photo-1", kind: "photo", label: "Photo" }]),
      waypoint("a-2", 2, "route-a", 20),
      waypoint("b-1", 3, "route-b", 30),
      waypoint("b-2", 4, "route-b", 40),
    ],
  });
}

test("removing a drone clears only its block assignments and rejects last or unknown members", () => {
  const mission = missionFixture();
  const removed = removeMissionDrone(mission, "drone-a");
  assert.deepEqual(
    removed.drones.map((drone) => drone.id),
    ["drone-b"],
  );
  assert.deepEqual(
    removed.routes.map((route) => route.assignedDroneId),
    [null, "drone-b"],
  );
  assert.deepEqual(removed.waypoints, mission.waypoints);
  assert.equal(removeMissionDrone(removed, "drone-b"), removed);
  assert.equal(removeMissionDrone(mission, "missing"), mission);
});

test("promoting a fleet member changes primary mirrors without rewriting block assignments", () => {
  const mission = missionFixture();
  const promoted = promoteMissionDrone(mission, "drone-b");
  assert.deepEqual(
    promoted.drones.map((drone) => drone.id),
    ["drone-b", "drone-a"],
  );
  assert.equal(promoted.vehicle, "Bravo");
  assert.equal(promoted.droneId, "profile-b");
  assert.deepEqual(
    promoted.routes.map((route) => route.assignedDroneId),
    ["drone-a", "drone-b"],
  );
  assert.deepEqual(promoted.waypoints, mission.waypoints);
});

test("invalid fleet assignments become Unassigned and missing blocks remain unchanged", () => {
  const mission = missionFixture();
  const unassigned = assignMissionBlock(mission, "route", "route-a", "missing-drone");
  assert.equal(unassigned.routes[0].assignedDroneId, null);
  assert.equal(unassigned.routes[1].assignedDroneId, "drone-b");
  assert.equal(assignMissionBlock(mission, "route", "missing-route", "drone-b"), mission);
  const invalidArea = assignMissionBlock(mission, "area", "missing-area", "drone-b");
  assert.equal(invalidArea, mission);
});

test("validation distinguishes blocking errors from action warnings", () => {
  const empty = emptyMission();
  assert.equal(validateMission(empty)[0].id, "empty");
  assert.equal(simGate(empty).ok, false);

  const twoPoints = {
    ...missionFixture(),
    drones: [missionFixture().drones[0]],
    routes: [{ id: "route-a", label: "Route", assignedDroneId: "drone-a" }],
    sequenceOrder: [{ type: "route", id: "route-a" }],
    waypoints: [waypoint("one", 1, "route-a", 1), waypoint("two", 2, "route-a", 2)],
  };
  const warning = validateMission(twoPoints).find((issue) => issue.id === "no-action");
  assert.equal(warning?.level, "warning");
  assert.equal(simGate(twoPoints).ok, true);

  const malformedArea = {
    ...twoPoints,
    areas: [
      {
        id: "area-bad",
        label: "Bad area",
        points: [
          { x: 0, y: 0 },
          { x: 1, y: 1 },
        ],
      },
    ],
  };
  const areaIssue = validateMission(malformedArea).find((issue) => issue.id === "area-area-bad");
  assert.equal(areaIssue?.level, "error");
  assert.deepEqual(areaIssue?.target, { kind: "area", id: "area-bad" });
  assert.equal(simGate(malformedArea).ok, false);
});

test("Mission JSON export retains mission geometry and action fields and import rejects invalid JSON", () => {
  const mission = missionFixture();
  const exported = missionToCode(mission);
  assert.equal(exported.endsWith("\n"), false);
  const code = JSON.parse(exported);
  assert.equal(code.name, "Inspection");
  assert.deepEqual(code.sequenceOrder, mission.sequenceOrder);
  assert.equal(code.waypoints[0].actions[0], "photo");
  assert.equal(code.routes[0].assignedDroneId, "drone-a");

  const roundTrip = missionFromCode(exported, emptyMission());
  assert.equal(roundTrip.error, null);
  assert.equal(roundTrip.mission.waypoints.length, 4);
  assert.equal(roundTrip.mission.waypoints[0].actions[0].kind, "photo");
  assert.equal(missionFromCode("{", mission).mission, null);
  assert.match(missionFromCode("{", mission).error, /valid JSON/);
});

const { missionOrigin } = require("../src/domain/mission-model.ts");
const { enuToLngLat } = require("../src/features/scene/mission-scene-helpers.ts");
const { createClickFlow } = require("../src/features/scene/scene-click-flow.ts");

function placeAtEnu(worldType, tool, requestedPoint) {
  const origin = missionOrigin(emptyMission());
  const geodetic = enuToLngLat(requestedPoint.x, requestedPoint.y, origin);
  const cartesian = {
    longitude: (geodetic.lng * Math.PI) / 180,
    latitude: (geodetic.lat * Math.PI) / 180,
    height: 12.345,
  };
  const picked = [];
  const mission = { ...emptyMission(), worldType };
  const ref = (current) => ({ current });
  const flow = createClickFlow({
    viewer: {
      isDestroyed: () => false,
      canvas: { getBoundingClientRect: () => ({ left: 0, top: 0 }) },
      scene: { drillPick: () => [] },
    },
    Cesium: { Cartographic: { fromCartesian: (point) => point } },
    dragState: { dragged: false },
    state: {
      missionRef: ref(mission),
      toolRef: ref(tool),
      selectionRef: ref(null),
      simActiveRef: ref(false),
      pickRef: ref({ onScenePoint: (point) => picked.push(point) }),
      drawAltRef: ref(12),
      pendingPointsRef: ref([]),
      pendingShapeRef: ref("polygon"),
      pendingDownRef: ref(null),
      pendingClickArmRef: ref(null),
      wpDownRef: ref(null),
      selectMetaRef: ref(null),
      toolRevRef: ref(0),
      selRevRef: ref(0),
      hoveredWaypointRef: ref(null),
    },
    canvasPosition: (position) => position,
    surface: {
      pickHomeSurface: () => cartesian,
      pickAtDrawingAltitude: () => cartesian,
      pickVisibleSurface: () => cartesian,
    },
  });
  flow({ position: { x: 10, y: 10 } });
  return picked;
}

test("2D Home placement accepts distant finite picks while 3D keeps the per-axis limit", () => {
  const farHome = { x: 3000, y: -2500 };
  const twoD = placeAtEnu("2D", "home", farHome);
  const threeD = placeAtEnu("3D", "home", farHome);
  assert.equal(twoD.length, 1);
  assert.ok(Math.abs(twoD[0].x - farHome.x) < 0.1);
  assert.ok(Math.abs(twoD[0].y - farHome.y) < 0.1);
  assert.equal(twoD[0].z, 12.35);
  assert.deepEqual(threeD, []);
});

test("2D Route placement accepts distant finite picks while 3D keeps the per-axis limit", () => {
  const farPoint = { x: 3100, y: 2700 };
  const twoD = placeAtEnu("2D", "route", farPoint);
  const threeD = placeAtEnu("3D", "route", farPoint);
  assert.equal(twoD.length, 1);
  assert.ok(Math.abs(twoD[0].x - farPoint.x) < 0.1);
  assert.ok(Math.abs(twoD[0].y - farPoint.y) < 0.1);
  assert.equal(threeD.length, 0);
});
