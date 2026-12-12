import { isValidRing, pointOnOrInsideRing } from "./area-scan";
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

/** Use Home when it's landable; otherwise find the nearest ground point outside all No landing zones. */
export function getMissionLandingPoint(mission: StudioMission): EnuPoint | null {
  const noLandings = mission.avoids.filter((zone) => zoneKindOf(zone) === "noLanding");
  if (
    !noLandings.length ||
    noLandings.every((zone) => isValidRing(zone.points) && !pointOnOrInsideRing(mission.spawn, zone.points))
  )
    return mission.spawn;
  if (noLandings.some((zone) => !isValidRing(zone.points))) return null;

  const inclusions = mission.avoids.filter((zone) => zoneKindOf(zone) === "inclusion" && isValidRing(zone.points));
  const allowedAtGround = (candidate: EnuPoint) =>
    noLandings.every((zone) => !pointOnOrInsideRing(candidate, zone.points)) &&
    (!inclusions.length ||
      inclusions.some(
        (zone) =>
          pointOnOrInsideRing(candidate, zone.points) &&
          (zone.baseAltM ?? 0) <= 0 &&
          (zone.baseAltM ?? 0) + (zone.heightM ?? 120) >= 0,
      ));
  let nearest: { point: EnuPoint; distance: number } | null = null;
  for (const zone of noLandings) {
    for (let index = 0; index < zone.points.length; index += 1) {
      const a = zone.points[index];
      const b = zone.points[(index + 1) % zone.points.length];
      const edge = closestPoint(mission.spawn, a, b);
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
        const distance = Math.hypot(candidate.x - mission.spawn.x, candidate.y - mission.spawn.y);
        if (!nearest || distance < nearest.distance) nearest = { point: candidate, distance };
      }
    }
  }
  return nearest?.point ?? null;
}
