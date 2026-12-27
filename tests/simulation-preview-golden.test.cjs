const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const ts = require("typescript");

const originalLoad = Module._load;
const originalTsxLoader = require.extensions[".tsx"];
Module._load = function (request, parent, isMain) {
  if (request.startsWith("skytrack-ui/")) return new Proxy({}, { get: () => function Stub() {} });
  if (request === "@phosphor-icons/react") {
    return { AirplaneTakeoffIcon: function StubIcon() {} };
  }
  return originalLoad.call(this, request, parent, isMain);
};
require.extensions[".tsx"] = (module, filename) => {
  const output = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
      jsx: ts.JsxEmit.ReactJSX,
    },
    fileName: filename,
  }).outputText;
  module._compile(output, filename);
};

const { applyMockFailure, buildSimPlan, samplePlan, telemetryAt } = require("../src/features/simulation/simulation.ts");
const { previewPhotoCaptureAt, previewPositionAt } = require("../src/features/simulation/mission-preview.tsx");
const { buildPreview } = require("../src/features/simulation/mission-preview-model.ts");
const { computeDerivedTransfers } = require("../src/domain/transfer-planner.ts");
Module._load = originalLoad;
if (originalTsxLoader) require.extensions[".tsx"] = originalTsxLoader;
else delete require.extensions[".tsx"];

const goldenMission = {
  id: "golden-mission",
  name: "Golden mission",
  world: "Blank space",
  worldType: "3D",
  vehicle: "Drone x500 Livox Mid 360",
  spawn: { x: 0, y: 0 },
  takeoffAltM: 10,
  targetSpeedMS: 2,
  returnHomeOnEnd: true,
  cameraSafetyCheck: true,
  routes: [{ id: "route-1", label: "Route 1", targetSpeedMS: 2 }],
  sequenceOrder: [{ type: "route", id: "route-1" }],
  waypoints: [
    {
      id: "wp-1",
      seq: 1,
      x: 2,
      y: 0,
      z: 10,
      actions: [{ id: "photo-1", kind: "photo", label: "Photo" }],
      routeId: "route-1",
    },
    { id: "wp-2", seq: 2, x: 6, y: 0, z: 10, actions: [], routeId: "route-1" },
  ],
  areas: [],
  avoids: [],
};

const fixtureMission = (id, overrides = {}) => ({
  id,
  name: id,
  world: "Blank space",
  worldType: "3D",
  vehicle: "Drone x500 Livox Mid 360",
  spawn: { x: 0, y: 0 },
  takeoffAltM: 10,
  targetSpeedMS: 2,
  returnHomeOnEnd: false,
  cameraSafetyCheck: true,
  routes: [],
  sequenceOrder: [],
  waypoints: [],
  areas: [],
  avoids: [],
  ...overrides,
});

const areaOnlyMission = fixtureMission("area-only", {
  sequenceOrder: [{ type: "area", id: "area-1" }],
  areas: [
    {
      id: "area-1",
      label: "Area 1",
      points: [
        { x: 10, y: -4 },
        { x: 22, y: -4 },
        { x: 22, y: 4 },
        { x: 10, y: 4 },
      ],
      lineSpacingM: 4,
      scanLines: [
        [
          { x: 10, y: -2 },
          { x: 20, y: -2 },
        ],
        [
          { x: 20, y: 2 },
          { x: 10, y: 2 },
        ],
      ],
    },
  ],
  waypoints: [
    {
      id: "aw-1",
      seq: 1,
      x: 10,
      y: -2,
      z: 10,
      generatedByArea: "area-1",
      actions: [{ id: "a-photo", kind: "photo", label: "Photo" }],
    },
    {
      id: "aw-2",
      seq: 2,
      x: 20,
      y: -2,
      z: 10,
      generatedByArea: "area-1",
      actions: [{ id: "a-lidar", kind: "lidar-scan", label: "LiDAR scan" }],
    },
    {
      id: "aw-3",
      seq: 3,
      x: 20,
      y: 2,
      z: 10,
      generatedByArea: "area-1",
      actions: [{ id: "a-video", kind: "video-start", label: "Camera Start recording" }],
    },
    { id: "aw-4", seq: 4, x: 10, y: 2, z: 10, generatedByArea: "area-1", actions: [] },
  ],
});

