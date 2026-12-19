import {
  adjacentPairs,
  isValidRing,
  pointInRing,
  pointOnOrInsideRing,
  polylineIntersectsRing,
  ringEdges,
} from "./area-scan";
import { avoidBaseM, avoidTopM, isAuthoredWaypoint } from "./avoid-detour";
import { getMissionLandingPoint } from "./mission-landing";
import {
  getMissionRouteWaypoints,
  getMissionRoutes,
  getMissionSequence,
  normalizeMissionRoutes,
} from "./mission-sequence";
import {
  getAreaFlightAltitudeM,
  zoneKindOf,
  type AvoidZone,
  type EnuPoint,
  type EnuVec,
  type StudioMission,
  type ValidationIssue,
} from "./mission-types";

function segmentCutsAtEdge(a: EnuVec, b: EnuVec, c: EnuPoint, d: EnuPoint): number | null {
  const rx = b.x - a.x;
  const ry = b.y - a.y;
  const sx = d.x - c.x;
  const sy = d.y - c.y;
  const denominator = rx * sy - ry * sx;
  if (Math.abs(denominator) < 1e-9) return null;
  const t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / denominator;
  const u = ((c.x - a.x) * ry - (c.y - a.y) * rx) / denominator;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
}

function pointInInclusionVolume(point: EnuVec, zones: AvoidZone[]): boolean {
  return zones.some(
    (zone) =>
      pointOnOrInsideRing(point, zone.points) &&
      point.z >= (zone.baseAltM ?? 0) &&
      point.z <= (zone.baseAltM ?? 0) + (zone.heightM ?? 120),
  );
}

function segmentInInclusionVolumes(a: EnuVec, b: EnuVec, zones: AvoidZone[]): boolean {
  const cuts = [0, 1];
  for (const zone of zones) {
    for (const { current, next } of ringEdges(zone.points)) {
      const t = segmentCutsAtEdge(a, b, current, next);
      if (t !== null) cuts.push(t);
    }
    const bottom = zone.baseAltM ?? 0;
    const top = bottom + (zone.heightM ?? 120);
    for (const altitude of [bottom, top]) {
      if (b.z !== a.z) {
        const t = (altitude - a.z) / (b.z - a.z);
        if (t > 0 && t < 1) cuts.push(t);
      }
    }
  }
  cuts.sort((left, right) => left - right);
  const unique = cuts.filter((cut, index) => index === 0 || cut - (cuts[index - 1] ?? cut) > 1e-8);
  const at = (t: number): EnuVec => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });
  return (
    unique.every((t) => pointInInclusionVolume(at(t), zones)) &&
    [...adjacentPairs(unique)].every(([previous, current]) =>
      pointInInclusionVolume(at((previous + current) / 2), zones),
    )
  );
}

