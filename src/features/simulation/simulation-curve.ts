import { zoneKindOf, type EnuVec, type StudioMission } from "@/domain/mission-model";
import { missionPointToSurfaceEnu } from "@/domain/exclusion-coordinate-frame";
import { placedExclusionReady } from "@/domain/exclusion-placement-record";
import { validateExclusionSolidMesh } from "@/domain/exclusion-solid-query";
import { planTransferLeg } from "@/domain/transfer-planner";
import type { SimLeg, SimEventItem } from "./simulation-types";

const MAX_CORNER_CUT_M = 5;
const MAX_LEG_TRIM_FRACTION = 0.45;
const MAX_COMBINED_TRIM_FRACTION = 0.96;
const BEZIER_HANDLE_RATIO = 0.55;
const CURVE_SUBDIVISIONS = 128;

interface FilletCorner {
  left: number;
  right: number;
  vertex: EnuVec;
  uIn: EnuVec;
  uOut: EnuVec;
  trim: number;
}

interface BuiltPlanLegs {
  legs: SimLeg[];
  legStartT: number[];
  legArriveT: number[];
  cornerLegs: Map<FilletCorner, [SimLeg, SimLeg]>;
  clock: number;
}

const point = (leg: SimLeg, end = false): EnuVec =>
  end ? { x: leg.bx, y: leg.by, z: leg.bz } : { x: leg.ax, y: leg.ay, z: leg.az };
const delta = (a: EnuVec, b: EnuVec): EnuVec => ({ x: b.x - a.x, y: b.y - a.y, z: b.z - a.z });
const magnitude = (v: EnuVec) => Math.hypot(v.x, v.y, v.z);
const scaleVec = (v: EnuVec, s: number): EnuVec => ({ x: v.x * s, y: v.y * s, z: v.z * s });
const addScaled = (p: EnuVec, dir: EnuVec, s: number): EnuVec => ({
  x: p.x + dir.x * s,
  y: p.y + dir.y * s,
  z: p.z + dir.z * s,
});
const midpoint = (a: EnuVec, b: EnuVec): EnuVec => ({
  x: (a.x + b.x) * 0.5,
  y: (a.y + b.y) * 0.5,
  z: (a.z + b.z) * 0.5,
});
export function curvePoint(leg: SimLeg, u: number): EnuVec {
  const a = point(leg),
    b = point(leg, true),
    curve = leg.curve;
  if (!curve) return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, z: a.z + (b.z - a.z) * u };
  const h00 = 2 * u * u * u - 3 * u * u + 1,
    h10 = u * u * u - 2 * u * u + u,
    h01 = -2 * u * u * u + 3 * u * u,
    h11 = u * u * u - u * u;
  return {
    x: h00 * a.x + h10 * curve.start.x + h01 * b.x + h11 * curve.end.x,
    y: h00 * a.y + h10 * curve.start.y + h01 * b.y + h11 * curve.end.y,
    z: h00 * a.z + h10 * curve.start.z + h01 * b.z + h11 * curve.end.z,
  };
}
export function curveParameter(leg: SimLeg, fraction: number): number {
  const clamped = Math.max(0, Math.min(1, fraction));
  const table = leg.curve?.distances;
  if (!table || leg.len <= 0) return clamped;
  const distance = clamped * leg.len;
  let i = 1;
  while (i < table.length - 1 && (table[i] ?? 0) < distance) i++;
  const lo = table[i - 1] ?? 0,
    hi = table[i] ?? lo;
  return (i - 1 + (hi > lo ? (distance - lo) / (hi - lo) : 0)) / (table.length - 1);
}
export function curveSample(leg: SimLeg, fraction: number): { pos: EnuVec; yawDeg: number } {
  const u = curveParameter(leg, fraction);
  const before = curvePoint(leg, Math.max(0, u - 0.00001)),
    after = curvePoint(leg, Math.min(1, u + 0.00001));
  return { pos: curvePoint(leg, u), yawDeg: (Math.atan2(after.x - before.x, after.y - before.y) * 180) / Math.PI };
}
function curveMayTouchExclusion(leg: SimLeg, mission: StudioMission): boolean {
  const a = point(leg),
    b = point(leg, true),
    curve = leg.curve;
  const controls = curve
    ? [
        a,
        b,
        { x: a.x + curve.start.x / 3, y: a.y + curve.start.y / 3, z: a.z + curve.start.z / 3 },
        { x: b.x - curve.end.x / 3, y: b.y - curve.end.y / 3, z: b.z - curve.end.z / 3 },
      ]
    : [a, b];
  const legacyMargin = Math.max(0, ...mission.avoids.map((zone) => zone.clearanceM ?? 0));
  const legacyMinX = Math.min(...controls.map((p) => p.x)) - legacyMargin,
    legacyMaxX = Math.max(...controls.map((p) => p.x)) + legacyMargin;
  const legacyMinY = Math.min(...controls.map((p) => p.y)) - legacyMargin,
    legacyMaxY = Math.max(...controls.map((p) => p.y)) + legacyMargin;
  const surfacePoints: EnuVec[] = [];
  if (mission.avoids.some((zone) => zoneKindOf(zone) === "exclusion" && zone.placement)) {
    try {
      for (let i = 0; i <= 128; i++) {
        const converted = missionPointToSurfaceEnu(mission, curvePoint(leg, i / 128));
        if (![converted.x, converted.y, converted.z].every(Number.isFinite)) return true;
        surfacePoints.push(converted);
      }
    } catch {
      return true;
    }
  }
  return mission.avoids.some((zone) => {
    if (zoneKindOf(zone) !== "exclusion") return false;
    if (zone.placement) {
      const ready = placedExclusionReady(zone);
      if (!ready.ok || !ready.placement.resolved) return true;
      const validation = validateExclusionSolidMesh(ready.placement.resolved.mesh);
      if (!validation.ok) return true;
      if (!surfacePoints.length) return true;
      const margin = Math.max(0, zone.clearanceM ?? 0);
      const minX = Math.min(...surfacePoints.map((p) => p.x)) - margin;
      const maxX = Math.max(...surfacePoints.map((p) => p.x)) + margin;
      const minY = Math.min(...surfacePoints.map((p) => p.y)) - margin;
      const maxY = Math.max(...surfacePoints.map((p) => p.y)) + margin;
      const { min, max } = validation;
      return minX <= max.x && maxX >= min.x && minY <= max.y && maxY >= min.y;
    }
    if (
      !Array.isArray(zone.points) ||
      zone.points.length < 3 ||
      zone.points.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y))
    )
      return zone.placement !== undefined;
    const zMinX = Math.min(...zone.points.map((p) => p.x)),
      zMaxX = Math.max(...zone.points.map((p) => p.x));
    const zMinY = Math.min(...zone.points.map((p) => p.y)),
      zMaxY = Math.max(...zone.points.map((p) => p.y));
    return legacyMinX <= zMaxX && legacyMaxX >= zMinX && legacyMinY <= zMaxY && legacyMaxY >= zMinY;
  });
}

