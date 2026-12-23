const test = require("node:test");
const assert = require("node:assert/strict");
const math = require("../src/domain/world-ground-align.ts");
const transforms = require("../src/shared/world-model-transform.ts");

const base = {
  groundOffsetX: 4,
  groundOffsetY: -3,
  groundOffsetZ: 2,
  groundRollDeg: 12,
  groundTiltDeg: -18,
  groundYawDeg: 31,
  scale: 1.7,
  geo: { lat: 1, lon: 2, altM: 3, northDeg: 27 },
  spawnM: { x: 0, y: 0, z: 0 },
  spawnHasCollision: false,
  scaleRealDistanceM: 15.2,
  bboxM: { x: 1, y: 1, z: 1 },
  flatGroundCollisionOnly: false,
};
const pts = [
  { x: 1, y: 2, z: 0 },
  { x: 5, y: 2, z: 0 },
  { x: 2, y: 5, z: 0 },
];
const close = (a, b, e = 1e-4) => assert.ok(Math.abs(a - b) <= e, `${a} != ${b}`);
const project = (point, p) => math.loadedLocalToWorld(point, { ...base, ...p });
const apply = (patch) => ({ ...base, ...patch });

test("three point plane alignment flattens scaled tilted model with north offset and anchors P1", () => {
  const out = math.computeThreePointGroundAlignment(pts, base);
  assert.ok(out);
  close(out.patch.groundYawDeg, base.groundYawDeg);
  const after = pts.map((p) => project(p, out.patch));
  after.forEach((p) => close(p.z, 0));
  const before = math.loadedLocalToWorld(pts[0], base);
  close(after[0].x, before.x);
  close(after[0].y, before.y);
  const origin = math.computeThreePointGroundAlignment(pts, base, { anchorToOrigin: true });
  assert.ok(origin);
  const atOrigin = project(pts[0], origin.patch);
  close(atOrigin.x, 0);
  close(atOrigin.y, 0);
  close(atOrigin.z, 0);
});
test("camera-facing CW and CCW order yield same upright plane", () => {
  const rev = [pts[0], pts[2], pts[1]];
  const a = math.computeThreePointGroundAlignment(pts, base, { cameraWorldPos: { x: 0, y: 0, z: 100 } });
  const b = math.computeThreePointGroundAlignment(rev, base, { cameraWorldPos: { x: 0, y: 0, z: 100 } });
  assert.ok(a && b);
  close(a.patch.groundYawDeg, base.groundYawDeg);
  close(b.patch.groundYawDeg, base.groundYawDeg);
  const va = math.loadedLocalToWorld({ x: 0, y: 0, z: 1 }, apply(a.patch));
  const vb = math.loadedLocalToWorld({ x: 0, y: 0, z: 1 }, apply(b.patch));
  close(va.x, vb.x);
  close(va.y, vb.y);
  close(va.z, vb.z);
});
test("degenerate points are rejected", () => {
  for (const bad of [
    [pts[0], pts[0], pts[2]],
    [pts[0], pts[1], { x: 3, y: 2, z: 0 }],
  ]) {
    assert.equal(math.validateGroundPlanePoints(bad, base).valid, false);
    assert.equal(math.computeThreePointGroundAlignment(bad, base), null);
  }
});
test("alignXAxis sends first plane edge to world positive X", () => {
  const out = math.computeThreePointGroundAlignment(pts, base, { alignXAxis: true });
  assert.ok(out);
  const a = project(pts[0], out.patch),
    b = project(pts[1], out.patch);
  close(b.y - a.y, 0);
  assert.ok(b.x > a.x);
  assert.ok(Math.abs(math.normalizeAngleDeg(out.patch.groundYawDeg - base.groundYawDeg)) > 1);
});
test("two point alignment makes edge vertical and anchors first point", () => {
  const line = [pts[0], { x: 4, y: 5, z: 2 }];
  const out = math.computeTwoPointVerticalAlignment(line, base);
  assert.ok(out);
  const a = project(line[0], out.patch),
    b = project(line[1], out.patch);
  close(a.z, 0);
  close(b.x - a.x, 0);
  close(b.y - a.y, 0);
  assert.ok(b.z > a.z);
});
test("single point height alignment preserves rotation and grounds point", () => {
  const p = { x: 3, y: 1, z: 2 };
  const out = math.computeSinglePointHeightAlignment(p, base);
  const after = project(p, out.patch);
  close(after.z, 0);
  for (const k of ["groundRollDeg", "groundTiltDeg", "groundYawDeg"]) close(out.patch[k], base[k]);
});
test("preset axis rotation keeps pivot fixed", () => {
  const local = { x: 2, y: 1, z: -3 };
  const pivot = math.loadedLocalToWorld(local, base);
  const out = math.computePresetAxisRotation(base, "y", 40, pivot);
  const after = math.loadedLocalToWorld(local, { ...base, ...out });
  close(after.x, pivot.x);
  close(after.y, pivot.y);
  close(after.z, pivot.z);
  const check = math.computePivotCompensatedPosition(
    base,
    { groundRollDeg: out.groundRollDeg, groundTiltDeg: out.groundTiltDeg, groundYawDeg: out.groundYawDeg },
    pivot,
  );
  close(check.groundOffsetX, out.groundOffsetX);
  close(check.groundOffsetY, out.groundOffsetY);
  close(check.groundOffsetZ, out.groundOffsetZ);
});
test("preset rotation applies in fixed World axis while compensating pivot", () => {
  const local = { x: -4, y: 1.25, z: 3 };
  const pivot = math.loadedLocalToWorld({ x: 0.5, y: -2, z: 1 }, base);
  const before = math.loadedLocalToWorld(local, base);
  const out = math.computePresetAxisRotation(base, "z", 35, pivot);
  const after = math.loadedLocalToWorld(local, { ...base, ...out });
  const dx = before.x - pivot.x;
  const dy = before.y - pivot.y;
  const angle = (35 * Math.PI) / 180;
  close(after.x, pivot.x + dx * Math.cos(angle) - dy * Math.sin(angle));
  close(after.y, pivot.y + dx * Math.sin(angle) + dy * Math.cos(angle));
  close(after.z, before.z);
});
test("gizmo ring composes drag delta around fixed World axis", () => {
  const startAngle = (30 * Math.PI) / 180;
  const deltaAngle = (90 * Math.PI) / 180;
  const result = math.rotateQuaternionAroundWorldAxis(
    { x: Math.sin(startAngle / 2), y: 0, z: 0, w: Math.cos(startAngle / 2) },
    { x: 0, y: 0, z: 1 },
    deltaAngle,
  );
  close(result.x, Math.cos(deltaAngle / 2) * Math.sin(startAngle / 2));
  close(result.y, Math.sin(deltaAngle / 2) * Math.sin(startAngle / 2));
  close(result.z, Math.sin(deltaAngle / 2) * Math.cos(startAngle / 2));
  close(result.w, Math.cos(deltaAngle / 2) * Math.cos(startAngle / 2));
});
test("World gizmo translation preserves coordinates outside active axis or plane", () => {
  const start = { x: 3, y: -2, z: 7 };
  const current = { x: 6, y: 4, z: 12 };
  const expected = {
    X: { x: 6, y: -2, z: 7 },
    Y: { x: 3, y: 4, z: 7 },
    Z: { x: 3, y: -2, z: 12 },
    XY: { x: 6, y: 4, z: 7 },
    XZ: { x: 6, y: -2, z: 12 },
    YZ: { x: 3, y: 4, z: 12 },
  };
  for (const [handle, result] of Object.entries(expected)) {
    assert.deepEqual(math.constrainWorldGizmoPosition(start, current, handle), result);
  }
});
test("World gizmo plane target takes priority over an intersecting rotation ring", () => {
  assert.deepEqual(
    math.chooseWorldGizmoTarget({
      plane: "XY",
      axis: null,
      rotation: "Z",
      translateDistance: null,
      rotateDistance: 0.04,
    }),
    { mode: "translate", handle: "XY" },
  );
  assert.deepEqual(
    math.chooseWorldGizmoTarget({
      plane: null,
      axis: "X",
      rotation: "Z",
      translateDistance: 0.2,
      rotateDistance: 0.1,
    }),
    { mode: "rotate", handle: "Z" },
  );
});
test("Euler conversion round trips against shared World transform convention", () => {
  for (const input of [
    { northDeg: 0, groundRollDeg: 0, groundTiltDeg: 0, groundYawDeg: 0 },
    { northDeg: 28, groundRollDeg: 10, groundTiltDeg: -15, groundYawDeg: 40 },
    { northDeg: -150, groundRollDeg: -22.5, groundTiltDeg: 8.2, groundYawDeg: 120 },
  ]) {
    const e = transforms.worldTransformToEnuEulerRad({ ...base, ...input });
    const p = {
      ...base,
      groundRollDeg: input.groundRollDeg,
      groundTiltDeg: input.groundTiltDeg,
      groundYawDeg: input.groundYawDeg,
      geo: { ...base.geo, northDeg: input.northDeg },
    };
    const out = math.computePresetAxisRotation(p, "x", 0);
    close(out.groundRollDeg, input.groundRollDeg, 1e-6);
    close(out.groundTiltDeg, input.groundTiltDeg, 1e-6);
    close(out.groundYawDeg, input.groundYawDeg, 1e-6);
    const back = transforms.enuEulerRadToWorldGroundRotationDeg(e, input.northDeg);
    close(back.groundRollDeg, input.groundRollDeg, 1e-6);
    close(back.groundTiltDeg, input.groundTiltDeg, 1e-6);
    close(back.groundYawDeg, input.groundYawDeg, 1e-6);
  }
});
