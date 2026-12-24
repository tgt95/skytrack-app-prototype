const test = require("node:test");
const assert = require("node:assert/strict");
const { emptyMission } = require("../src/domain/mission-model.ts");
const { buildFleetSimPlan, buildSimPlan, samplePlan } = require("../src/features/simulation/simulation-model.ts");
const { smoothAndRetime, curvePoint } = require("../src/features/simulation/simulation-curve.ts");
const { waypointActionSchedule } = require("../src/domain/mission-action-time.ts");
const close = (a, b, e = 1e-5) => assert.ok(Math.abs(a - b) < e, `${a} != ${b}`);
const angle = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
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
test("curves pass exact 3D nodes with continuous heading and arc-length speed", () => {
  const m = mission(),
    plan = buildSimPlan(m);
  for (const id of ["w2", "w3", "w4"]) assertContinuous(plan, id);
  for (const w of m.waypoints) {
    const s = samplePlan(plan, arrival(plan, w.id));
    close(s.pos.x, w.x);
    close(s.pos.y, w.y);
    close(s.pos.z, w.z);
  }
  const leg = plan.legs.find((l) => l.seq === 3);
  assert.ok(leg.curve);
  assert.ok(leg.len > Math.hypot(leg.bx - leg.ax, leg.by - leg.ay, leg.bz - leg.az));
  close((leg.t1 - leg.t0) * 2, leg.len);
  const p = samplePlan(plan, leg.t0 + (leg.t1 - leg.t0) * 0.5),
    q = samplePlan(plan, leg.t0 + (leg.t1 - leg.t0) * 0.5 + 0.01);
  close(Math.hypot(q.pos.x - p.pos.x, q.pos.y - p.pos.y, q.pos.z - p.pos.z) / 0.01, 2, 0.01);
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
        { x: 10.1, y: 1 },
        { x: 11, y: 1 },
        { x: 11, y: 8 },
        { x: 10.1, y: 8 },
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
  assert.ok(legs[3].curve, "unaffected later route still curved");
  const transfer = [leg(0, 0, 10, 0, undefined), leg(10, 0, 10, 10, undefined)];
  for (const l of transfer) delete l.curveGroup;
  smoothAndRetime(transfer, [], m);
  assert.ok(transfer.every((l) => !l.curve));
  for (const l of legs)
    for (let i = 0; i <= 128; i++) {
      const p = curvePoint(l, i / 128);
      assert.ok(!(p.x > 10.1 && p.x < 11 && p.y > 1 && p.y < 8));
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
