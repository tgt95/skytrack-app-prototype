import { zoneKindOf, type EnuVec, type StudioMission } from "@/domain/mission-model";
import { missionPointToSurfaceEnu } from "@/domain/exclusion-coordinate-frame";
import { placedExclusionReady } from "@/domain/exclusion-placement-record";
import { validateExclusionSolidMesh } from "@/domain/exclusion-solid-query";
import { planTransferLeg } from "@/domain/transfer-planner";
import type { SimLeg, SimEventItem } from "./simulation-types";

const point = (leg: SimLeg, end = false): EnuVec =>
  end ? { x: leg.bx, y: leg.by, z: leg.bz } : { x: leg.ax, y: leg.ay, z: leg.az };
const delta = (a: EnuVec, b: EnuVec): EnuVec => ({ x: b.x - a.x, y: b.y - a.y, z: b.z - a.z });
const magnitude = (v: EnuVec) => Math.hypot(v.x, v.y, v.z);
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
export function curveSample(leg: SimLeg, fraction: number): { pos: EnuVec; yawDeg: number } {
  const distance = Math.max(0, Math.min(1, fraction)) * leg.len,
    table = leg.curve?.distances;
  let u = Math.max(0, Math.min(1, fraction));
  if (table && leg.len > 0) {
    let i = 1;
    while (i < table.length - 1 && (table[i] ?? 0) < distance) i++;
    const lo = table[i - 1] ?? 0,
      hi = table[i] ?? lo;
    u = (i - 1 + (hi > lo ? (distance - lo) / (hi - lo) : 0)) / (table.length - 1);
  }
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

/** Curve only authored flight chains; retain transfer and avoidance paths verbatim.
 * A rejected curve disables its two joins so neighboring tangents remain aligned. */
export function smoothAndRetime(legs: SimLeg[], events: SimEventItem[], mission: StudioMission): number {
  const original = legs.map((l) => ({ ...l }));
  const joins: { left: number; right: number; tangent: EnuVec }[] = [];
  for (let i = 0; i < legs.length - 1; i++) {
    const a = legs[i];
    if (!a?.curveGroup || a.dwell > 0 || a.len < 1e-8) continue;
    let j = i + 1;
    // Duplicate waypoint coordinates must not introduce a discontinuity. A
    // Stop & Turn on even a zero-length leg still terminates the smooth join.
    while (
      j < legs.length &&
      legs[j]?.curveGroup === a.curveGroup &&
      (legs[j]?.len ?? 0) < 1e-8 &&
      legs[j]?.dwell === 0
    )
      j++;
    const b = legs[j];
    if (!b || b.curveGroup !== a.curveGroup || b.len < 1e-8) continue;
    const av = delta(point(a), point(a, true)),
      bv = delta(point(b), point(b, true));
    const dir = { x: av.x / a.len + bv.x / b.len, y: av.y / a.len + bv.y / b.len, z: av.z / a.len + bv.z / b.len };
    const n = magnitude(dir);
    if (n < 1e-6) continue;
    const scale = Math.min(a.len, b.len) / n;
    joins.push({ left: i, right: j, tangent: { x: dir.x * scale, y: dir.y * scale, z: dir.z * scale } });
  }
  const build = (i: number) => {
    const l = legs[i];
    if (!l) return;
    delete l.curve;
    l.len = original[i]?.len ?? l.len;
    const start = joins.find((join) => join.right === i)?.tangent;
    const end = joins.find((join) => join.left === i)?.tangent;
    if (!start && !end) return;
    const chord = delta(point(l), point(l, true));
    l.curve = { start: start ?? chord, end: end ?? chord, distances: [0] };
    let prev = point(l),
      length = 0;
    for (let j = 1; j <= 128; j++) {
      const p = curvePoint(l, j / 128);
      length += magnitude(delta(prev, p));
      l.curve.distances.push(length);
      prev = p;
    }
    l.len = length;
  };
  for (let i = 0; i < legs.length; i++) build(i);
  // Validate sampled curve chords with the same avoidance planner used for transfers.
  for (let pass = 0; pass < legs.length; pass++) {
    let changed = false;
    for (let i = 0; i < legs.length; i++) {
      const l = legs[i];
      if (!l?.curve) continue;
      if (!curveMayTouchExclusion(l, mission)) continue;
      let prev = point(l),
        safe = true;
      for (let j = 1; j <= 128; j++) {
        const p = curvePoint(l, j / 128);
        const result = planTransferLeg(prev, p, mission.avoids, mission);
        if (result.hasDetour || result.blockedByAvoidId) {
          safe = false;
          break;
        }
        prev = p;
      }
      if (!safe) {
        for (let k = joins.length - 1; k >= 0; k--) {
          if (joins[k]?.left === i || joins[k]?.right === i) joins.splice(k, 1);
        }
        for (let k = 0; k < legs.length; k++) build(k);
        changed = true;
      }
    }
    if (!changed) break;
  }
  let clock = 0;
  for (let i = 0; i < legs.length; i++) {
    const l = legs[i],
      old = original[i];
    if (!l || !old) continue;
    const span = old.t1 - old.t0;
    const speed = span > 1e-9 ? old.len / span : 0;
    l.t0 = clock;
    l.t1 = clock + (speed > 0 ? l.len / speed : 0);
    clock = l.t1 + l.dwell;
  }
  for (const e of events) {
    const i = original.findIndex((l) => e.t <= l.t1 + l.dwell + 1e-9);
    const old = original[i],
      l = legs[i];
    if (!old || !l) {
      e.t = clock;
      continue;
    }
    e.t =
      e.t <= old.t1
        ? old.t1 > old.t0
          ? l.t0 + ((e.t - old.t0) / (old.t1 - old.t0)) * (l.t1 - l.t0)
          : l.t1
        : l.t1 + (e.t - old.t1);
  }
  return clock;
}
