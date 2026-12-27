const test = require("node:test");
const assert = require("node:assert/strict");
const { emptyMission } = require("../src/domain/mission-model.ts");
const { buildFleetSimPlan, buildSimPlan, samplePlan } = require("../src/features/simulation/simulation-model.ts");
const { smoothAndRetime, curvePoint } = require("../src/features/simulation/simulation-curve.ts");
const { waypointActionSchedule } = require("../src/domain/mission-action-time.ts");
const riceFieldMission = require("../src/features/library/database/seeds/missions/rice-field.json");
const leevilleMission = require("../src/features/library/database/seeds/missions/leeville-pike-flight.json");
const close = (a, b, e = 1e-5) => assert.ok(Math.abs(a - b) < e, `${a} != ${b}`);
const angle = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
function straightMissionDist(m) {
  const home = m.spawn;
  const first = m.waypoints[0];
  let total = m.takeoffAltM + Math.hypot(first.x - home.x, first.y - home.y, first.z - m.takeoffAltM);
  for (let i = 1; i < m.waypoints.length; i++) {
    const a = m.waypoints[i - 1],
      b = m.waypoints[i];
    total += Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  }
  const last = m.waypoints.at(-1);
  if (m.returnHomeOnEnd) {
    total += Math.hypot(home.x - last.x, home.y - last.y) + last.z;
  } else {
    total += last.z;
  }
  return total;
}
function mission() {
  return {
    ...emptyMission(),
    spawn: { x: 0, y: 0 },
    takeoffAltM: 10,
    targetSpeedMS: 2,
    returnHomeOnEnd: false,
    routes: [{ id: "r1", label: "Route 1" }],
    sequenceOrder: [{ type: "route", id: "r1" }],
    areas: [],
    avoids: [],
    waypoints: [
      [0, 0, 10],
      [10, 0, 12],
      [10, 10, 14],
      [20, 10, 12],
      [20, 20, 10],
    ].map(([x, y, z], i) => ({ id: `w${i + 1}`, seq: i + 1, routeId: "r1", x, y, z, actions: [] })),
  };
}
function arrival(plan, id) {
  return plan.events.find((e) => e.kind === "waypoint" && e.waypointId === id).t;
}
function assertContinuous(plan, id) {
  const t = arrival(plan, id),
    before = samplePlan(plan, t - 0.00001),
    after = samplePlan(plan, t + 0.00001);
  assert.ok(Math.hypot(after.pos.x - before.pos.x, after.pos.y - before.pos.y, after.pos.z - before.pos.z) < 0.0001);
  assert.ok(angle(before.yawDeg, after.yawDeg) < 0.02, `yaw ${before.yawDeg} / ${after.yawDeg}`);
  close(before.speedMS, 2);
  close(after.speedMS, 2);
  assert.equal(after.moving, true);
}
test("inside-corner fillets stay inside corners, save distance, and keep continuous heading and speed", () => {
  const m = mission(),
    plan = buildSimPlan(m);
  for (const id of ["w2", "w3", "w4"]) assertContinuous(plan, id);
  // Start and end waypoints keep exact node coordinates; intermediate turns cut cleanly inside corners.
  for (const id of ["w1", "w5"]) {
    const w = m.waypoints.find((item) => item.id === id);
    const s = samplePlan(plan, arrival(plan, id));
    close(s.pos.x, w.x);
    close(s.pos.y, w.y);
    close(s.pos.z, w.z);
  }
  const w2 = samplePlan(plan, arrival(plan, "w2")).pos;
  assert.ok(w2.x < 10 && w2.y > 0 && w2.x > 5 && w2.y < 5, `w2 apex must cut inside corner: ${JSON.stringify(w2)}`);
  const w3 = samplePlan(plan, arrival(plan, "w3")).pos;
  assert.ok(w3.x > 10 && w3.y < 10 && w3.x < 15 && w3.y > 5, `w3 apex must cut inside corner: ${JSON.stringify(w3)}`);
  assert.ok(plan.totalDist < straightMissionDist(m), `filleted totalDist ${plan.totalDist} must save distance`);
  const leg = plan.legs.find((l) => l.seq === 3 && l.curve);
  assert.ok(leg);
  assert.ok(leg.len > Math.hypot(leg.bx - leg.ax, leg.by - leg.ay, leg.bz - leg.az));
  close((leg.t1 - leg.t0) * 2, leg.len);
  const p = samplePlan(plan, leg.t0 + (leg.t1 - leg.t0) * 0.5),
    q = samplePlan(plan, leg.t0 + (leg.t1 - leg.t0) * 0.5 + 0.01);
  close(Math.hypot(q.pos.x - p.pos.x, q.pos.y - p.pos.y, q.pos.z - p.pos.z) / 0.01, 2, 0.01);
});

