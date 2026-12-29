import {
  round2,
  uid,
  type AvoidZone,
  type EnuPoint,
  type EnuVec,
  type StudioMission,
  type Waypoint,
} from "./mission-types";
import { normalizeMissionRoutes, renumber } from "./mission-sequence";
import { zoneKindOf } from "./mission-types";
import { isValidRing, pointInRing, polylineIntersectsRing, ringEdges } from "./area-scan";
import {
  placedExclusionPoint,
  placedExclusionReady,
  placedExclusionSegment,
  type ExclusionPlacementRecordDiagnostic,
  type ExclusionPlacementRecordResult,
} from "./exclusion-placement-record";

/* ------------------------- avoid detours (mock geometry) -------------------------
   Prototype-only horizontal rerouting: when a route leg crosses an Avoid
   footprint below top + clearance (or intersects a ready placed 3D volume),
   insert generated detour waypoints around an expanded bounding box. Authored
   waypoints are never moved. Not flight planning. */

export type ExclusionQueryResult =
  | { readonly ok: true; readonly hit: boolean }
  | { readonly ok: false; readonly diagnostic: ExclusionPlacementRecordDiagnostic };

export function exclusionClearanceM(avoid: AvoidZone): number {
  return Math.max(0, Number.isFinite(avoid.clearanceM) ? (avoid.clearanceM as number) : 2);
}

/** Check whether a placed Exclusion zone is resolved, valid, and matches the
    mission World identity when present. */
export function checkPlacedExclusionReady(mission: StudioMission, avoid: AvoidZone): ExclusionPlacementRecordResult {
  const ready = placedExclusionReady(avoid);
  if (!ready.ok) return ready;
  const sourceWorldId = ready.placement.source.worldId;
  if (
    (sourceWorldId === "mission-2d-ground" && mission.worldType !== "2D") ||
    (sourceWorldId !== "mission-2d-ground" && mission.worldId !== undefined && mission.worldId !== sourceWorldId)
  ) {
    return {
      ok: false,
      diagnostic: { code: "STALE_WORLD", message: "Placement belongs to a different mission World." },
    };
  }
  return ready;
}

/** Conservative XY footprint check for an unready/unavailable placed Exclusion
    zone. Never falls back to legacy scalar baseAltM/heightM prism math. */
export function isUnreadyPlacedFootprintHit(points: readonly EnuPoint[], zone: AvoidZone): boolean {
  if (!isValidRing(zone.points)) return true;
  if (points.length === 0) return false;
  if (points.length === 1) {
    const p = points[0];
    return p ? pointInRing(p, zone.points) : false;
  }
  return polylineIntersectsRing([...points], zone.points);
}

/** Query whether a mission-frame point is inside an Exclusion zone (legacy
    scalar prism when `!zone.placement`, resolved 3D volume + clearanceM when
    placed). Fails closed when a placed zone is unready or lacks mission context. */
export function isPointBlockedByExclusion(
  point: EnuVec,
  zone: AvoidZone,
  mission?: StudioMission,
  clearanceOverrideM?: number,
): ExclusionQueryResult {
  if (zoneKindOf(zone) !== "exclusion") return { ok: true, hit: false };
  const clearanceM = Math.max(
    exclusionClearanceM(zone),
    Number.isFinite(clearanceOverrideM) ? Math.max(0, clearanceOverrideM as number) : 0,
  );
  const legacyStandoffM = clearanceOverrideM === undefined ? 0 : clearanceM;
  if (zone.placement !== undefined) {
    if (!mission) {
      return {
        ok: false,
        diagnostic: {
          code: "UNRESOLVED_PLACEMENT",
          message: "Mission context is required to query placed Exclusion volume.",
        },
      };
    }
    const result = placedExclusionPoint(mission, zone, { x: point.x, y: point.y, z: point.z }, { clearanceM });
    if (!result.ok) return { ok: false, diagnostic: result.diagnostic };
    return { ok: true, hit: result.inside };
  }
  if (!isValidRing(zone.points)) return { ok: true, hit: false };
  const top = avoidBaseM(zone) + Math.max(0, zone.heightM ?? 15) + clearanceM;
  if (top <= 0) return { ok: true, hit: false };
  const base = avoidBaseM(zone);
  const inside = pointInRing({ x: point.x, y: point.y }, zone.points);
  const nearEdge =
    legacyStandoffM > 0 &&
    [...ringEdges(zone.points)].some(({ current, next }) => {
      const dx = next.x - current.x;
      const dy = next.y - current.y;
      const lengthSquared = dx * dx + dy * dy;
      if (lengthSquared === 0) return false;
      const t = Math.max(0, Math.min(1, ((point.x - current.x) * dx + (point.y - current.y) * dy) / lengthSquared));
      return Math.hypot(point.x - (current.x + t * dx), point.y - (current.y + t * dy)) <= legacyStandoffM;
    });
  return { ok: true, hit: point.z <= top && point.z >= base - legacyStandoffM && (inside || nearEdge) };
}