/** Identify non-collinear, non-180-degree corners eligible for inside-corner filleting. */
function collectFilletCorners(original: readonly SimLeg[]): FilletCorner[] {
  const corners: FilletCorner[] = [];
  for (let i = 0; i < original.length - 1; i++) {
    const a = original[i];
    if (!a?.curveGroup || a.dwell > 0 || a.len < 1e-8) continue;
    let j = i + 1;
    // Duplicate waypoint coordinates must not introduce a discontinuity. A
    // Stop & Turn on even a zero-length leg still terminates the smooth join.
    while (
      j < original.length &&
      original[j]?.curveGroup === a.curveGroup &&
      (original[j]?.len ?? 0) < 1e-8 &&
      original[j]?.dwell === 0
    ) {
      j++;
    }
    const b = original[j];
    if (!b || b.curveGroup !== a.curveGroup || b.len < 1e-8) continue;
    const vertex = point(a, true);
    if (magnitude(delta(vertex, point(b))) > 1e-6) continue;
    const uIn = scaleVec(delta(point(a), vertex), 1 / a.len);
    const uOut = scaleVec(delta(vertex, point(b, true)), 1 / b.len);
    if (magnitude(delta(uIn, uOut)) < 1e-4) continue;
    const dot = uIn.x * uOut.x + uIn.y * uOut.y + uIn.z * uOut.z;
    // Pure 180-degree reversals have zero corner interior width and remain un-filleted.
    if (dot <= -0.999) continue;
    const trim = Math.min(MAX_CORNER_CUT_M, MAX_LEG_TRIM_FRACTION * a.len, MAX_LEG_TRIM_FRACTION * b.len);
    if (trim < 1e-6) continue;
    corners.push({ left: i, right: j, vertex, uIn, uOut, trim });
  }
  const incomingByLeg = new Map<number, FilletCorner>();
  const outgoingByLeg = new Map<number, FilletCorner>();
  for (const corner of corners) {
    outgoingByLeg.set(corner.left, corner);
    incomingByLeg.set(corner.right, corner);
  }
  for (let i = 0; i < original.length; i++) {
    const leg = original[i];
    if (!leg) continue;
    const cStart = incomingByLeg.get(i);
    const cEnd = outgoingByLeg.get(i);
    const total = (cStart?.trim ?? 0) + (cEnd?.trim ?? 0);
    const budget = MAX_COMBINED_TRIM_FRACTION * leg.len;
    if (total > budget && total > 0) {
      const scale = budget / total;
      if (cStart) cStart.trim *= scale;
      if (cEnd) cEnd.trim *= scale;
    }
  }
  return corners.filter((corner) => corner.trim >= 1e-6);
}

