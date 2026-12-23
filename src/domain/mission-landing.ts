import { isValidRing, pointOnOrInsideRing, ringEdges } from "./area-scan";
import { zoneKindOf, type EnuPoint, type StudioMission } from "./mission-types";

const LANDING_CLEARANCE_M = 0.5;
export type MissionLandingPoint = EnuPoint;

function closestPoint(point: EnuPoint, a: EnuPoint, b: EnuPoint): EnuPoint {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  const t =
    lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSquared));
  return { x: a.x + t * dx, y: a.y + t * dy };
}

function resolveLandingPointFromAnchor(mission: StudioMission, anchor: EnuPoint, home: EnuPoint): EnuPoint | null {
  const noLandings = mission.avoids.filter((zone) => zoneKindOf(zone) === "noLanding");
  if (
    !noLandings.length ||
    noLandings.every((zone) => isValidRing(zone.points) && !pointOnOrInsideRing(anchor, zone.points))
  )
    return anchor;
  if (noLandings.some((zone) => !isValidRing(zone.points))) return null;

  // Inclusion membership is fixed from the drone's preflight Home footprint.
  // The explicit Land point is only the return anchor and must not change which
  // boxes constrain this drone.
  const inclusions = mission.avoids.filter(
    (zone) => zoneKindOf(zone) === "inclusion" && isValidRing(zone.points) && pointOnOrInsideRing(home, zone.points),
  );
  const allowedAtGround = (candidate: EnuPoint) =>
    noLandings.every((zone) => !pointOnOrInsideRing(candidate, zone.points)) &&
    inclusions.every(
      (zone) =>
        pointOnOrInsideRing(candidate, zone.points) &&
        (zone.baseAltM ?? 0) <= 0 &&
        (zone.baseAltM ?? 0) + (zone.heightM ?? 120) >= 0,
    );
  let nearest: { point: EnuPoint; distance: number } | null = null;
  for (const zone of noLandings) {
    for (const { current: a, next: b } of ringEdges(zone.points)) {
      const edge = closestPoint(anchor, a, b);
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const length = Math.hypot(dx, dy);
      if (length < 1e-8) continue;
      for (const sign of [-1, 1]) {
        const candidate = {
          x: edge.x + sign * (-dy / length) * LANDING_CLEARANCE_M,
          y: edge.y + sign * (dx / length) * LANDING_CLEARANCE_M,
        };
        if (!allowedAtGround(candidate)) continue;
        const distance = Math.hypot(candidate.x - anchor.x, candidate.y - anchor.y);
        if (!nearest || distance < nearest.distance) nearest = { point: candidate, distance };
      }
    }
  }
  return nearest?.point ?? null;
}

/** Use the designated Land point (or Home) when landable; otherwise find the nearest point outside No landing zones. */
export function getMissionLandingPoint(mission: StudioMission): EnuPoint | null {
  const drone = mission.drones?.[0];
  const anchor = drone?.land ?? drone?.home ?? mission.spawn;
  return resolveLandingPointFromAnchor(mission, anchor, drone?.home ?? mission.spawn);
}

/** Resolve the landing point for one mission drone (explicit Land -> Home -> mission.spawn), respecting No landing zones. */
export function getMissionDroneLandingPoint(mission: StudioMission, droneId?: string | null): EnuPoint | null {
  const drone = droneId ? mission.drones?.find((entry) => entry.id === droneId) : mission.drones?.[0];
  const anchor = drone?.land ?? drone?.home ?? mission.spawn;
  return resolveLandingPointFromAnchor(mission, anchor, drone?.home ?? mission.spawn);
}
