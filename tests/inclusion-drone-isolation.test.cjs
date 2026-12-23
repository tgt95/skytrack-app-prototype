const test = require("node:test");
const assert = require("node:assert/strict");
const { emptyMission, normalizeMissionRoutes } = require("../src/domain/mission-model.ts");
const { validateZoneRules } = require("../src/domain/mission-zone-validation.ts");
const { getMissionDroneLandingPoint } = require("../src/domain/mission-landing.ts");

function box(id, minX, minY, maxX, maxY, extra = {}) {
  return {
    id,
    label: id,
    zoneKind: "inclusion",
    points: [
      { x: minX, y: minY },
      { x: maxX, y: minY },
      { x: maxX, y: maxY },
      { x: minX, y: maxY },
    ],
    ...extra,
  };
}

function drone(id, home, land) {
  return {
    id,
    name: id,
    airframe: `${id} airframe`,
    colorToken: id === "inside" ? "blue" : "orange",
    ...(home ? { home } : {}),
    ...(land ? { land } : {}),
  };
}

function waypoint(id, seq, routeId, x, y, z = 10) {
  return { id, seq, routeId, x, y, z, actions: [] };
}

function missionWithRoutes({ drones, routes, waypoints = [], areas = [], avoids = [], ...overrides }) {
  return normalizeMissionRoutes({
    ...emptyMission(),
    id: "inclusion-isolation-test",
    spawn: { x: -20, y: -20 },
    returnHomeOnEnd: false,
    drones,
    routes,
    waypoints,
    areas,
    avoids,
    ...overrides,
  });
}

function inclusionIssues(mission) {
  return validateZoneRules(mission).filter(
    (issue) => issue.id.startsWith("inclusion-") && issue.target?.kind === "avoid",
  );
}

test("mixed fleet constrains only drones whose own Home is inside an Inclusion box", () => {
  const mission = missionWithRoutes({
    drones: [drone("inside", { x: 2, y: 2 }), drone("outside", { x: 50, y: 50 })],
    routes: [
      { id: "inside-route", label: "Inside route", assignedDroneId: "inside" },
      { id: "outside-route", label: "Outside route", assignedDroneId: "outside" },
    ],
    waypoints: [
      waypoint("inside-1", 1, "inside-route", 4, 4),
      waypoint("inside-2", 2, "inside-route", 12, 8),
      waypoint("outside-1", 3, "outside-route", 4, 4),
      waypoint("outside-2", 4, "outside-route", 40, 40),
    ],
    avoids: [box("yard", 0, 0, 10, 10)],
  });

  assert.equal(inclusionIssues(mission).length, 1, "the bound drone exits the box; the outside drone may cross it");
  assert.match(inclusionIssues(mission)[0].message, /inside/i);
  assert.match(inclusionIssues(mission)[0].message, /yard/i);
});

test("mixed fleet accepts a bound route inside its box while an outside route crosses it", () => {
  const mission = missionWithRoutes({
    drones: [drone("inside", { x: 2, y: 2 }), drone("outside", { x: 50, y: 50 })],
    routes: [
      { id: "inside-route", label: "Inside route", assignedDroneId: "inside" },
      { id: "outside-route", label: "Outside route", assignedDroneId: "outside" },
    ],
    waypoints: [
      waypoint("inside-1", 1, "inside-route", 4, 4),
      waypoint("inside-2", 2, "inside-route", 8, 8),
      waypoint("outside-1", 3, "outside-route", 4, 4),
      waypoint("outside-2", 4, "outside-route", 40, 40),
    ],
    avoids: [box("yard", 0, 0, 10, 10)],
  });

  assert.deepEqual(inclusionIssues(mission), []);
});

test("all outside Homes remain unconstrained even when routes cross multiple Inclusion boxes", () => {
  const mission = missionWithRoutes({
    drones: [drone("outside", { x: 50, y: 50 })],
    routes: [{ id: "route", label: "Crossing route", assignedDroneId: "outside" }],
    waypoints: [waypoint("cross-1", 1, "route", 5, 5), waypoint("cross-2", 2, "route", 30, 30)],
    avoids: [box("yard-a", 0, 0, 10, 10), box("yard-b", 20, 20, 25, 25)],
  });

  assert.deepEqual(inclusionIssues(mission), []);
});

test("Home membership uses each drone Home, falling back to mission spawn only when Home is absent", () => {
  const mission = missionWithRoutes({
    spawn: { x: 50, y: 50 },
    drones: [drone("inside", { x: 5, y: 5 }), drone("fallback", undefined)],
    routes: [
      { id: "inside-route", label: "Inside route", assignedDroneId: "inside" },
      { id: "fallback-route", label: "Fallback route", assignedDroneId: "fallback" },
    ],
    waypoints: [
      waypoint("inside-point", 1, "inside-route", 6, 6),
      waypoint("fallback-point", 2, "fallback-route", 7, 7),
    ],
    avoids: [box("yard", 0, 0, 10, 10)],
  });

  assert.deepEqual(inclusionIssues(mission), [], "inside Home overrides an outside spawn; missing Home uses spawn");
});

