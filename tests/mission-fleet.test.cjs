const test = require("node:test");
const assert = require("node:assert/strict");
const {
  addMissionDroneProfile,
  assignMissionBlock,
  emptyMission,
  missionFromCode,
  missionToCode,
  normalizeMissionRoutes,
  promoteMissionDrone,
  removeMissionDrone,
  selectMissionPrimaryDrone,
  validateMission,
} = require("../src/domain/mission-model.ts");
const { computeDerivedTransfers, validateTransfers } = require("../src/domain/transfer-planner.ts");
const { validateZoneRules } = require("../src/domain/mission-zone-validation.ts");
const { withAvoidDetours } = require("../src/domain/avoid-detour.ts");

function waypoint(id, seq, routeId, x) {
  return { id, seq, routeId, x, y: 0, z: 10, actions: [] };
}

function multiMission() {
  return normalizeMissionRoutes({
    ...emptyMission(),
    id: "fleet-fixture",
    drones: [
      { id: "mission-a", profileId: "workspace-a", name: "Alpha", airframe: "Quad A", colorToken: "blue" },
      { id: "mission-b", profileId: "workspace-b", name: "Bravo", airframe: "Quad B", colorToken: "orange" },
    ],
    routes: [
      { id: "route-a1", label: "A1", assignedDroneId: "mission-a" },
      { id: "route-b", label: "B", assignedDroneId: "mission-b" },
      { id: "route-a2", label: "A2", assignedDroneId: "mission-a" },
    ],
    sequenceOrder: [
      { type: "route", id: "route-a1" },
      { type: "route", id: "route-b" },
      { type: "route", id: "route-a2" },
    ],
    waypoints: [
      waypoint("a1-1", 1, "route-a1", 0),
      waypoint("a1-2", 2, "route-a1", 10),
      waypoint("b-1", 3, "route-b", 100),
      waypoint("b-2", 4, "route-b", 110),
      waypoint("a2-1", 5, "route-a2", 20),
      waypoint("a2-2", 6, "route-a2", 30),
    ],
  });
}

test("legacy missions normalize to a stable one-drone fleet without changing geometry", () => {
  const legacy = {
    ...emptyMission(),
    id: "legacy mission 1",
    waypoints: [waypoint("w1", 1, "route-1", 1), waypoint("w2", 2, "route-1", 2)],
  };
  const first = normalizeMissionRoutes(legacy);
  const second = normalizeMissionRoutes(legacy);
  assert.equal(first.drones.length, 1);
  assert.equal(first.drones[0].id, second.drones[0].id);
  assert.equal(first.routes[0].assignedDroneId, first.drones[0].id);
  assert.deepEqual(first.waypoints, legacy.waypoints);
});

test("normalization sanitizes duplicate member IDs, colors, and unknown assignments", () => {
  const mission = {
    ...multiMission(),
    drones: [
      { id: "same", profileId: "workspace-duplicate", name: "Alpha", airframe: "A", colorToken: "broken" },
      { id: "same", profileId: "workspace-duplicate", name: "Bravo", airframe: "B", colorToken: "blue" },
    ],
    routes: [
      { id: "route-1", label: "Known", assignedDroneId: "same" },
      { id: "route-2", label: "Unknown", assignedDroneId: "not-a-member" },
    ],
    waypoints: [waypoint("w1", 1, "route-1", 0), waypoint("w2", 2, "route-1", 10), waypoint("w3", 3, "route-2", 20)],
  };
  const normalized = normalizeMissionRoutes(mission);
  assert.notEqual(normalized.drones[0].id, normalized.drones[1].id);
  assert.notEqual(normalized.drones[0].colorToken, normalized.drones[1].colorToken);
  assert.equal(normalized.drones[0].profileId, "workspace-duplicate");
  assert.equal(normalized.drones[1].profileId, undefined);
  assert.equal(normalized.routes[0].assignedDroneId, normalized.drones[0].id);
  assert.equal(normalized.routes[1].assignedDroneId, null);
});

test("fleet edits preserve local IDs and assignments while mirroring the primary", () => {
  const mission = multiMission();
  const added = addMissionDroneProfile(mission, {
    profileId: "workspace-c",
    name: "Charlie",
    airframe: "Quad C",
  });
  assert.equal(added.drones.length, 3);
  assert.equal(added.vehicle, "Alpha");
  assert.equal(added.droneId, "workspace-a");
  assert.equal(
    addMissionDroneProfile(added, { profileId: "workspace-c", name: "Duplicate", airframe: "Quad C" }),
    added,
  );

  const promoted = promoteMissionDrone(added, "mission-b");
  assert.equal(promoted.drones[0].id, "mission-b");
  assert.equal(promoted.vehicle, "Bravo");
  assert.equal(promoted.droneId, "workspace-b");
  assert.equal(promoted.routes[0].assignedDroneId, "mission-a");

  const replaced = selectMissionPrimaryDrone(promoted, {
    profileId: "workspace-d",
    name: "Delta",
    airframe: "Quad D",
  });
  assert.equal(replaced.drones[0].id, "mission-b");
  assert.equal(replaced.drones[0].profileId, "workspace-d");
  assert.equal(replaced.vehicle, "Delta");
  assert.equal(replaced.routes[0].assignedDroneId, "mission-a");

  const removed = removeMissionDrone(replaced, "mission-a");
  assert.equal(removed.drones[0].id, "mission-b");
  assert.equal(removed.vehicle, "Delta");
  assert.equal(removed.routes[0].assignedDroneId, null);
  assert.equal(removed.routes[1].assignedDroneId, "mission-b");
  assert.equal(assignMissionBlock(removed, "route", "route-a2", "mission-b").routes[2].assignedDroneId, "mission-b");
});