test("Rice Field and Leeville Pike Flight U-turns cut strictly inside corners and never overshoot", () => {
  const ricePlan = buildSimPlan(riceFieldMission);
  assert.ok(ricePlan);
  assert.ok(ricePlan.totalDist < straightMissionDist(riceFieldMission));
  const wp5 = riceFieldMission.waypoints[4];
  const wp6 = riceFieldMission.waypoints[5];
  const wp7 = riceFieldMission.waypoints[6];
  const wp8 = riceFieldMission.waypoints[7];
  const t5 = arrival(ricePlan, wp5.id);
  const t8 = arrival(ricePlan, wp8.id);
  const maxTurnX = Math.max(wp6.x, wp7.x);
  for (let t = t5; t <= t8; t += 0.1) {
    const s = samplePlan(ricePlan, t);
    assert.ok(s.pos.x <= maxTurnX + 1e-6, `Rice Field WP6->WP7 overshot boundary: x=${s.pos.x} > ${maxTurnX}`);
  }
  assertContinuous(ricePlan, wp6.id);
  assertContinuous(ricePlan, wp7.id);

  const leevillePlan = buildSimPlan(leevilleMission);
  assert.ok(leevillePlan);
  assert.ok(leevillePlan.totalDist < straightMissionDist(leevilleMission));
  assertContinuous(leevillePlan, leevilleMission.waypoints[1].id);
  assertContinuous(leevillePlan, leevilleMission.waypoints[2].id);
});
test("Stop & Turn between WP1/WP2 stops only WP1; later joins remain smooth", () => {
  const m = mission();
  m.waypoints[0].actions = [{ id: "stop", kind: "stop-turn", label: "Stop & Turn" }];
  const plan = buildSimPlan(m),
    t = arrival(plan, "w1");
  const hold = samplePlan(plan, t + 1);
  assert.equal(hold.moving, false);
  assert.equal(hold.speedMS, 0);
  assert.deepEqual(hold.pos, { x: 0, y: 0, z: 10 });
  assert.equal(plan.legs.find((l) => l.seq === 1).dwell, 2);
  assert.equal(samplePlan(plan, t + 2.01).moving, true);
  for (const id of ["w2", "w3", "w4"]) assertContinuous(plan, id);
  assert.deepEqual(
    plan.legs.filter((l) => l.dwell > 0).map((l) => l.seq),
    [1],
  );
});
test("stop duration and subsequent timed actions run sequentially at only the selected waypoint", () => {
  const m = mission();
  m.waypoints[1].actions = [
    { id: "pre", kind: "video-start", label: "Record" },
    { id: "stop", kind: "stop-turn", label: "Stop & Turn", durationS: 3 },
    { id: "photo", kind: "photo", label: "Photo" },
    { id: "lidar", kind: "lidar-scan", label: "LiDAR" },
    { id: "stop2", kind: "stop-turn", label: "Stop & Turn", durationS: 1 },
    { id: "post", kind: "video-stop", label: "Stop recording" },
  ];
  const plan = buildSimPlan(m),
    t = arrival(plan, "w2");
  assert.deepEqual(
    plan.events.filter((e) => e.kind === "action").map((e) => Math.round((e.t - t) * 10) / 10),
    [0, 0, 3, 4.5, 6.5, 7.5],
  );
  const leg = plan.legs.find((l) => l.seq === 2);
  assert.equal(leg.dwell, 7.5);
  for (const offset of [0.1, 2.9, 3.2, 6, 7.4]) {
    const pose = samplePlan(plan, t + offset);
    assert.equal(pose.moving, false);
    assert.deepEqual(pose.pos, { x: 10, y: 0, z: 12 });
  }
  assert.equal(samplePlan(plan, t + 7.51).moving, true);
  assertContinuous(plan, "w3");
  close(angle(samplePlan(plan, t + 7.5).yawDeg, samplePlan(plan, t + 7.500001).yawDeg), 0, 0.02);
});
test("no-stop photos/LiDAR do not dwell; action order before a stop remains pass-through", () => {
  const actions = [{ kind: "photo" }, { kind: "lidar-scan" }, { kind: "stop-turn", durationS: 2 }, { kind: "photo" }];
  assert.deepEqual(waypointActionSchedule(actions).offsets, [0, 0, 0, 2]);
  assert.equal(waypointActionSchedule(actions).dwell, 3.5);
  assert.equal(waypointActionSchedule(actions.slice(0, 2)).dwell, 0);
  const m = mission();
  m.waypoints[1].actions = actions.slice(0, 2);
  assertContinuous(buildSimPlan(m), "w2");
});
test("duplicate points stay finite and do not break neighboring smooth heading", () => {
  const m = mission();
  m.waypoints.splice(2, 0, { ...m.waypoints[1], id: "duplicate", seq: 2.5, actions: [] });
  const plan = buildSimPlan(m);
  assertContinuous(plan, "duplicate");
  for (let t = 0; t <= plan.duration; t += 0.1) {
    const s = samplePlan(plan, t);
    assert.ok(Object.values(s.pos).every(Number.isFinite));
    assert.ok(Number.isFinite(s.yawDeg));
  }
  assert.ok(plan.events.every((e, i, all) => i === 0 || e.t >= all[i - 1].t));
});
function leg(ax, ay, bx, by, group = "route:r") {
  const len = Math.hypot(bx - ax, by - ay);
  return { ax, ay, az: 10, bx, by, bz: 10, len, t0: 0, t1: len / 2, dwell: 0, seq: 1, curveGroup: group };
}
test("avoidance rejects only unsafe curve joins and transfer geometry remains straight", () => {
  const m = mission();
  m.avoids = [
    {
      id: "zone",
      label: "Zone",
      points: [
        { x: 7.5, y: 0.5 },
        { x: 9.5, y: 0.5 },
        { x: 9.5, y: 3 },
        { x: 7.5, y: 3 },
      ],
      heightM: 20,
      baseAltM: 0,
    },
  ];
  const legs = [leg(0, 0, 10, 0), leg(10, 0, 10, 10), leg(10, 10, 20, 10), leg(20, 10, 20, 20), leg(20, 20, 30, 20)];
  let clock = 0;
  for (const l of legs) {
    l.t0 = clock;
    l.t1 = clock + l.len / 2;
    clock = l.t1;
  }
  smoothAndRetime(legs, [], m);
  assert.equal(legs[0].curve, undefined, "unsafe first corner becomes original straight path");
  assert.deepEqual(
    { x: legs[0].bx, y: legs[0].by },
    { x: 10, y: 0 },
    "rejected first corner retains sharp vertex (10, 0)",
  );
  assert.ok(
    legs.some((l) => l.curve && l.ax >= 10 && l.ay >= 5),
    "unaffected later route still curved",
  );
  const transfer = [leg(0, 0, 10, 0, undefined), leg(10, 0, 10, 10, undefined)];
  for (const l of transfer) delete l.curveGroup;
  smoothAndRetime(transfer, [], m);
  assert.ok(transfer.every((l) => !l.curve));
  for (const l of legs)
    for (let i = 0; i <= 128; i++) {
      const p = curvePoint(l, i / 128);
      assert.ok(!(p.x > 7.5 && p.x < 9.5 && p.y > 0.5 && p.y < 3));
    }
});