export function validateZoneRules(mission: StudioMission): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const normalized = normalizeMissionRoutes(mission);
  const routes = getMissionRoutes(normalized);
  const blocks = getMissionSequence(normalized);
  const blockWaypoints = blocks.map((block) => {
    if (block.type === "route") return getMissionRouteWaypoints(normalized, block.id);
    return normalized.waypoints
      .filter((waypoint) => waypoint.generatedByArea === block.id)
      .sort((a, b) => a.seq - b.seq);
  });
  const activeBlockWaypoints = blockWaypoints.map((waypoints) =>
    waypoints.filter((waypoint) => !waypoint.generatedByAvoid),
  );
  const inclusions: AvoidZone[] = [];
  const noLandings: AvoidZone[] = [];
  for (const zone of normalized.avoids) {
    const kind = zoneKindOf(zone);
    const label = kind === "inclusion" ? "Inclusion zone" : kind === "noLanding" ? "No landing zone" : "Exclusion zone";
    if (!isValidRing(zone.points)) {
      issues.push({
        id: `zone-${zone.id}`,
        level: "error",
        message: `${label} “${zone.label}” needs a closed polygon with 3 or more non-crossing vertices.`,
        target: { kind: "avoid", id: zone.id },
      });
      continue;
    }
    if (kind === "inclusion") {
      inclusions.push(zone);
      continue;
    }
    if (kind === "noLanding") {
      noLandings.push(zone);
      continue;
    }
    const top = avoidTopM(zone);
    if (top <= 0) continue;
    const base = avoidBaseM(zone);
    let insideBlocked = false;
    for (const wp of normalized.waypoints) {
      if (!isAuthoredWaypoint(wp) || wp.z > top || wp.z < base || !pointInRing({ x: wp.x, y: wp.y }, zone.points))
        continue;
      issues.push({
        id: `avoid-inside-${zone.id}-${wp.id}`,
        level: "error",
        message: `Waypoint ${wp.seq} is inside Exclusion volume “${zone.label}” below ${top.toFixed(1)} m. Move it outside the footprint or above that altitude. Authored route preserved.`,
        target: { kind: "waypoint", id: wp.id },
      });
      insideBlocked = true;
    }
    const crossesVolume =
      activeBlockWaypoints.some((waypoints) =>
        waypoints.some(
          (point) => point.z <= top && point.z >= base && pointInRing({ x: point.x, y: point.y }, zone.points),
        ),
      ) ||
      activeBlockWaypoints.some((waypoints) =>
        waypoints.slice(1).some((point, index) => {
          const previous = waypoints[index];
          if (!previous) return false;
          return (
            Math.min(previous.z, point.z) <= top &&
            Math.max(previous.z, point.z) >= base &&
            polylineIntersectsRing(
              [
                { x: previous.x, y: previous.y },
                { x: point.x, y: point.y },
              ],
              zone.points,
            )
          );
        }),
      );
    if (crossesVolume && !insideBlocked)
      issues.push({
        id: `avoid-x-${zone.id}`,
        level: "error",
        message: `Route enters Exclusion volume “${zone.label}” or its ${(zone.clearanceM ?? 2).toFixed(1)} m clearance. Move route or resize zone.`,
        target: { kind: "avoid", id: zone.id },
      });
  }
  if (inclusions.length) {
    const landing = getMissionLandingPoint(normalized);
    const pathsByDrone = new Map((normalized.drones ?? []).map((drone) => [drone.id, [{ ...normalized.spawn, z: 0 }]]));
    blocks.forEach((block, index) => {
      const assignedDroneId =
        block.type === "route"
          ? routes.find((route) => route.id === block.id)?.assignedDroneId
          : normalized.areas.find((area) => area.id === block.id)?.assignedDroneId;
      if (!assignedDroneId) return;
      const path = pathsByDrone.get(assignedDroneId);
      if (path) path.push(...(activeBlockWaypoints[index] ?? []));
    });
    const paths = [...pathsByDrone.values()];
    if (normalized.returnHomeOnEnd && landing) {
      for (const path of paths) if (path.length > 1) path.push({ ...landing, z: 0 });
    }
    let invalid = paths.some((routePoints) => routePoints.some((point) => !pointInInclusionVolume(point, inclusions)));
    for (const routePoints of paths) {
      for (let index = 1; !invalid && index < routePoints.length; index += 1) {
        const previous = routePoints[index - 1];
        const current = routePoints[index];
        invalid = !previous || !current || !segmentInInclusionVolumes(previous, current, inclusions);
      }
    }
    for (const area of normalized.areas) {
      const altitudeM = getAreaFlightAltitudeM(area, normalized.takeoffAltM, normalized.worldType ?? "3D");
      const points = area.points.map((point) => ({ ...point, z: altitudeM }));
      if (
        points.some((point) => !pointInInclusionVolume(point, inclusions)) ||
        [...ringEdges(points)].some(({ current, next }) => !segmentInInclusionVolumes(current, next, inclusions))
      )
        invalid = true;
    }
    if (invalid)
      issues.push({
        id: "inclusion-flight-boundary",
        level: "error",
        message: "Home, routes, and scan areas must stay inside the Inclusion boxes and below their height limits.",
        target: inclusions[0] ? { kind: "avoid", id: inclusions[0].id } : undefined,
      });
  }
  const noLandingTarget = normalized.avoids.find((zone) => zoneKindOf(zone) === "noLanding");
  if (normalized.returnHomeOnEnd && normalized.waypoints.length && !getMissionLandingPoint(normalized))
    issues.push({
      id: "no-safe-return-landing",
      level: "error",
      message:
        "No safe Return Home landing point is available outside the No landing zones and inside any Inclusion boxes.",
      target: noLandingTarget ? { kind: "avoid", id: noLandingTarget.id } : undefined,
    });
  return issues;
}