test("transfers connect a drone's ordered subsequence and skip cross-drone adjacency", () => {
  const mission = multiMission();
  const transfers = computeDerivedTransfers(mission);
  assert.equal(transfers.length, 1);
  assert.equal(transfers[0].droneId, "mission-a");
  assert.equal(transfers[0].fromId, "route-a1");
  assert.equal(transfers[0].toId, "route-a2");
});

test("Code JSON import remaps mission-local IDs and preserves assignments", () => {
  const source = multiMission();
  const exported = missionToCode(source);
  const result = missionFromCode(exported, emptyMission());
  assert.equal(result.error, null);
  assert.equal(result.mission.drones.length, 2);
  assert.notEqual(result.mission.drones[0].id, source.drones[0].id);
  assert.equal(result.mission.routes[0].assignedDroneId, result.mission.drones[0].id);
  assert.equal(result.mission.routes[1].assignedDroneId, result.mission.drones[1].id);
  assert.equal(result.mission.routes[2].assignedDroneId, result.mission.drones[0].id);
});

test("Code JSON import leaves unknown drone assignments Unassigned", () => {
  const code = JSON.parse(missionToCode(multiMission()));
  code.routes[0].assignedDroneId = "missing-drone";
  const result = missionFromCode(JSON.stringify(code), emptyMission());
  assert.equal(result.error, null);
  assert.equal(result.mission.routes[0].assignedDroneId, null);
});

test("Code JSON import leaves assignments to duplicate drone IDs Unassigned", () => {
  const code = JSON.parse(missionToCode(multiMission()));
  code.drones.push({ ...code.drones[0], profileId: "workspace-unrelated", name: "Unrelated duplicate" });
  code.routes[0].assignedDroneId = code.drones[0].id;
  const result = missionFromCode(JSON.stringify(code), emptyMission());
  assert.equal(result.error, null);
  assert.equal(result.mission.routes[0].assignedDroneId, null);
});

test("cross-drone block adjacency does not generate Avoid detours or validation errors", () => {
  const mission = normalizeMissionRoutes({
    ...multiMission(),
    routes: [
      { id: "route-a1", label: "A1", assignedDroneId: "mission-a" },
      { id: "route-b", label: "B", assignedDroneId: "mission-b" },
      { id: "route-a2", label: "A2", assignedDroneId: "mission-a" },
    ],
    sequenceOrder: [
      { type: "route", id: "route-a1" },
      { type: "route", id: "route-b" },
      { type: "route", id: "route-a2" },
    ],
    waypoints: [
      waypoint("a1-1", 1, "route-a1", -10),
      waypoint("a1-2", 2, "route-a1", -5),
      waypoint("b-1", 3, "route-b", 5),
      waypoint("b-2", 4, "route-b", 6),
      waypoint("a2-1", 5, "route-a2", -4),
      waypoint("a2-2", 6, "route-a2", -3),
    ],
    avoids: [
      {
        id: "avoid-cross-drone",
        label: "Cross-drone only",
        points: [
          { x: -1, y: -1 },
          { x: 1, y: -1 },
          { x: 1, y: 1 },
          { x: -1, y: 1 },
        ],
        heightM: 20,
      },
    ],
  });
  const detoured = withAvoidDetours(mission);
  assert.equal(
    detoured.waypoints.some((entry) => entry.generatedByAvoid),
    false,
  );
  assert.equal(
    validateZoneRules(mission).some((issue) => issue.id === "avoid-x-avoid-cross-drone"),
    false,
  );
  assert.equal(validateTransfers(mission).length, 0);
  assert.equal(
    validateMission(mission).some((issue) => issue.id === "avoid-x-avoid-cross-drone"),
    false,
  );
});

test("Unassigned blocks gate Simulation and point to their block geometry", () => {
  const mission = normalizeMissionRoutes({
    ...multiMission(),
    routes: [{ id: "route-unassigned", label: "Survey lane", assignedDroneId: null }],
    waypoints: [waypoint("unassigned-1", 1, "route-unassigned", 1), waypoint("unassigned-2", 2, "route-unassigned", 2)],
  });
  const issue = validateMission(mission).find((entry) => entry.id === "unassigned-route-route-unassigned");
  assert.equal(issue?.level, "error");
  assert.deepEqual(issue?.target, { kind: "waypoint", id: "unassigned-1" });
});
