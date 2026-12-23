import type { WorldRevisionParams, WorldVec3 } from "./world-management";

export type GroundAlignMode = "plane" | "vertical" | "height";
export type WorldGizmoHandle = "X" | "Y" | "Z" | "XY" | "XZ" | "YZ";
export type WorldGizmoTarget = { mode: "translate" | "rotate"; handle: WorldGizmoHandle };
export type GroundTransformPatch = {
  groundOffsetX: number;
  groundOffsetY: number;
  groundOffsetZ: number;
  groundRollDeg: number;
  groundTiltDeg: number;
  groundYawDeg: number;
};
export interface GroundPlaneValidation {
  valid: boolean;
  area: number;
  reason?: string;
}
export interface GroundAlignmentResult {
  patch: GroundTransformPatch;
  tiltChangeDeg: number;
  zShiftM: number;
  normalWorld: WorldVec3;
  steepWarning: boolean;
}
type Quat = { x: number; y: number; z: number; w: number };
type Mat3 = [number, number, number, number, number, number, number, number, number];
const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;
const up: WorldVec3 = { x: 0, y: 0, z: 1 };

const add = (a: WorldVec3, b: WorldVec3): WorldVec3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
const sub = (a: WorldVec3, b: WorldVec3): WorldVec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const mul = (a: WorldVec3, n: number): WorldVec3 => ({ x: a.x * n, y: a.y * n, z: a.z * n });
const dot = (a: WorldVec3, b: WorldVec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: WorldVec3, b: WorldVec3): WorldVec3 => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
const length = (a: WorldVec3): number => Math.hypot(a.x, a.y, a.z);
const unit = (a: WorldVec3): WorldVec3 => mul(a, 1 / length(a));
const clamp = (n: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, n));
export function normalizeAngleDeg(deg: number): number {
  const wrapped = ((((deg + 180) % 360) + 360) % 360) - 180;
  return Object.is(wrapped, -0) ? 0 : wrapped;
}