const mixedMission = fixtureMission("mixed", {
  returnHomeOnEnd: true,
  routes: [{ id: "route-1", label: "Route 1", targetSpeedMS: 2 }],
  sequenceOrder: [
    { type: "route", id: "route-1" },
    { type: "area", id: "area-2" },
  ],
  areas: [
    {
      id: "area-2",
      label: "Area 2",
      points: [
        { x: 0, y: 10 },
        { x: 10, y: 10 },
        { x: 10, y: 18 },
        { x: 0, y: 18 },
      ],
      lineSpacingM: 4,
      scanLines: [
        [
          { x: 6, y: 12 },
          { x: 6, y: 16 },
        ],
      ],
    },
  ],
  waypoints: [
    {
      id: "m-wp-1",
      seq: 1,
      x: 2,
      y: 0,
      z: 10,
      routeId: "route-1",
      actions: [{ id: "m-photo", kind: "photo", label: "Photo" }],
    },
    { id: "m-wp-2", seq: 2, x: 8, y: 0, z: 10, routeId: "route-1", actions: [] },
    {
      id: "m-aw-1",
      seq: 3,
      x: 6,
      y: 12,
      z: 10,
      generatedByArea: "area-2",
      actions: [{ id: "m-lidar", kind: "lidar-scan", label: "LiDAR scan" }],
    },
    { id: "m-aw-2", seq: 4, x: 6, y: 16, z: 10, generatedByArea: "area-2", actions: [] },
  ],
});

const blockedMission = fixtureMission("blocked", {
  routes: [{ id: "route-1", label: "Route 1", targetSpeedMS: 2 }],
  sequenceOrder: [
    { type: "route", id: "route-1" },
    { type: "area", id: "area-3" },
  ],
  areas: [
    {
      id: "area-3",
      label: "Area 3",
      points: [
        { x: 0, y: 10 },
        { x: 10, y: 10 },
        { x: 10, y: 18 },
        { x: 0, y: 18 },
      ],
      lineSpacingM: 4,
      scanLines: [
        [
          { x: 6, y: 12 },
          { x: 6, y: 16 },
        ],
      ],
    },
  ],
  waypoints: [
    { id: "b-wp-1", seq: 1, x: 2, y: 0, z: 10, routeId: "route-1", actions: [] },
    { id: "b-wp-2", seq: 2, x: 8, y: 0, z: 10, routeId: "route-1", actions: [] },
    { id: "b-aw-1", seq: 3, x: 6, y: 12, z: 10, generatedByArea: "area-3", actions: [] },
  ],
  avoids: [
    {
      id: "avoid-1",
      label: "Blocking tower",
      type: "obstacle",
      points: [
        { x: 4, y: 8 },
        { x: 8, y: 8 },
        { x: 8, y: 14 },
        { x: 4, y: 14 },
      ],
      heightM: 30,
      baseAltM: 0,
    },
  ],
});

const close = (actual, expected, epsilon = 1e-6) =>
  assert.ok(Math.abs(actual - expected) < epsilon, `${actual} != ${expected}`);
