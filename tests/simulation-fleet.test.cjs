const test = require("node:test");
const assert = require("node:assert/strict");
const { emptyMission, normalizeMissionRoutes } = require("../src/domain/mission-model.ts");
const {
  applyMockFleetFailure,
  buildFleetSimPlan,
  buildSimPlan,
  samplePlan,
  telemetryAt,
} = require("../src/features/simulation/simulation-model.ts");

function waypoint(id, seq, routeId, x) {
  return { id, seq, routeId, x, y: -18, z: 12, actions: [] };
}

function fleetMission() {
  return normalizeMissionRoutes({
    ...emptyMission(),
    id: "simulation-fleet-fixture",
    drones: [
      { id: "mission-a", profileId: "workspace-a", name: "Alpha", airframe: "Quad A", colorToken: "blue" },
      { id: "mission-b", profileId: "workspace-b", name: "Bravo", airframe: "Quad B", colorToken: "orange" },
    ],
    routes: [
      { id: "route-a1", label: "Alpha 1", assignedDroneId: "mission-a" },
      { id: "route-b", label: "Bravo", assignedDroneId: "mission-b" },
      { id: "route-a2", label: "Alpha 2", assignedDroneId: "mission-a" },
    ],
    sequenceOrder: [
      { type: "route", id: "route-a1" },
      { type: "route", id: "route-b" },
      { type: "route", id: "route-a2" },
    ],
    waypoints: [
      waypoint("a1-1", 1, "route-a1", 10),
      waypoint("a1-2", 2, "route-a1", 14),
      waypoint("b-1", 3, "route-b", 300),
      waypoint("b-2", 4, "route-b", 700),
      waypoint("a2-1", 5, "route-a2", 18),
      waypoint("a2-2", 6, "route-a2", 24),
    ],
  });
}

test("fleet plans use independent assigned sequences on one longest-duration clock", () => {
  const mission = fleetMission();
  const plan = buildFleetSimPlan(mission);
  assert.ok(plan);
  assert.equal(plan.dronePlans.length, 2);

  const alpha = plan.dronePlans.find((dronePlan) => dronePlan.droneId === "mission-a");
  const bravo = plan.dronePlans.find((dronePlan) => dronePlan.droneId === "mission-b");
  assert.ok(alpha);
  assert.ok(bravo);
  assert.ok(alpha.duration < bravo.duration, "fixture gives Alpha a shorter workload");
  assert.equal(plan.duration, bravo.duration);
  assert.equal(plan.totalDist, alpha.totalDist + bravo.totalDist);
  assert.deepEqual(
    alpha.events.filter((event) => event.kind === "waypoint").map((event) => event.seq),
    [1, 2, 5, 6],
  );
  assert.deepEqual(
    bravo.events.filter((event) => event.kind === "waypoint").map((event) => event.seq),
    [3, 4],
  );
  assert.ok(alpha.events.every((event) => event.droneId === "mission-a" && event.droneName === "Alpha"));
  assert.ok(bravo.events.every((event) => event.droneId === "mission-b" && event.droneName === "Bravo"));
  assert.equal(alpha.events.filter((event) => event.kind === "info" && event.label.includes("Transfer to")).length, 1);
  assert.equal(bravo.events.filter((event) => event.kind === "info" && event.label.includes("Transfer to")).length, 0);
  assert.equal(alpha.legs[0].ax, mission.spawn.x);
  assert.equal(alpha.legs[0].ay, mission.spawn.y);
  assert.equal(alpha.legs.at(-1).bx, mission.spawn.x);
  assert.equal(alpha.legs.at(-1).by, mission.spawn.y);

  const landedPose = samplePlan(alpha, alpha.duration).pos;
  assert.deepEqual(samplePlan(alpha, plan.duration).pos, landedPose);
  assert.equal(telemetryAt(alpha, mission.spawn, alpha.duration, "landed").mode, "LANDED");
});

test("mock fleet failure is scoped to one drone while the longer plan continues", () => {
  const mission = fleetMission();
  const plan = buildFleetSimPlan(mission);
  assert.ok(plan);
  const bravoBefore = plan.dronePlans.find((dronePlan) => dronePlan.droneId === "mission-b");
  assert.ok(bravoBefore);

  const failedPlan = applyMockFleetFailure(plan, "mission-a", 1);
  const alpha = failedPlan.dronePlans.find((dronePlan) => dronePlan.droneId === "mission-a");
  const bravo = failedPlan.dronePlans.find((dronePlan) => dronePlan.droneId === "mission-b");
  assert.ok(alpha);
  assert.equal(alpha.failedAtSeq, 1);
  assert.equal(alpha.events.find((event) => event.kind === "failure")?.droneId, "mission-a");
  assert.equal(alpha.events.find((event) => event.kind === "failure")?.droneName, "Alpha");
  assert.equal(bravo, bravoBefore);
  assert.equal(failedPlan.duration, bravoBefore.duration);
  assert.equal(bravo.events.filter((event) => event.kind === "waypoint").length, 2);
  assert.equal(telemetryAt(alpha, mission.spawn, alpha.duration, "failed").mode, "FAILED");
});

test("legacy single-drone plans retain the existing planner result and telemetry modes", () => {
  const mission = {
    ...emptyMission(),
    id: "legacy-single-drone",
    routes: [{ id: "route-1", label: "Route 1" }],
    sequenceOrder: [{ type: "route", id: "route-1" }],
    waypoints: [waypoint("legacy-1", 1, "route-1", 10), waypoint("legacy-2", 2, "route-1", 20)],
  };
  const legacyPlan = buildSimPlan(mission);
  const fleetPlan = buildFleetSimPlan(mission);
  assert.ok(legacyPlan);
  assert.ok(fleetPlan);
  assert.equal(fleetPlan.dronePlans.length, 1);
  assert.equal(fleetPlan.duration, legacyPlan.duration);
  assert.equal(fleetPlan.totalDist, legacyPlan.totalDist);
  assert.equal(fleetPlan.dronePlans[0].duration, legacyPlan.duration);
  assert.equal(telemetryAt(fleetPlan.dronePlans[0], mission.spawn, legacyPlan.duration, "landed").mode, "LANDED");
  const failedFleet = applyMockFleetFailure(fleetPlan, null, 1);
  assert.equal(failedFleet.failedAtSeq, 0);
  assert.equal(failedFleet.dronePlans[0].failedAtSeq, 1);
});