/** Query whether a mission-frame segment intersects an Exclusion zone (legacy
    scalar prism when `!zone.placement`, resolved 3D volume + clearanceM when
    placed). Fails closed when a placed zone is unready or lacks mission context. */
export function isSegmentBlockedByExclusion(
  from: EnuVec,
  to: EnuVec,
  zone: AvoidZone,
  mission?: StudioMission,
  clearanceOverrideM?: number,
): ExclusionQueryResult {
  if (zoneKindOf(zone) !== "exclusion") return { ok: true, hit: false };
  const clearanceM = Math.max(
    exclusionClearanceM(zone),
    Number.isFinite(clearanceOverrideM) ? Math.max(0, clearanceOverrideM as number) : 0,
  );
  const legacyStandoffM = clearanceOverrideM === undefined ? 0 : clearanceM;
  if (zone.placement !== undefined) {
    if (!mission) {
      return {
        ok: false,
        diagnostic: {
          code: "UNRESOLVED_PLACEMENT",
          message: "Mission context is required to query placed Exclusion volume.",
        },
      };
    }
    const result = placedExclusionSegment(
      mission,
      zone,
      { x: from.x, y: from.y, z: from.z },
      { x: to.x, y: to.y, z: to.z },
      { clearanceM },
    );
    if (!result.ok) return { ok: false, diagnostic: result.diagnostic };
    return { ok: true, hit: result.intersects };
  }
  if (!isValidRing(zone.points)) return { ok: true, hit: false };
  const top = avoidBaseM(zone) + Math.max(0, zone.heightM ?? 15) + clearanceM;
  if (top <= 0) return { ok: true, hit: false };
  const base = avoidBaseM(zone);
  const verticalOverlap = Math.min(from.z, to.z) <= top && Math.max(from.z, to.z) >= base - legacyStandoffM;
  const endpointHit =
    clearanceOverrideM !== undefined &&
    [from, to].some((point) => {
      const result = isPointBlockedByExclusion(point, zone, mission, clearanceM);
      return result.ok && result.hit;
    });
  return {
    ok: true,
    hit:
      verticalOverlap &&
      (polylineIntersectsRing(
        [
          { x: from.x, y: from.y },
          { x: to.x, y: to.y },
        ],
        zone.points,
      ) ||
        endpointHit),
  };
}

export function avoidBaseM(avoid: AvoidZone): number {
  return Math.max(0, Number.isFinite(avoid.baseAltM) ? (avoid.baseAltM as number) : 0);
}

export function avoidTopM(avoid: AvoidZone): number {
  if (zoneKindOf(avoid) !== "exclusion") return 0;
  return avoidBaseM(avoid) + Math.max(0, avoid.heightM ?? 15) + Math.max(0, avoid.clearanceM ?? 2);
}

/** Zero height + zero clearance defines no obstacle volume, so route
    conflict/detour checks skip the zone. Zero height + positive clearance
    still protects the clearance layer below top. */
export function avoidHasVolume(avoid: AvoidZone): boolean {
  return avoidTopM(avoid) > 0;
}

export function isAuthoredWaypoint(wp: Waypoint): boolean {
  return !wp.generatedByArea && !wp.generatedByAvoid;
}

export function countDetours(mission: StudioMission): number {
  return mission.waypoints.filter((wp) => wp.generatedByAvoid).length;
}

function isZoneActiveForCheck(zone: AvoidZone): boolean {
  if (zoneKindOf(zone) !== "exclusion") return false;
  if (zone.placement !== undefined) return true;
  return isValidRing(zone.points) && avoidTopM(zone) > 0;
}

function pointClearOfZone(p: EnuVec, zone: AvoidZone, mission?: StudioMission): boolean {
  if (zone.placement !== undefined) {
    const res = isPointBlockedByExclusion(p, zone, mission);
    if (!res.ok) return !isUnreadyPlacedFootprintHit([{ x: p.x, y: p.y }], zone);
    return !res.hit;
  }
  const res = isPointBlockedByExclusion(p, zone, mission);
  return res.ok && !res.hit;
}

function legClearOfZone(p: EnuVec, q: EnuVec, zone: AvoidZone, mission?: StudioMission): boolean {
  if (zone.placement !== undefined) {
    const res = isSegmentBlockedByExclusion(p, q, zone, mission);
    if (!res.ok) {
      return !isUnreadyPlacedFootprintHit(
        [
          { x: p.x, y: p.y },
          { x: q.x, y: q.y },
        ],
        zone,
      );
    }
    return !res.hit;
  }
  const res = isSegmentBlockedByExclusion(p, q, zone, mission);
  return res.ok && !res.hit;
}