test("Area Stop & Turn holds only its authored generated waypoint", () => {
  const m = mission();
  m.routes = [];
  m.sequenceOrder = [{ type: "area", id: "a1" }];
  m.areas = [
    {
      id: "a1",
      label: "Area 1",
      points: [
        { x: -1, y: -1 },
        { x: 22, y: -1 },
        { x: 22, y: 22 },
        { x: -1, y: 22 },
      ],
      lineSpacingM: 4,
      scanLines: [
        [
          { x: 0, y: 0 },
          { x: 10, y: 0 },
        ],
        [
          { x: 10, y: 10 },
          { x: 20, y: 10 },
        ],
      ],
    },
  ];
  m.waypoints = m.waypoints.map((w) => ({ ...w, generatedByArea: "a1" }));
  m.waypoints[1].actions = [{ id: "stop", kind: "stop-turn", label: "Stop & Turn", durationS: 4 }];
  const plan = buildSimPlan(m),
    t = arrival(plan, "w2");
  assert.equal(samplePlan(plan, t).moving, false);
  assert.equal(samplePlan(plan, t + 3.9).moving, false);
  assert.equal(samplePlan(plan, t + 4.01).moving, true);
  assert.deepEqual(
    plan.legs.filter((l) => l.dwell > 0).map((l) => l.seq),
    [2],
  );
  assertContinuous(plan, "w3");
});
test("fleet Stop & Turn affects only the selected drone's outgoing boundary", () => {
  const m = mission();
  m.drones = [
    { id: "d1", name: "One", airframe: "Quad", colorToken: "blue" },
    { id: "d2", name: "Two", airframe: "Quad", colorToken: "orange" },
  ];
  m.routes = [
    { id: "r1", label: "Route 1", assignedDroneId: "d1" },
    { id: "r2", label: "Route 2", assignedDroneId: "d2" },
  ];
  m.sequenceOrder = [
    { type: "route", id: "r1" },
    { type: "route", id: "r2" },
  ];
  const other = m.waypoints.map((w) => ({
    ...w,
    id: `other-${w.id}`,
    seq: w.seq + 5,
    routeId: "r2",
    x: w.x + 50,
    actions: [],
  }));
  m.waypoints.push(...other);
  m.waypoints[0].actions = [{ id: "stop", kind: "stop-turn", label: "Stop & Turn", durationS: 2 }];
  const fleet = buildFleetSimPlan(m),
    one = fleet.dronePlans.find((d) => d.droneId === "d1"),
    two = fleet.dronePlans.find((d) => d.droneId === "d2");
  assert.deepEqual(
    one.legs.filter((l) => l.dwell > 0).map((l) => l.seq),
    [1],
  );
  assert.ok(two.legs.every((l) => l.dwell === 0));
  assertContinuous(one, "w3");
  assertContinuous(two, "other-w3");
});