test("an outside drone can enter and leave a box without gaining membership", () => {
  const mission = missionWithRoutes({
    drones: [drone("outside", { x: -10, y: 5 })],
    routes: [{ id: "route", label: "Through the box", assignedDroneId: "outside" }],
    waypoints: [waypoint("entry", 1, "route", 5, 5), waypoint("exit", 2, "route", 20, 5)],
    avoids: [box("yard", 0, 0, 10, 10)],
  });

  assert.deepEqual(inclusionIssues(mission), []);
});

test("an assigned Area is checked against the Inclusion box of its assigned drone", () => {
  const mission = missionWithRoutes({
    drones: [drone("inside", { x: 2, y: 2 }), drone("outside", { x: 50, y: 50 })],
    routes: [],
    areas: [
      {
        id: "inside-area",
        label: "Inside drone area",
        assignedDroneId: "inside",
        points: [
          { x: 2, y: 2 },
          { x: 12, y: 2 },
          { x: 12, y: 8 },
          { x: 2, y: 8 },
        ],
      },
      {
        id: "outside-area",
        label: "Outside drone area",
        assignedDroneId: "outside",
        points: [
          { x: 2, y: 2 },
          { x: 8, y: 2 },
          { x: 8, y: 8 },
          { x: 2, y: 8 },
        ],
      },
    ],
    avoids: [box("yard", 0, 0, 10, 10)],
  });

  assert.equal(
    inclusionIssues(mission).length,
    1,
    "inside-area exits; outside-area is allowed despite overlapping the box",
  );
  assert.match(inclusionIssues(mission)[0].message, /inside/i);
});

test("an area-only bound drone's explicit return Land stays inside its Inclusion box", () => {
  const mission = missionWithRoutes({
    returnHomeOnEnd: true,
    drones: [drone("inside", { x: 2, y: 2 }, { x: 12, y: 2 })],
    routes: [],
    areas: [
      {
        id: "inside-area",
        label: "Valid scan area",
        assignedDroneId: "inside",
        points: [
          { x: 2, y: 2 },
          { x: 8, y: 2 },
          { x: 8, y: 8 },
          { x: 2, y: 8 },
        ],
      },
    ],
    avoids: [box("yard", 0, 0, 10, 10)],
  });

  assert.equal(inclusionIssues(mission).length, 1, "the explicit return landing leaves the bound box");
  assert.match(inclusionIssues(mission)[0].message, /inside/i);
});

test("each box containing Home independently constrains the route, including concave segment escapes", () => {
  const concave = {
    id: "concave-yard",
    label: "Concave yard",
    zoneKind: "inclusion",
    points: [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 7, y: 10 },
      { x: 7, y: 3 },
      { x: 3, y: 3 },
      { x: 3, y: 10 },
      { x: 0, y: 10 },
    ],
  };
  const mission = missionWithRoutes({
    drones: [drone("inside", { x: 1, y: 5 })],
    routes: [{ id: "route", label: "Concave crossing", assignedDroneId: "inside" }],
    waypoints: [waypoint("left-arm", 1, "route", 2, 8), waypoint("right-arm", 2, "route", 8, 8)],
    avoids: [concave, box("overlap", 1, 1, 9, 9)],
  });

  assert.equal(
    inclusionIssues(mission).length,
    1,
    "endpoints lie in both boxes but the segment crosses the concave notch",
  );
});

test("flight points at the inclusion altitude ceiling are accepted and points above it are rejected", () => {
  const base = {
    drones: [drone("inside", { x: 2, y: 2 })],
    routes: [{ id: "route", label: "Altitude route", assignedDroneId: "inside" }],
    avoids: [box("short-yard", 0, 0, 10, 10, { heightM: 20 })],
  };
  const atCeiling = missionWithRoutes({
    ...base,
    waypoints: [waypoint("ceiling", 1, "route", 5, 5, 20)],
  });
  const aboveCeiling = missionWithRoutes({
    ...base,
    waypoints: [waypoint("above", 1, "route", 5, 5, 20.1)],
  });

  assert.deepEqual(inclusionIssues(atCeiling), []);
  assert.equal(inclusionIssues(aboveCeiling).length, 1);
});

