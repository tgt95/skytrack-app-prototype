import { exclusionClearanceM, isPointBlockedByExclusion, isSegmentBlockedByExclusion } from "./avoid-detour";
import { isValidRing, pointOnOrInsideRing } from "./area-scan";
import { zoneKindOf, type AvoidZone, type StudioMission } from "./mission-types";

export interface TakeoffExclusionConflict {
  readonly zone: AvoidZone;
  readonly droneId: string;
}

export interface NoLandingConflict {
  readonly zone: AvoidZone;
  readonly droneId: string;
  readonly kind: "takeoff" | "land";
}

export function findNoLandingConflict(
  mission: StudioMission,
  zones: readonly AvoidZone[] = mission.avoids,
): NoLandingConflict | null {
  const drones = mission.drones?.length ? mission.drones : [{ id: "primary", home: mission.spawn, land: undefined }];
  for (const drone of drones) {
    const home = drone.home ?? mission.spawn;
    for (const zone of zones) {
      if (zoneKindOf(zone) !== "noLanding" || !isValidRing(zone.points)) continue;
      if (pointOnOrInsideRing(home, zone.points)) return { zone, droneId: drone.id, kind: "takeoff" };
      if (drone.land && pointOnOrInsideRing(drone.land, zone.points)) return { zone, droneId: drone.id, kind: "land" };
    }
  }
  return null;
}

/** Returns the first Exclusion that intersects a drone's ground launch or climb. */
export function findTakeoffExclusionConflict(
  mission: StudioMission,
  zones: readonly AvoidZone[] = mission.avoids,
): TakeoffExclusionConflict | null {
  const drones = mission.drones?.length
    ? mission.drones.map((drone) => ({
        id: drone.id,
        home: drone.home ?? mission.spawn,
        ground: 0,
      }))
    : [{ id: "primary", home: mission.spawn, ground: 0 }];
  for (const drone of drones) {
    const ground = { x: drone.home.x, y: drone.home.y, z: drone.ground };
    const air = { ...ground, z: Math.max(drone.ground, mission.takeoffAltM) };
    for (const zone of zones) {
      if (zoneKindOf(zone) !== "exclusion") continue;
      const takeoffClearance = Math.max(exclusionClearanceM(zone), 1.0);
      const point = isPointBlockedByExclusion(ground, zone, mission, takeoffClearance);
      const climb = isSegmentBlockedByExclusion(ground, air, zone, mission, takeoffClearance);
      if (!point.ok || point.hit || !climb.ok || climb.hit) return { zone, droneId: drone.id };
    }
  }
  return null;
}

export function avoidConflictsWithTakeoff(mission: StudioMission, zone: AvoidZone): boolean {
  return findTakeoffExclusionConflict(mission, [zone]) !== null;
}