function multiply(a: Quat, b: Quat): Quat {
  return {
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  };
}
function conjugate(q: Quat): Quat {
  return { x: -q.x, y: -q.y, z: -q.z, w: q.w };
}
function axisQuat(axis: WorldVec3, angle: number): Quat {
  const s = Math.sin(angle / 2);
  return { x: axis.x * s, y: axis.y * s, z: axis.z * s, w: Math.cos(angle / 2) };
}
export function rotateQuaternionAroundWorldAxis(start: Quat, axis: WorldVec3, angleRad: number): Quat {
  const next = multiply(axisQuat(unit(axis), angleRad), start);
  const norm = Math.hypot(next.x, next.y, next.z, next.w) || 1;
  return { x: next.x / norm, y: next.y / norm, z: next.z / norm, w: next.w / norm };
}
function eulerZYX(x: number, y: number, z: number): Quat {
  return multiply(
    multiply(axisQuat({ x: 0, y: 0, z: 1 }, z), axisQuat({ x: 0, y: 1, z: 0 }, y)),
    axisQuat({ x: 1, y: 0, z: 0 }, x),
  );
}
function quatMatrix(q: Quat): Mat3 {
  const { x, y, z, w } = q;
  return [
    1 - 2 * (y * y + z * z),
    2 * (x * y - z * w),
    2 * (x * z + y * w),
    2 * (x * y + z * w),
    1 - 2 * (x * x + z * z),
    2 * (y * z - x * w),
    2 * (x * z - y * w),
    2 * (y * z + x * w),
    1 - 2 * (x * x + y * y),
  ];
}
function matrixEulerZYX(m: Mat3): { x: number; y: number; z: number } {
  const y = Math.asin(clamp(-m[6], -1, 1));
  if (Math.abs(Math.cos(y)) > 1e-8) return { x: Math.atan2(m[7], m[8]), y, z: Math.atan2(m[3], m[0]) };
  return { x: 0, y, z: Math.atan2(-m[1], m[4]) };
}
function rotate(q: Quat, v: WorldVec3): WorldVec3 {
  const r = multiply(multiply(q, { x: v.x, y: v.y, z: v.z, w: 0 }), conjugate(q));
  return { x: r.x, y: r.y, z: r.z };
}
function minimalArc(from: WorldVec3, to: WorldVec3): Quat {
  const d = clamp(dot(from, to), -1, 1);
  if (d < -1 + 1e-10) {
    const candidate = Math.abs(from.x) < 0.8 ? cross(from, { x: 1, y: 0, z: 0 }) : cross(from, { x: 0, y: 1, z: 0 });
    return axisQuat(unit(candidate), Math.PI);
  }
  const c = cross(from, to);
  const q = { x: c.x, y: c.y, z: c.z, w: 1 + d };
  const n = Math.hypot(q.x, q.y, q.z, q.w);
  return { x: q.x / n, y: q.y / n, z: q.z / n, w: q.w / n };
}
function currentQuat(p: WorldRevisionParams): Quat {
  return eulerZYX(
    (p.groundRollDeg ?? 0) * RAD,
    -p.groundTiltDeg * RAD,
    -((p.geo?.northDeg ?? 0) + (p.groundYawDeg ?? 0)) * RAD,
  );
}
function zUp(p: WorldVec3): WorldVec3 {
  return { x: p.x, y: -p.z, z: p.y };
}
function position(p: WorldRevisionParams): WorldVec3 {
  return { x: p.groundOffsetX ?? 0, y: p.groundOffsetY ?? 0, z: p.groundOffsetZ };
}
function toPatch(q: Quat, pos: WorldVec3, p: WorldRevisionParams): GroundTransformPatch {
  const e = matrixEulerZYX(quatMatrix(q));
  return {
    groundOffsetX: pos.x,
    groundOffsetY: pos.y,
    groundOffsetZ: pos.z,
    groundRollDeg: normalizeAngleDeg(e.x * DEG),
    groundTiltDeg: normalizeAngleDeg(-e.y * DEG),
    groundYawDeg: normalizeAngleDeg(-e.z * DEG - (p.geo?.northDeg ?? 0)),
  };
}
export function loadedLocalToWorld(pointLocal: WorldVec3, params: WorldRevisionParams): WorldVec3 {
  return add(position(params), rotate(currentQuat(params), mul(zUp(pointLocal), Math.max(0.000001, params.scale))));
}
export function validateGroundPlanePoints(
  pointsLocal: readonly [WorldVec3, WorldVec3, WorldVec3],
  params: WorldRevisionParams,
): GroundPlaneValidation {
  const [a, b, c] = pointsLocal.map((p) => loadedLocalToWorld(p, params)) as [WorldVec3, WorldVec3, WorldVec3];
  const ab = sub(b, a),
    bc = sub(c, b),
    ca = sub(a, c);
  const area = length(cross(ab, sub(c, a))) / 2;
  const maxEdge = Math.max(length(ab), length(bc), length(ca));
  const valid = !(area < 1e-6 || maxEdge < 1e-3 || area / (maxEdge * maxEdge) < 1e-4);
  return valid
    ? { valid, area }
    : { valid, area, reason: "Selected points are too close or nearly collinear. Pick three spread-out points." };
}
export function computePlaneNormalWorld(
  pointsLocal: readonly [WorldVec3, WorldVec3, WorldVec3],
  params: WorldRevisionParams,
  options?: { cameraWorldPos?: WorldVec3; flip?: boolean },
): WorldVec3 | null {
  const [a, b, c] = pointsLocal.map((p) => loadedLocalToWorld(p, params)) as [WorldVec3, WorldVec3, WorldVec3];
  const raw = cross(sub(b, a), sub(c, a));
  if (length(raw) < 1e-12) return null;
  let n = unit(raw);
  const centroid = mul(add(add(a, b), c), 1 / 3);
  if (options?.cameraWorldPos ? dot(n, sub(options.cameraWorldPos, centroid)) < 0 : n.z < 0) n = mul(n, -1);
  return options?.flip ? mul(n, -1) : n;
}
function result(
  patch: GroundTransformPatch,
  n: WorldVec3,
  z: number,
  params: WorldRevisionParams,
): GroundAlignmentResult {
  const tilt = Math.acos(clamp(n.z, -1, 1)) * DEG;
  return { patch, tiltChangeDeg: tilt, zShiftM: z, normalWorld: n, steepWarning: tilt > 10 && Boolean(params.geo) };
}
export function computeThreePointGroundAlignment(
  pointsLocal: readonly [WorldVec3, WorldVec3, WorldVec3],
  params: WorldRevisionParams,
  options?: { cameraWorldPos?: WorldVec3; flip?: boolean; alignXAxis?: boolean; anchorToOrigin?: boolean },
): GroundAlignmentResult | null {
  if (!validateGroundPlanePoints(pointsLocal, params).valid) return null;
  const n = computePlaneNormalWorld(pointsLocal, params, options);
  if (!n) return null;
  let qAlign = minimalArc(n, up);
  const p0 = pointsLocal[0];
  const [w0, w1] = pointsLocal.map((p) => loadedLocalToWorld(p, params)) as [WorldVec3, WorldVec3, WorldVec3];
  if (options?.alignXAxis) {
    const edge = sub(w1, w0);
    const leveled = rotate(qAlign, sub(edge, mul(n, dot(edge, n))));
    if (Math.hypot(leveled.x, leveled.y) > 1e-8) {
      const angle = Math.atan2(leveled.y, leveled.x);
      qAlign = multiply(axisQuat(up, -angle), qAlign);
    }
  }
  let qNext = multiply(qAlign, currentQuat(params));
  if (!options?.alignXAxis) {
    // Leveling a plane with the minimal arc can introduce an arbitrary yaw.
    // Keep the loaded world's heading unless the caller explicitly asks to
    // orient the first selected edge along world X.
    const leveledEuler = matrixEulerZYX(quatMatrix(qNext));
    const targetYaw = -((params.geo?.northDeg ?? 0) + (params.groundYawDeg ?? 0)) * RAD;
    qNext = multiply(axisQuat(up, targetYaw - leveledEuler.z), qNext);
  }
  const rotated = rotate(qNext, mul(zUp(p0), Math.max(0.000001, params.scale)));
  const patch = toPatch(
    qNext,
    options?.anchorToOrigin ? mul(rotated, -1) : { x: w0.x - rotated.x, y: w0.y - rotated.y, z: -rotated.z },
    params,
  );
  return result(patch, n, -w0.z, params);
}
export function computeTwoPointVerticalAlignment(
  pointsLocal: readonly [WorldVec3, WorldVec3],
  params: WorldRevisionParams,
  options?: { flip?: boolean; anchorToOrigin?: boolean },
): GroundAlignmentResult | null {
  const p0 = pointsLocal[0];
  const [w0, w1] = pointsLocal.map((p) => loadedLocalToWorld(p, params)) as [WorldVec3, WorldVec3];
  let dir = sub(w1, w0);
  if (length(dir) < 1e-3) return null;
  dir = unit(dir);
  if (options?.flip) dir = mul(dir, -1);
  const qNext = multiply(minimalArc(dir, up), currentQuat(params));
  const rotated = rotate(qNext, mul(zUp(p0), Math.max(0.000001, params.scale)));
  const patch = toPatch(
    qNext,
    options?.anchorToOrigin ? mul(rotated, -1) : { x: w0.x - rotated.x, y: w0.y - rotated.y, z: -rotated.z },
    params,
  );
  return result(patch, dir, -w0.z, params);
}
export function computeSinglePointHeightAlignment(
  pointLocal: WorldVec3,
  params: WorldRevisionParams,
  options?: { anchorToOrigin?: boolean },
): GroundAlignmentResult {
  const w0 = loadedLocalToWorld(pointLocal, params);
  const patch: GroundTransformPatch = {
    groundOffsetX: options?.anchorToOrigin ? (params.groundOffsetX ?? 0) - w0.x : (params.groundOffsetX ?? 0),
    groundOffsetY: options?.anchorToOrigin ? (params.groundOffsetY ?? 0) - w0.y : (params.groundOffsetY ?? 0),
    groundOffsetZ: (params.groundOffsetZ ?? 0) - w0.z,
    groundRollDeg: params.groundRollDeg ?? 0,
    groundTiltDeg: params.groundTiltDeg,
    groundYawDeg: params.groundYawDeg ?? 0,
  };
  return result(patch, up, -w0.z, params);
}
export function computePresetAxisRotation(
  params: WorldRevisionParams,
  axis: "x" | "y" | "z",
  deg: number,
  pivotWorld: WorldVec3 = { x: 0, y: 0, z: 0 },
): GroundTransformPatch {
  const q = currentQuat(params);
  const axisV: WorldVec3 = axis === "x" ? { x: 1, y: 0, z: 0 } : axis === "y" ? { x: 0, y: 1, z: 0 } : up;
  const qNext = multiply(axisQuat(axisV, deg * RAD), q);
  const pivotLocal = rotate(conjugate(q), sub(pivotWorld, position(params)));
  return toPatch(qNext, sub(pivotWorld, rotate(qNext, pivotLocal)), params);
}
export function computePivotCompensatedPosition(
  prevParams: WorldRevisionParams,
  nextRot: Pick<GroundTransformPatch, "groundRollDeg" | "groundTiltDeg" | "groundYawDeg">,
  pivotWorld: WorldVec3,
): Pick<GroundTransformPatch, "groundOffsetX" | "groundOffsetY" | "groundOffsetZ"> {
  const q = currentQuat(prevParams);
  const next = eulerZYX(
    nextRot.groundRollDeg * RAD,
    -nextRot.groundTiltDeg * RAD,
    -((prevParams.geo?.northDeg ?? 0) + nextRot.groundYawDeg) * RAD,
  );
  const local = rotate(conjugate(q), sub(pivotWorld, position(prevParams)));
  const p = sub(pivotWorld, rotate(next, local));
  return { groundOffsetX: p.x, groundOffsetY: p.y, groundOffsetZ: p.z };
}

export function constrainWorldGizmoPosition(start: WorldVec3, current: WorldVec3, handle: WorldGizmoHandle): WorldVec3 {
  const moveX = handle === "X" || handle === "XY" || handle === "XZ";
  const moveY = handle === "Y" || handle === "XY" || handle === "YZ";
  const moveZ = handle === "Z" || handle === "XZ" || handle === "YZ";
  return {
    x: moveX ? current.x : start.x,
    y: moveY ? current.y : start.y,
    z: moveZ ? current.z : start.z,
  };
}

export function chooseWorldGizmoTarget(options: {
  plane: "XY" | "XZ" | "YZ" | null;
  axis: "X" | "Y" | "Z" | null;
  rotation: "X" | "Y" | "Z" | null;
  translateDistance: number | null;
  rotateDistance: number | null;
}): WorldGizmoTarget | null {
  if (options.plane) return { mode: "translate", handle: options.plane };
  if (
    options.axis &&
    (options.rotateDistance === null || (options.translateDistance ?? Infinity) <= options.rotateDistance + 0.02)
  )
    return { mode: "translate", handle: options.axis };
  if (options.rotation) return { mode: "rotate", handle: options.rotation };
  return null;
}