function assertWaypointArrivals(mission, plan) {
  for (const event of plan.events.filter((event) => event.kind === "waypoint")) {
    const waypoint = mission.waypoints.find((item) => item.id === event.waypointId);
    const pose = samplePlan(plan, event.t).pos;
    close(pose.x, waypoint.x);
    close(pose.y, waypoint.y);
    close(pose.z, waypoint.z);
  }
}
test("straight route golden timings have no implicit photo hover", () => {
  const plan = buildSimPlan(goldenMission);
  assert.equal(plan.duration, 16);
  assert.equal(plan.totalDist, 32);
  assert.deepEqual(
    plan.events.map(({ t, kind }) => [t, kind]),
    [
      [0, "takeoff"],
      [6, "waypoint"],
      [6, "action"],
      [8, "waypoint"],
      [8, "rtl"],
      [16, "land"],
      [16, "complete"],
    ],
  );
  assert.deepEqual(samplePlan(plan, 6.5), {
    pos: { x: 3, y: 0, z: 10 },
    yawDeg: 90,
    moving: true,
    targetSeq: 2,
    speedMS: 2,
  });
  assert.equal(telemetryAt(plan, goldenMission.spawn, 6.5, "running").speedMS, 2);
  const failed = applyMockFailure(plan, 1);
  assert.equal(failed.duration, 6.5);
  assert.equal(failed.failedAtSeq, 1);
  assert.equal(failed.events.at(-1).kind, "failure");
});
test("preview uses the same pass-through position while photo flash remains timed", () => {
  assert.deepEqual(previewPositionAt(goldenMission, 6.5), { x: 3, y: 0, z: 10 });
  assert.deepEqual(previewPositionAt(goldenMission, 6.5, false), { x: 3, y: 0, z: 10 });
  assert.equal(previewPhotoCaptureAt(goldenMission, 6, true), "wp-1");
  assert.equal(previewPhotoCaptureAt(goldenMission, 7.49, true), "wp-1");
  assert.equal(previewPhotoCaptureAt(goldenMission, 7.5, true), null);
  assert.equal(previewPhotoCaptureAt(goldenMission, 6, false), null);
});
test("Area follows inside-corner fillets without implicit photo or LiDAR hover", () => {
  const plan = buildSimPlan(areaOnlyMission);
  const arrivals = Object.fromEntries(
    plan.events.filter((event) => event.kind === "waypoint").map((event) => [event.waypointId, event.t]),
  );
  // Start and end Area waypoints hit exact node coordinates; intermediate 90-degree turns cut cleanly inside.
  for (const id of ["aw-1", "aw-4"]) {
    const wp = areaOnlyMission.waypoints.find((item) => item.id === id);
    const pose = samplePlan(plan, arrivals[id]).pos;
    close(pose.x, wp.x);
    close(pose.y, wp.y);
    close(pose.z, wp.z);
  }
  const aw2Pose = samplePlan(plan, arrivals["aw-2"]).pos;
  const aw3Pose = samplePlan(plan, arrivals["aw-3"]).pos;
  assert.ok(aw2Pose.x < 20 && aw2Pose.y > -2 && aw2Pose.y < 0);
  assert.ok(aw3Pose.x < 20 && aw3Pose.y > 0 && aw3Pose.y < 2);
  const straightAreaDist = 10 + Math.hypot(10, -2, 0) + 10 + 4 + 10 + 10;
  assert.ok(plan.totalDist < straightAreaDist);
  assert.ok(plan.legs.some((leg) => leg.curve));
  assert.ok(plan.legs.every((leg) => leg.dwell === 0));
  const preview = buildPreview(areaOnlyMission, true);
  close(preview.duration, plan.duration);
  for (const event of plan.events.filter((event) => event.kind === "waypoint")) {
    const after = samplePlan(plan, event.t + 0.01);
    assert.equal(after.moving, true);
    close(after.speedMS, 2);
    const pos = previewPositionAt(areaOnlyMission, event.t + 0.01);
    close(pos.x, after.pos.x);
    close(pos.y, after.pos.y);
  }
  const last = plan.legs.at(-1);
  assert.equal(last.bz, 0);
  assert.equal(plan.events.at(-1).kind, "complete");
});
test("mixed Route/Area keeps derived transfer geometry and Home return", () => {
  const plan = buildSimPlan(mixedMission),
    transfers = computeDerivedTransfers(mixedMission);
  assertWaypointArrivals(mixedMission, plan);
  assert.ok(plan.legs.every((leg) => leg.dwell === 0));
  for (const transfer of transfers)
    for (let i = 1; i < transfer.points.length; i++) {
      const from = transfer.points[i - 1],
        to = transfer.points[i];
      assert.ok(
        plan.legs.some(
          (leg) => leg.ax === from.x && leg.ay === from.y && leg.bx === to.x && leg.by === to.y && !leg.curve,
        ),
      );
    }
  const last = plan.legs.at(-1);
  assert.equal(last.bx, mixedMission.spawn.x);
  assert.equal(last.by, mixedMission.spawn.y);
  assert.equal(last.bz, 0);
});
test("photo visualization flag cannot introduce dwell without explicit Stop & Turn", () => {
  for (const mission of [goldenMission, areaOnlyMission, mixedMission]) {
    const normal = buildSimPlan(mission),
      hidden = buildSimPlan(mission, { includePhotoCaptureDwell: false });
    assert.deepEqual(hidden, normal);
  }
});
test("blocked transfers remain blocked and empty missions remain empty", () => {
  assert.equal(buildSimPlan(blockedMission), null);
  assert.equal(buildPreview(blockedMission, true).transferBlocked, true);
  const empty = { ...goldenMission, routes: [], sequenceOrder: [], waypoints: [], areas: [] };
  assert.equal(buildSimPlan(empty), null);
  assert.equal(buildPreview(empty, false).duration, 0);
});
