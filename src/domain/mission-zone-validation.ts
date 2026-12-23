import {
  adjacentPairs,
  isValidRing,
  pointInRing,
  pointOnOrInsideRing,
  polylineIntersectsRing,
  ringEdges,
} from "./area-scan";
import { avoidBaseM, avoidTopM, isAuthoredWaypoint } from "./avoid-detour";
import { getMissionDroneLandingPoint } from "./mission-landing";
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

function segmentInInclusionVolume(a: EnuVec, b: EnuVec, zone: AvoidZone): boolean {
  const cuts = [0, 1];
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
  cuts.sort((left, right) => left - right);
  const unique = cuts.filter((cut, index) => index === 0 || cut - (cuts[index - 1] ?? cut) > 1e-8);
  const at = (t: number): EnuVec => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });
  return (
    unique.every((t) => pointInInclusionVolume(at(t), [zone])) &&
    [...adjacentPairs(unique)].every(([previous, current]) =>
      pointInInclusionVolume(at((previous + current) / 2), [zone]),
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
  const drones = normalized.drones ?? [];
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
    const homeByDrone = new Map(drones.map((drone) => [drone.id, drone.home ?? normalized.spawn]));
    const membershipsByDrone = new Map(
      drones.map((drone) => {
        const home = homeByDrone.get(drone.id) ?? normalized.spawn;
        return [drone.id, inclusions.filter((zone) => pointOnOrInsideRing(home, zone.points))] as const;
      }),
    );
    const pathsByDrone = new Map(
      drones.map((drone) => {
        const home = homeByDrone.get(drone.id) ?? normalized.spawn;
        return [drone.id, [{ ...home, z: 0 }] as EnuVec[]] as const;
      }),
    );
    blocks.forEach((block, index) => {
      const assignedDroneId =
        block.type === "route"
          ? routes.find((route) => route.id === block.id)?.assignedDroneId
          : normalized.areas.find((area) => area.id === block.id)?.assignedDroneId;
      if (!assignedDroneId) return;
      const path = pathsByDrone.get(assignedDroneId);
      const routeWaypoints =
        block.type === "route"
          ? normalized.waypoints
              .filter((waypoint) => !waypoint.generatedByArea && waypoint.routeId === block.id)
              .sort((a, b) => a.seq - b.seq)
          : (blockWaypoints[index] ?? []);
      if (path) path.push(...routeWaypoints);
    });
    for (const drone of drones) {
      const memberships = membershipsByDrone.get(drone.id) ?? [];
      if (!memberships.length) continue;
      const routePoints = pathsByDrone.get(drone.id) ?? [];
      const hasAssignedValidArea = normalized.areas.some(
        (area) => area.assignedDroneId === drone.id && isValidRing(area.points),
      );
      const hasFlight = routePoints.length > 1 || hasAssignedValidArea;
      if (!hasFlight) continue;
      const home = homeByDrone.get(drone.id) ?? normalized.spawn;
      routePoints.splice(1, 0, { ...home, z: Math.max(0, normalized.takeoffAltM) });
      const landing = normalized.returnHomeOnEnd ? getMissionDroneLandingPoint(normalized, drone.id) : null;
      if (landing) routePoints.push({ ...landing, z: 0 });
      for (const zone of memberships) {
        const invalid =
          routePoints.some((point) => !pointInInclusionVolume(point, [zone])) ||
          routePoints.slice(1).some((point, index) => {
            const previous = routePoints[index];
            return !previous || !segmentInInclusionVolume(previous, point, zone);
          });
        if (!invalid) continue;
        issues.push({
          id: `inclusion-flight-boundary-${drone.id}-${zone.id}`,
          level: "error",
          message: `${drone.name} must keep its route and return landing inside Inclusion box “${zone.label}” and below its height limit.`,
          target: { kind: "avoid", id: zone.id },
        });
      }
    }
    for (const area of normalized.areas) {
      const assignedDroneId = area.assignedDroneId;
      if (!assignedDroneId) continue;
      const drone = drones.find((entry) => entry.id === assignedDroneId);
      if (!drone) continue;
      const memberships = membershipsByDrone.get(drone.id) ?? [];
      if (!memberships.length) continue;
      const altitudeM = getAreaFlightAltitudeM(area, normalized.takeoffAltM, normalized.worldType ?? "3D");
      const points = area.points.map((point) => ({ ...point, z: altitudeM }));
      for (const zone of memberships) {
        if (
          points.some((point) => !pointInInclusionVolume(point, [zone])) ||
          [...ringEdges(points)].some(({ current, next }) => !segmentInInclusionVolume(current, next, zone))
        )
          issues.push({
            id: `inclusion-area-boundary-${drone.id}-${area.id}-${zone.id}`,
            level: "error",
            message: `${drone.name} must keep scan area “${area.label}” inside Inclusion box “${zone.label}” and below its height limit.`,
            target: { kind: "avoid", id: zone.id },
          });
      }
    }
  }
  const activeDroneIds = new Set<string>();
  for (const block of blocks) {
    const assignedDroneId =
      block.type === "route"
        ? routes.find((route) => route.id === block.id)?.assignedDroneId
        : normalized.areas.find((area) => area.id === block.id)?.assignedDroneId;
    if (assignedDroneId) activeDroneIds.add(assignedDroneId);
  }
  if (normalized.returnHomeOnEnd) {
    for (const droneId of activeDroneIds) {
      const drone = drones.find((entry) => entry.id === droneId);
      if (getMissionDroneLandingPoint(normalized, droneId)) continue;
      const home = drone?.home ?? normalized.spawn;
      const memberships = inclusions.filter((zone) => pointOnOrInsideRing(home, zone.points));
      if (!noLandings.length && !memberships.length) continue;
      const relevantZones = [...memberships, ...noLandings];
      const zone = relevantZones[0];
      const zoneNames = relevantZones.map((entry) => `“${entry.label}”`).join(", ");
      issues.push({
        id: `no-safe-return-landing-${droneId}`,
        level: "error",
        message: `${drone?.name ?? "Drone"} has no safe Return Home landing point that satisfies zone constraints ${zoneNames}.`,
        target: zone ? { kind: "avoid", id: zone.id } : undefined,
      });
    }
  }
  return issues;
}