/** Build one cubic Hermite leg from four Bezier control points with arc-length table. */
function buildBezierLeg(
  c0: EnuVec,
  c1: EnuVec,
  c2: EnuVec,
  c3: EnuVec,
  curveGroup: string | undefined,
  seq: number | null,
): SimLeg {
  const leg: SimLeg = {
    ax: c0.x,
    ay: c0.y,
    az: c0.z,
    bx: c3.x,
    by: c3.y,
    bz: c3.z,
    len: 0,
    t0: 0,
    t1: 0,
    dwell: 0,
    curveGroup,
    seq,
    curve: {
      start: scaleVec(delta(c0, c1), 3),
      end: scaleVec(delta(c2, c3), 3),
      distances: [0],
    },
  };
  let prev = c0;
  let length = 0;
  for (let step = 1; step <= CURVE_SUBDIVISIONS; step++) {
    const p = curvePoint(leg, step / CURVE_SUBDIVISIONS);
    length += magnitude(delta(prev, p));
    leg.curve!.distances.push(length);
    prev = p;
  }
  leg.len = length;
  return leg;
}

/** Split a symmetric inside-corner Bezier fillet at u = 0.5 via De Casteljau. */
function createFilletHalfLegs(
  corner: FilletCorner,
  a: SimLeg,
  b: SimLeg,
): { first: SimLeg; second: SimLeg; apex: EnuVec } {
  const d = corner.trim;
  const h = BEZIER_HANDLE_RATIO * d;
  const pIn = addScaled(corner.vertex, corner.uIn, -d);
  const pOut = addScaled(corner.vertex, corner.uOut, d);
  const p1 = addScaled(pIn, corner.uIn, h);
  const p2 = addScaled(pOut, corner.uOut, -h);
  const q0 = midpoint(pIn, p1);
  const q1 = midpoint(p1, p2);
  const q2 = midpoint(p2, pOut);
  const r0 = midpoint(q0, q1);
  const r1 = midpoint(q1, q2);
  const apex = midpoint(r0, r1);
  return {
    first: buildBezierLeg(pIn, q0, r0, apex, a.curveGroup, a.seq),
    second: buildBezierLeg(apex, r1, q2, pOut, a.curveGroup, b.seq),
    apex,
  };
}