test("takeoff climb is checked for a bound Home but ignored for an outside Home", () => {
  const mission = missionWithRoutes({
    drones: [drone("inside", { x: 2, y: 2 }), drone("outside", { x: 50, y: 50 })],
    routes: [
      { id: "inside-route", label: "Bound route", assignedDroneId: "inside" },
      { id: "outside-route", label: "Outside route", assignedDroneId: "outside" },
    ],
    waypoints: [
      waypoint("inside-point", 1, "inside-route", 4, 4, 10),
      waypoint("outside-point", 2, "outside-route", 5, 5, 10),
    ],
    takeoffAltM: 30,
    avoids: [box("short-yard", 0, 0, 10, 10, { heightM: 20 })],
  });

  assert.equal(
    inclusionIssues(mission).length,
    1,
    "bound drone's takeoff climb exceeds 20 m; outside drone is unaffected",
  );
  assert.match(inclusionIssues(mission)[0].message, /inside/i);
});

test("generated Avoid detours retain route ownership and remain inside a bound Inclusion box", () => {
  const mission = missionWithRoutes({
    drones: [drone("inside", { x: 2, y: 2 })],
    routes: [{ id: "route", label: "Detoured route", assignedDroneId: "inside" }],
    waypoints: [
      waypoint("route-start", 1, "route", 4, 4),
      { ...waypoint("avoid-detour", 2, "route", 12, 5), generatedByAvoid: "obstacle" },
      waypoint("route-end", 3, "route", 6, 6),
    ],
    avoids: [box("yard", 0, 0, 10, 10)],
  });

  assert.equal(
    inclusionIssues(mission).length,
    1,
    "generated detour outside the box is part of the drone's flight path",
  );
});

test("return landing is resolved per drone and an explicit Land outside its bound box fails validation", () => {
  const mission = missionWithRoutes({
    returnHomeOnEnd: true,
    drones: [drone("inside", { x: 2, y: 2 }, { x: 12, y: 2 }), drone("outside", { x: 50, y: 50 }, { x: 60, y: 60 })],
    routes: [
      { id: "inside-route", label: "Inside route", assignedDroneId: "inside" },
      { id: "outside-route", label: "Outside route", assignedDroneId: "outside" },
    ],
    waypoints: [
      waypoint("inside-point", 1, "inside-route", 4, 4),
      waypoint("outside-point", 2, "outside-route", 55, 55),
    ],
    avoids: [box("yard", 0, 0, 10, 10)],
  });

  assert.deepEqual(getMissionDroneLandingPoint(mission, "outside"), { x: 60, y: 60 });
  assert.equal(inclusionIssues(mission).length, 1, "only the inside drone's own return landing leaves its bound box");
  assert.match(inclusionIssues(mission)[0].message, /inside/i);
});

test("No landing replacement stays within a bound drone's Inclusion box", () => {
  const mission = {
    ...emptyMission(),
    spawn: { x: 5, y: 5 },
    drones: [drone("inside", { x: 5, y: 5 }, { x: 5, y: 5 })],
    avoids: [
      box("yard", 0, 0, 10, 10),
      {
        id: "no-land",
        label: "No landing square",
        zoneKind: "noLanding",
        points: [
          { x: 4, y: 4 },
          { x: 6, y: 4 },
          { x: 6, y: 6 },
          { x: 4, y: 6 },
        ],
      },
    ],
  };
  const landing = getMissionDroneLandingPoint(mission, "inside");

  assert.ok(landing, "a replacement is available within the box");
  assert.ok(landing.x >= 0 && landing.x <= 10 && landing.y >= 0 && landing.y <= 10);
  assert.ok(!(landing.x >= 4 && landing.x <= 6 && landing.y >= 4 && landing.y <= 6));
});

test("an outside drone's No landing replacement is not pulled into unrelated Inclusion boxes", () => {
  const mission = {
    ...emptyMission(),
    drones: [drone("inside", { x: 5, y: 5 }), drone("outside", { x: 50, y: 50 }, { x: 50, y: 50 })],
    avoids: [
      box("yard", 0, 0, 10, 10),
      {
        id: "remote-no-land",
        label: "Remote no landing square",
        zoneKind: "noLanding",
        points: [
          { x: 49, y: 49 },
          { x: 51, y: 49 },
          { x: 51, y: 51 },
          { x: 49, y: 51 },
        ],
      },
    ],
  };
  const landing = getMissionDroneLandingPoint(mission, "outside");

  assert.ok(landing, "outside drone can use a safe replacement outside the Inclusion box");
  assert.ok(landing.x > 10 || landing.y > 10, `expected outside replacement, got ${JSON.stringify(landing)}`);
  assert.ok(!(landing.x >= 49 && landing.x <= 51 && landing.y >= 49 && landing.y <= 51));
});

test("missions without Inclusion boxes retain unrestricted route behavior", () => {
  const mission = missionWithRoutes({
    drones: [drone("inside", { x: 2, y: 2 })],
    routes: [{ id: "route", label: "Unrestricted route", assignedDroneId: "inside" }],
    waypoints: [waypoint("far-away", 1, "route", 100, 100)],
  });

  assert.deepEqual(inclusionIssues(mission), []);
});