/** Two deterministic corner points routing leg a→b around avoid's expanded
    bounding box, or null when the leg is clear, flies over/under, has an
    endpoint inside, placement is unready/missing context, or no side is clear
    of ALL active Exclusion zones (both corners and all 3 detour legs). */
export function detourAroundAvoid(
  a: EnuVec,
  b: EnuVec,
  avoid: AvoidZone,
  others: AvoidZone[] = [],
  mission?: StudioMission,
): EnuPoint[] | null {
  if (zoneKindOf(avoid) !== "exclusion") return null;
  const ring = avoid.points;
  if (!isValidRing(ring)) return null;
  const isPlaced = avoid.placement !== undefined;
  if (isPlaced) {
    if (!mission || !checkPlacedExclusionReady(mission, avoid).ok) return null;
    const pA = isPointBlockedByExclusion(a, avoid, mission);
    const pB = isPointBlockedByExclusion(b, avoid, mission);
    if (!pA.ok || pA.hit || !pB.ok || pB.hit) return null;
    const seg = isSegmentBlockedByExclusion(a, b, avoid, mission);
    if (!seg.ok || !seg.hit) return null;
  } else {
    const top = avoidTopM(avoid);
    if (top <= 0) return null;
    if (Math.min(a.z, b.z) > top) return null;
    // Leg fully below the prism base passes under it: no detour.
    if (Math.max(a.z, b.z) < avoidBaseM(avoid)) return null;
    const a2d = { x: a.x, y: a.y };
    const b2d = { x: b.x, y: b.y };
    if (pointInRing(a2d, ring) || pointInRing(b2d, ring)) return null;
    if (!polylineIntersectsRing([a2d, b2d], ring)) return null;
  }
  const margin = isPlaced ? Math.max(2, exclusionClearanceM(avoid) + 0.5) : 2;
  const xs = ring.map((p) => p.x);
  const ys = ring.map((p) => p.y);
  const minX = Math.min(...xs) - margin;
  const maxX = Math.max(...xs) + margin;
  const minY = Math.min(...ys) - margin;
  const maxY = Math.max(...ys) + margin;
  const nw = { x: minX, y: maxY };
  const ne = { x: maxX, y: maxY };
  const se = { x: maxX, y: minY };
  const sw = { x: minX, y: minY };
  const z = Math.max(a.z, b.z);
  const sides: [EnuPoint, EnuPoint][] = [
    [nw, ne],
    [sw, se],
    [sw, nw],
    [se, ne],
  ];
  const otherZones = others.filter((o) => o.id !== avoid.id && isZoneActiveForCheck(o));
  const pointClear = (p: EnuPoint): boolean => {
    const v: EnuVec = { ...p, z };
    if (isPlaced) {
      if (!pointClearOfZone(v, avoid, mission)) return false;
    } else if (pointInRing(p, ring)) {
      return false;
    }
    return otherZones.every((o) => pointClearOfZone(v, o, mission));
  };
  const legClearOfSelf = (p: EnuVec, q: EnuVec): boolean =>
    isPlaced
      ? legClearOfZone(p, q, avoid, mission)
      : !polylineIntersectsRing(
          [
            { x: p.x, y: p.y },
            { x: q.x, y: q.y },
          ],
          ring,
        );
  const legClearOfAll = (p: EnuVec, q: EnuVec): boolean =>
    legClearOfSelf(p, q) && otherZones.every((o) => legClearOfZone(p, q, o, mission));
  let best: { pts: [EnuPoint, EnuPoint]; len: number } | null = null;
  for (const [c1, c2] of sides) {
    const d1 = Math.hypot(a.x - c1.x, a.y - c1.y);
    const d2 = Math.hypot(a.x - c2.x, a.y - c2.y);
    const first = d1 <= d2 ? c1 : c2;
    const second = first === c1 ? c2 : c1;
    if (!pointClear(first) || !pointClear(second)) continue;
    const v1: EnuVec = { ...first, z };
    const v2: EnuVec = { ...second, z };
    if (!legClearOfAll(a, v1) || !legClearOfAll(v1, v2) || !legClearOfAll(v2, b)) continue;
    const len =
      Math.hypot(v1.x - a.x, v1.y - a.y, v1.z - a.z) +
      Math.hypot(v2.x - v1.x, v2.y - v1.y) +
      Math.hypot(b.x - v2.x, b.y - v2.y, b.z - v2.z);
    if (!best || len < best.len) best = { pts: [first, second], len };
  }
  return best ? [best.pts[0], best.pts[1]] : null;
}

/** Recompute generated Avoid detour waypoints from the current authored and
    Area-generated route. Strips obsolete detours, preserves authored IDs,
    coordinates, order and actions, reuses prior detour IDs per Avoid where the
    regenerated sequence aligns, and renumbers. Avoids are swept in order and
    the sweep repeats (bounded) so a detour around one Avoid that clips another
    is rerouted in a later pass; residual crossings stay blocking validation
    issues. Unready placed Exclusion zones never fall back to scalar prisms. */