/** Construct the retimed leg sequence from original legs and active fillet corners. */
function buildCandidateLegs(original: readonly SimLeg[], corners: readonly FilletCorner[]): BuiltPlanLegs {
  const incomingByLeg = new Map<number, FilletCorner>();
  const outgoingByLeg = new Map<number, FilletCorner>();
  const zeroDupCornerByLeg = new Map<number, FilletCorner>();
  const fillets = new Map<FilletCorner, { first: SimLeg; second: SimLeg; apex: EnuVec }>();
  const cornerLegs = new Map<FilletCorner, [SimLeg, SimLeg]>();

  for (const corner of corners) {
    const a = original[corner.left];
    const b = original[corner.right];
    if (!a || !b) continue;
    outgoingByLeg.set(corner.left, corner);
    incomingByLeg.set(corner.right, corner);
    for (let k = corner.left + 1; k < corner.right; k++) {
      zeroDupCornerByLeg.set(k, corner);
    }
    const halves = createFilletHalfLegs(corner, a, b);
    fillets.set(corner, halves);
    cornerLegs.set(corner, [halves.first, halves.second]);
  }

  const legs: SimLeg[] = [];
  const legStartT: number[] = [];
  const legArriveT: number[] = [];
  let clock = 0;

  for (let i = 0; i < original.length; i++) {
    const old = original[i];
    if (!old) continue;
    const span = old.t1 - old.t0;
    const speed = span > 1e-9 ? old.len / span : 0;
    const zeroCorner = zeroDupCornerByLeg.get(i);
    if (zeroCorner) {
      const apex = fillets.get(zeroCorner)?.apex ?? point(old);
      legs.push({
        ax: apex.x,
        ay: apex.y,
        az: apex.z,
        bx: apex.x,
        by: apex.y,
        bz: apex.z,
        len: 0,
        t0: clock,
        t1: clock,
        dwell: 0,
        curveGroup: old.curveGroup,
        seq: old.seq,
      });
      legStartT[i] = clock;
      legArriveT[i] = clock;
      continue;
    }

    const startCorner = incomingByLeg.get(i);
    const endCorner = outgoingByLeg.get(i);
    let startT = clock;

    if (startCorner) {
      const second = fillets.get(startCorner)?.second;
      if (second) {
        second.t0 = clock;
        second.t1 = clock + (speed > 0 ? second.len / speed : 0);
        legs.push(second);
        clock = second.t1;
      }
    }

    const from = startCorner ? addScaled(startCorner.vertex, startCorner.uOut, startCorner.trim) : point(old);
    const to = endCorner ? addScaled(endCorner.vertex, endCorner.uIn, -endCorner.trim) : point(old, true);
    const straightLen = magnitude(delta(from, to));
    const straightT0 = clock;
    const straightT1 = clock + (speed > 0 ? straightLen / speed : 0);
    const straightDwell = endCorner ? 0 : old.dwell;
    if (!startCorner) startT = straightT0;
    legs.push({
      ax: from.x,
      ay: from.y,
      az: from.z,
      bx: to.x,
      by: to.y,
      bz: to.z,
      len: straightLen,
      t0: straightT0,
      t1: straightT1,
      dwell: straightDwell,
      curveGroup: old.curveGroup,
      seq: old.seq,
    });
    clock = straightT1 + straightDwell;

    let arriveT = straightT1;
    if (endCorner) {
      const first = fillets.get(endCorner)?.first;
      if (first) {
        first.t0 = clock;
        first.t1 = clock + (speed > 0 ? first.len / speed : 0);
        legs.push(first);
        clock = first.t1;
        arriveT = first.t1;
      }
    }

    legStartT[i] = startT;
    legArriveT[i] = arriveT;
  }

  return { legs, legStartT, legArriveT, cornerLegs, clock };
}

function filletLegSafe(leg: SimLeg, mission: StudioMission): boolean {
  if (!curveMayTouchExclusion(leg, mission)) return true;
  let prev = point(leg);
  for (let step = 1; step <= CURVE_SUBDIVISIONS; step++) {
    const p = curvePoint(leg, step / CURVE_SUBDIVISIONS);
    const result = planTransferLeg(prev, p, mission.avoids, mission);
    if (result.hasDetour || result.blockedByAvoidId) return false;
    prev = p;
  }
  return true;
}

/** Curve only authored flight chains via inside-corner Bezier fillets; retain transfer and avoidance paths verbatim.
 * A rejected fillet reverts only that corner to a sharp vertex while preserving neighboring corners. */
export function smoothAndRetime(legs: SimLeg[], events: SimEventItem[], mission: StudioMission): number {
  const original = legs.map((l) => ({ ...l }));
  const activeCorners = collectFilletCorners(original);
  let built = buildCandidateLegs(original, activeCorners);

  // Validate sampled fillet chords with the same avoidance planner used for transfers.
  for (let pass = 0; pass < original.length && activeCorners.length > 0; pass++) {
    let changed = false;
    for (let k = activeCorners.length - 1; k >= 0; k--) {
      const corner = activeCorners[k];
      const pair = corner ? built.cornerLegs.get(corner) : undefined;
      if (!pair) continue;
      if (!filletLegSafe(pair[0], mission) || !filletLegSafe(pair[1], mission)) {
        activeCorners.splice(k, 1);
        changed = true;
      }
    }
    if (!changed) break;
    built = buildCandidateLegs(original, activeCorners);
  }

  legs.splice(0, legs.length, ...built.legs);

  for (const e of events) {
    const i = original.findIndex((l) => e.t <= l.t1 + l.dwell + 1e-9);
    const old = original[i];
    const startT = built.legStartT[i];
    const arriveT = built.legArriveT[i];
    if (!old || startT === undefined || arriveT === undefined) {
      e.t = built.clock;
      continue;
    }
    e.t =
      e.t <= old.t1
        ? old.t1 > old.t0
          ? startT + ((e.t - old.t0) / (old.t1 - old.t0)) * (arriveT - startT)
          : arriveT
        : arriveT + (e.t - old.t1);
  }
  return built.clock;
}