test("zero-length stop inherits incoming heading and consecutive holds never reset yaw", () => {
  const m = mission();
  m.waypoints[1].actions = [{ id: "stop", kind: "stop-turn", label: "Stop & Turn", durationS: 2 }];
  m.waypoints.splice(2, 0, {
    ...m.waypoints[1],
    id: "duplicate-stop",
    seq: 2.5,
    actions: [{ id: "stop2", kind: "stop-turn", label: "Stop & Turn", durationS: 2 }],
  });
  const plan = buildSimPlan(m),
    t = arrival(plan, "duplicate-stop");
  assert.ok(angle(samplePlan(plan, t - 0.00001).yawDeg, samplePlan(plan, t + 0.00001).yawDeg) < 0.02);
  const stopOnly = mission();
  stopOnly.waypoints.splice(2, 0, {
    ...stopOnly.waypoints[1],
    id: "duplicate-stop",
    seq: 2.5,
    actions: [{ id: "stop", kind: "stop-turn", label: "Stop & Turn", durationS: 2 }],
  });
  const single = buildSimPlan(stopOnly),
    arrivalT = arrival(single, "duplicate-stop");
  assert.ok(angle(samplePlan(single, arrivalT - 0.00001).yawDeg, samplePlan(single, arrivalT).yawDeg) < 0.02);
  assert.equal(samplePlan(single, arrivalT + 1).moving, false);
});

test("authored Route uses protected avoidance detour legs rather than skipping generated paths", () => {
  const m = mission();
  m.waypoints = [
    { ...m.waypoints[0], x: 0, y: 0, z: 10 },
    { ...m.waypoints[1], x: 20, y: 0, z: 10 },
  ];
  m.avoids = [
    {
      id: "zone",
      label: "Zone",
      points: [
        { x: 8, y: -2 },
        { x: 12, y: -2 },
        { x: 12, y: 2 },
        { x: 8, y: 2 },
      ],
      heightM: 20,
      baseAltM: 0,
    },
  ];
  const plan = buildSimPlan(m);
  assert.ok(plan);
  const t = arrival(plan, "w1"),
    end = arrival(plan, "w2");
  assert.ok(end - t > 10, "detour is longer than the unsafe 20m straight path");
  const routeLegs = plan.legs.filter((l) => l.t0 >= t && l.t1 <= end && l.len > 0);
  assert.ok(routeLegs.length > 1);
  assert.ok(routeLegs.every((l) => !l.curve));
  for (let time = t; time <= end; time += 0.01) {
    const p = samplePlan(plan, time).pos;
    assert.ok(!(p.x > 8 && p.x < 12 && p.y > -2 && p.y < 2));
  }
});