export function withAvoidDetours(mission: StudioMission, priorDetours: Waypoint[] = []): StudioMission {
  const normalized = normalizeMissionRoutes(mission);
  const priorByAvoid = new Map<string, Waypoint[]>();
  for (const d of priorDetours) {
    if (!d.generatedByAvoid) continue;
    const list = priorByAvoid.get(d.generatedByAvoid) ?? [];
    list.push(d);
    priorByAvoid.set(d.generatedByAvoid, list);
  }
  const usedByAvoid = new Map<string, number>();
  let wps = normalized.waypoints.filter((wp) => !wp.generatedByAvoid);
  const blockKey = (waypoint: Waypoint): string | null => {
    if (waypoint.generatedByArea) return `area:${waypoint.generatedByArea}`;
    if (waypoint.routeId) return `route:${waypoint.routeId}`;
    return null;
  };
  const activeCheckZones = normalized.avoids.filter((o) => isZoneActiveForCheck(o));
  const hasPlacedZone = activeCheckZones.some((o) => o.placement !== undefined);
  for (let pass = 0; pass < 4; pass += 1) {
    let insertedAny = false;
    for (const avoid of normalized.avoids) {
      if (zoneKindOf(avoid) !== "exclusion") continue;
      if (!isValidRing(avoid.points)) continue;
      const isPlaced = avoid.placement !== undefined;
      if (isPlaced && !checkPlacedExclusionReady(normalized, avoid).ok) continue;
      if (!isPlaced && avoidTopM(avoid) <= 0) continue;
      const pts: Waypoint[] = [...wps];
      if (
        pts.some((p) => {
          const inside = isPointBlockedByExclusion(p, avoid, normalized);
          return !inside.ok || inside.hit;
        })
      )
        continue;
      const others = normalized.avoids.filter((o) => o.id !== avoid.id);
      let offset = 0;
      for (let k = 0; k < pts.length - 1; k += 1) {
        const a = pts[k];
        const c = pts[k + 1];
        if (!a || !c) continue;
        const fromBlock = blockKey(a);
        if (!fromBlock || fromBlock !== blockKey(c)) continue;
        const seg = isSegmentBlockedByExclusion(a, c, avoid, normalized);
        if (!seg.ok || !seg.hit) continue;
        const corners = detourAroundAvoid(a, c, avoid, others, normalized);
        if (!corners) continue;
        const z = round2(Math.max(a.z, c.z));
        const made: Waypoint[] = corners.map((p) => {
          const prior = (priorByAvoid.get(avoid.id) ?? [])[usedByAvoid.get(avoid.id) ?? 0];
          const matchedPrior = (priorByAvoid.get(avoid.id) ?? []).find(
            (waypoint) => Math.abs(waypoint.x - round2(p.x)) <= 0.05 && Math.abs(waypoint.y - round2(p.y)) <= 0.05,
          );
          usedByAvoid.set(avoid.id, (usedByAvoid.get(avoid.id) ?? 0) + 1);
          const altitudeOverrideM = matchedPrior?.altitudeOverrideM;
          return {
            id: prior?.id ?? uid("wp"),
            seq: 0,
            x: round2(p.x),
            y: round2(p.y),
            z: Number.isFinite(altitudeOverrideM) ? (altitudeOverrideM as number) : z,
            ...(Number.isFinite(altitudeOverrideM) ? { altitudeOverrideM } : {}),
            actions: [],
            generatedByAvoid: avoid.id,
            ...(a.generatedByArea
              ? { generatedByArea: a.generatedByArea }
              : c.generatedByArea
                ? { generatedByArea: c.generatedByArea }
                : { routeId: a.routeId ?? c.routeId }),
          };
        });
        if (hasPlacedZone && made.length === 2) {
          const [m0, m1] = made;
          if (
            !m0 ||
            !m1 ||
            !activeCheckZones.every(
              (zone) =>
                pointClearOfZone(m0, zone, normalized) &&
                pointClearOfZone(m1, zone, normalized) &&
                legClearOfZone(a, m0, zone, normalized) &&
                legClearOfZone(m0, m1, zone, normalized) &&
                legClearOfZone(m1, c, zone, normalized),
            )
          )
            continue;
        }
        const at = k + 1 + offset;
        wps = [...wps.slice(0, at), ...made, ...wps.slice(at)];
        offset += made.length;
        insertedAny = true;
        if (wps.filter((wp) => wp.generatedByAvoid).length >= 64) break;
      }
    }
    if (!insertedAny) break;
  }
  return { ...normalized, waypoints: renumber(wps) };
}
