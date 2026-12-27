import type { EnuVec, StudioMission, ValidationIssue } from "./mission-types";
import { isValidRing, pointOnOrInsideRing, ringEdges } from "./area-scan";
import { checkPlacedExclusionReady } from "./avoid-detour";
import {
  isPointInsidePlacedInclusion,
  isSegmentInsidePlacedInclusion,
  pointInInclusionVolume,
  pointInZoneFootprint,
  segmentInInclusionVolume,
} from "./inclusion-placement-query";
import { getMissionDroneLandingPoint } from "./mission-landing";
import { missionPointToSurfaceEnu } from "./exclusion-coordinate-frame";
import {
  getMissionRouteWaypoints,
  getMissionRoutes,
  getMissionSequence,
  normalizeMissionRoutes,
} from "./mission-sequence";
import { getAreaFlightAltitudeM, zoneKindOf } from "./mission-types";

export function validateInclusionAndNoLandingZones(mission: StudioMission): ValidationIssue[] {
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
  const drones = normalized.drones ?? [];
  const inclusions = normalized.avoids.filter((zone) => zoneKindOf(zone) === "inclusion" && isValidRing(zone.points));
  const noLandings = normalized.avoids.filter((zone) => zoneKindOf(zone) === "noLanding" && isValidRing(zone.points));
  if (inclusions.length) {
    const homeByDrone = new Map(drones.map((drone) => [drone.id, drone.home ?? normalized.spawn]));
    const membershipsByDrone = new Map(
      drones.map((drone) => {
        const home = homeByDrone.get(drone.id) ?? normalized.spawn;
        return [drone.id, inclusions.filter((zone) => pointInZoneFootprint(home, zone))] as const;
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
        const groundPointIndices = new Set([0, ...(landing ? [routePoints.length - 1] : [])]);
        const zoneRoutePoints = routePoints.map((point, pointIndex) => {
          if (!groundPointIndices.has(pointIndex)) return point;
          if (pointIndex === 0 && !pointInZoneFootprint(home, zone)) return point;
          if (landing && pointIndex === routePoints.length - 1 && !pointInZoneFootprint(landing, zone)) return point;
          let floorZ = zone.placement?.mode === "surface" ? 0 : (zone.baseAltM ?? 0);
          if (zone.placement?.mode === "offset" && zone.placement.resolved) {
            try {
              floorZ = Math.max(
                floorZ,
                zone.placement.resolved.bottomZ - missionPointToSurfaceEnu(normalized, { ...point, z: 0 }).z,
              );
            } catch {
              return point;
            }
          }
          const topZ = floorZ + (zone.heightM ?? 120);
          return { ...point, z: Math.min(topZ, Math.max(point.z, floorZ)) };
        });
        if (zone.placement !== undefined) {
          const ready = checkPlacedExclusionReady(normalized, zone);
          if (!ready.ok) {
            issues.push({
              id: `inclusion-placement-${zone.id}`,
              level: "error",
              message: `Inclusion zone “${zone.label}” placement is unavailable (${ready.diagnostic.code}): ${ready.diagnostic.message}`,
              target: { kind: "avoid", id: zone.id },
            });
            continue;
          }
          let invalid = false;
          for (const point of zoneRoutePoints) {
            const result = isPointInsidePlacedInclusion({ ...point, z: point.z ?? 0 }, zone, normalized);
            if (!result.ok) {
              issues.push({
                id: `inclusion-placement-${zone.id}`,
                level: "error",
                message: `Inclusion zone “${zone.label}” placement check failed (${result.diagnostic.code}): ${result.diagnostic.message}`,
                target: { kind: "avoid", id: zone.id },
              });
              invalid = true;
              break;
            }
            if (!result.hit) invalid = true;
          }
          if (!invalid)
            for (let index = 1; index < zoneRoutePoints.length; index += 1) {
              const previous = zoneRoutePoints[index - 1];
              const point = zoneRoutePoints[index];
              if (!previous || !point) continue;
              const result = isSegmentInsidePlacedInclusion(
                { ...previous, z: previous.z ?? 0 },
                { ...point, z: point.z ?? 0 },
                zone,
                normalized,
              );
              if (!result.ok) {
                issues.push({
                  id: `inclusion-placement-${zone.id}`,
                  level: "error",
                  message: `Inclusion zone “${zone.label}” placement check failed (${result.diagnostic.code}): ${result.diagnostic.message}`,
                  target: { kind: "avoid", id: zone.id },
                });
                invalid = true;
                break;
              }
              if (!result.hit) invalid = true;
            }
          if (!invalid) continue;
          issues.push({
            id: `inclusion-flight-boundary-${drone.id}-${zone.id}`,
            level: "error",
            message: `${drone.name} must keep its route and return landing inside Inclusion volume “${zone.label}”.`,
            target: { kind: "avoid", id: zone.id },
          });
          continue;
        }
        const invalid =
          zoneRoutePoints.some((point) => !pointInInclusionVolume(point, zone)) ||
          zoneRoutePoints.slice(1).some((point, index) => {
            const previous = zoneRoutePoints[index];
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
        if (zone.placement !== undefined) {
          const ready = checkPlacedExclusionReady(normalized, zone);
          let invalid = !ready.ok;
          if (!ready.ok) {
            issues.push({
              id: `inclusion-placement-${zone.id}`,
              level: "error",
              message: `Inclusion zone “${zone.label}” placement is unavailable (${ready.diagnostic.code}): ${ready.diagnostic.message}`,
              target: { kind: "avoid", id: zone.id },
            });
            continue;
          }
          const allPoints = points.every((point) => {
            const result = isPointInsidePlacedInclusion({ ...point, z: point.z ?? 0 }, zone, normalized);
            if (!result.ok) {
              issues.push({
                id: `inclusion-placement-${zone.id}`,
                level: "error",
                message: `Inclusion zone “${zone.label}” placement check failed (${result.diagnostic.code}): ${result.diagnostic.message}`,
                target: { kind: "avoid", id: zone.id },
              });
              invalid = true;
              return false;
            }
            return result.hit;
          });
          const allEdges = [...ringEdges(points)].every(({ current, next }) => {
            const result = isSegmentInsidePlacedInclusion(
              { ...current, z: current.z ?? 0 },
              { ...next, z: next.z ?? 0 },
              zone,
              normalized,
            );
            if (!result.ok) {
              issues.push({
                id: `inclusion-placement-${zone.id}`,
                level: "error",
                message: `Inclusion zone “${zone.label}” placement check failed (${result.diagnostic.code}): ${result.diagnostic.message}`,
                target: { kind: "avoid", id: zone.id },
              });
              invalid = true;
              return false;
            }
            return result.hit;
          });
          if (invalid || !allPoints || !allEdges)
            issues.push({
              id: `inclusion-area-boundary-${drone.id}-${area.id}-${zone.id}`,
              level: "error",
              message: `${drone.name} must keep scan area “${area.label}” inside Inclusion volume “${zone.label}”.`,
              target: { kind: "avoid", id: zone.id },
            });
          continue;
        }
        if (
          points.some((point) => !pointInInclusionVolume(point, zone)) ||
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
  const landingDrones = drones.length
    ? drones
    : [{ id: "primary", name: "Drone", home: normalized.spawn, land: undefined }];
  for (const drone of landingDrones) {
    const home = drone.home ?? normalized.spawn;
    for (const zone of noLandings) {
      if (!isValidRing(zone.points)) continue;
      if (pointOnOrInsideRing(home, zone.points))
        issues.push({
          id: `no-landing-takeoff-${zone.id}-${drone.id}`,
          level: "error",
          message: `${drone.name} Take-off point is inside No landing zone “${zone.label}”. Move Home outside the zone.`,
          target: { kind: "avoid", id: zone.id },
        });
      if (drone.land && pointOnOrInsideRing(drone.land, zone.points))
        issues.push({
          id: `no-landing-land-${zone.id}-${drone.id}`,
          level: "error",
          message: `${drone.name} Land point is inside No landing zone “${zone.label}”. Move Land outside the zone.`,
          target: { kind: "avoid", id: zone.id },
        });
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
      const memberships = inclusions.filter((zone) => pointInZoneFootprint(home, zone));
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
