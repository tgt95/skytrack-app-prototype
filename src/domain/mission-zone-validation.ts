import { findTakeoffExclusionConflict } from "./exclusion-takeoff";
import { getMissionDroneLandingPoint } from "./mission-landing";
import { getMissionEndForDrone, getMissionStart } from "./geo-math";
import { isValidRing, pointInRing, polylineIntersectsRing } from "./area-scan";
import {
  avoidBaseM,
  avoidTopM,
  checkPlacedExclusionReady,
  exclusionClearanceM,
  isAuthoredWaypoint,
  isPointBlockedByExclusion,
  isSegmentBlockedByExclusion,
} from "./avoid-detour";
import { validateInclusionAndNoLandingZones } from "./inclusion-zone-validation";
import { getMissionRouteWaypoints, getMissionSequence, normalizeMissionRoutes } from "./mission-sequence";
import { zoneKindOf, type StudioMission, type ValidationIssue } from "./mission-types";

export function validateZoneRules(mission: StudioMission): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const normalized = normalizeMissionRoutes(mission);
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
      continue;
    }
    if (kind === "noLanding") {
      continue;
    }
    if (zone.placement !== undefined) {
      const ready = checkPlacedExclusionReady(normalized, zone);
      if (!ready.ok) {
        issues.push({
          id: `avoid-placement-${zone.id}`,
          level: "error",
          message: `Exclusion zone “${zone.label}” placement is unavailable (${ready.diagnostic.code}): ${ready.diagnostic.message}`,
          target: { kind: "avoid", id: zone.id },
        });
        continue;
      }
      const takeoffConflict = findTakeoffExclusionConflict(normalized, [zone]);
      if (takeoffConflict) {
        issues.push({
          id: `avoid-takeoff-${zone.id}-${takeoffConflict.droneId}`,
          level: "error",
          message: `Take-off or climb for ${takeoffConflict.droneId} intersects Exclusion volume “${zone.label}”. Move Take-off or resize the zone.`,
          target: { kind: "avoid", id: zone.id },
        });
      }
      const clearanceM = exclusionClearanceM(zone);
      let insideBlocked = false;
      let queryFailed = false;
      for (const wp of normalized.waypoints) {
        if (!isAuthoredWaypoint(wp)) continue;
        const pointResult = isPointBlockedByExclusion(wp, zone, normalized);
        if (!pointResult.ok) {
          issues.push({
            id: `avoid-placement-${zone.id}`,
            level: "error",
            message: `Exclusion zone “${zone.label}” placement check failed (${pointResult.diagnostic.code}): ${pointResult.diagnostic.message}`,
            target: { kind: "avoid", id: zone.id },
          });
          queryFailed = true;
          break;
        }
        if (!pointResult.hit) continue;
        issues.push({
          id: `avoid-inside-${zone.id}-${wp.id}`,
          level: "error",
          message: `Waypoint ${wp.seq} is inside Exclusion volume “${zone.label}”${clearanceM > 0 ? ` or its ${clearanceM.toFixed(1)} m clearance` : ""}. Move it outside the volume. Authored route preserved.`,
          target: { kind: "waypoint", id: wp.id },
        });
        insideBlocked = true;
      }
      if (queryFailed) continue;
      if (!insideBlocked) {
        let crossesVolume = false;
        for (const waypoints of activeBlockWaypoints) {
          for (const point of waypoints) {
            const pointResult = isPointBlockedByExclusion(point, zone, normalized);
            if (!pointResult.ok) {
              issues.push({
                id: `avoid-placement-${zone.id}`,
                level: "error",
                message: `Exclusion zone “${zone.label}” placement check failed (${pointResult.diagnostic.code}): ${pointResult.diagnostic.message}`,
                target: { kind: "avoid", id: zone.id },
              });
              queryFailed = true;
              break;
            }
            if (pointResult.hit) {
              crossesVolume = true;
              break;
            }
          }
          if (queryFailed || crossesVolume) break;
          for (let index = 1; index < waypoints.length; index += 1) {
            const previous = waypoints[index - 1];
            const point = waypoints[index];
            if (!previous || !point) continue;
            const segResult = isSegmentBlockedByExclusion(previous, point, zone, normalized);
            if (!segResult.ok) {
              issues.push({
                id: `avoid-placement-${zone.id}`,
                level: "error",
                message: `Exclusion zone “${zone.label}” placement check failed (${segResult.diagnostic.code}): ${segResult.diagnostic.message}`,
                target: { kind: "avoid", id: zone.id },
              });
              queryFailed = true;
              break;
            }
            if (segResult.hit) {
              crossesVolume = true;
              break;
            }
          }
          if (queryFailed || crossesVolume) break;
        }
        if (queryFailed) continue;
        if (crossesVolume) {
          issues.push({
            id: `avoid-x-${zone.id}`,
            level: "error",
            message: `Route enters Exclusion volume “${zone.label}” or its ${clearanceM.toFixed(1)} m clearance. Move route or resize zone.`,
            target: { kind: "avoid", id: zone.id },
          });
        }
      }
      continue;
    }
    const start = getMissionStart(normalized);
    for (const drone of drones) {
      const home = drone.home ?? normalized.spawn;
      const departureBlocked = isSegmentBlockedByExclusion(
        { ...home, z: Math.max(0, normalized.takeoffAltM) },
        start,
        zone,
        normalized,
      );
      if (departureBlocked.ok && departureBlocked.hit)
        issues.push({
          id: `avoid-departure-${zone.id}-${drone.id}`,
          level: "error",
          message: `Take-off-to-start leg for ${drone.name} crosses Exclusion volume “${zone.label}”.`,
          target: { kind: "avoid", id: zone.id },
        });
      if (normalized.returnHomeOnEnd) {
        const end = getMissionEndForDrone(normalized, drone.id);
        if (!end) continue;
        const landing = getMissionDroneLandingPoint(normalized, drone.id) ?? home;
        const returnBlocked = isSegmentBlockedByExclusion(end, { ...landing, z: 0 }, zone, normalized);
        if (returnBlocked.ok && returnBlocked.hit)
          issues.push({
            id: `avoid-return-${zone.id}-${drone.id}`,
            level: "error",
            message: `Return Home leg for ${drone.name} crosses Exclusion volume “${zone.label}”.`,
            target: { kind: "avoid", id: zone.id },
          });
      }
    }
    const takeoffConflict = findTakeoffExclusionConflict(normalized, [zone]);
    if (takeoffConflict) {
      issues.push({
        id: `avoid-takeoff-${zone.id}-${takeoffConflict.droneId}`,
        level: "error",
        message: `Take-off or climb for ${takeoffConflict.droneId} intersects Exclusion volume “${zone.label}”. Move Take-off or resize the zone.`,
        target: { kind: "avoid", id: zone.id },
      });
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
  issues.push(...validateInclusionAndNoLandingZones(normalized));
  return issues;
}
