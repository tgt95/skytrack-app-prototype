import { getAreaFlightAltitudeM, type StudioMission } from "./mission-types";
import { getMissionRoutes } from "./mission-sequence";
import { regenerateAreaWaypoints, refreshAvoidDetours } from "./mission-generation";
import { placementInputKey } from "./exclusion-placement-record";

export interface MissionMoveTarget {
  readonly kind: "route" | "area" | "avoid" | "inclusion" | "noLanding";
  readonly id: string;
}

export const isMoveZoneTargetKind = (kind: MissionMoveTarget["kind"]): kind is "avoid" | "inclusion" | "noLanding" =>
  kind === "avoid" || kind === "inclusion" || kind === "noLanding";

type XY = { x: number; y: number };
const roundTenth = (value: number) => Math.round(value * 10) / 10;
const clampAxis = (points: readonly XY[], axis: "x" | "y", delta: number) => {
  const values = points.map((point) => point[axis]);
  const low = Math.ceil((-2000 - Math.min(...values)) * 10 - 1e-8) / 10;
  const high = Math.floor((2000 - Math.max(...values)) * 10 + 1e-8) / 10;
  return low <= high ? Math.max(low, Math.min(high, delta)) : 0;
};
const average = (points: readonly XY[]): XY | null =>
  points.length
    ? {
        x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
        y: points.reduce((sum, point) => sum + point.y, 0) / points.length,
      }
    : null;

export function resolveMoveTargetLabel(mission: StudioMission, target: MissionMoveTarget): string {
  if (target.kind === "route")
    return getMissionRoutes(mission).find((route) => route.id === target.id)?.label ?? "Route";
  if (target.kind === "area") return mission.areas.find((area) => area.id === target.id)?.label ?? "Area";
  if (isMoveZoneTargetKind(target.kind)) {
    const fallback =
      target.kind === "inclusion" ? "Inclusion zone" : target.kind === "noLanding" ? "No landing zone" : "Avoid zone";
    return mission.avoids.find((zone) => zone.id === target.id)?.label ?? fallback;
  }
  return "Target";
}

export function resolveMoveTargetCenter(mission: StudioMission, target: MissionMoveTarget): XY | null {
  if (target.kind === "route") {
    const routes = getMissionRoutes(mission);
    const points = mission.waypoints.filter(
      (waypoint) =>
        !waypoint.generatedByArea &&
        !waypoint.generatedByAvoid &&
        (waypoint.routeId === target.id || (!waypoint.routeId && target.id === routes[0]?.id)),
    );
    return average(points) ?? { x: mission.spawn.x, y: mission.spawn.y };
  }
  const zone =
    target.kind === "area"
      ? mission.areas.find((item) => item.id === target.id)
      : isMoveZoneTargetKind(target.kind)
        ? mission.avoids.find((item) => item.id === target.id)
        : undefined;
  if (!zone) return null;
  return zone.shape === "cylinder" && zone.center ? { x: zone.center.x, y: zone.center.y } : average(zone.points);
}

export function resolveMoveReferenceAltitude(mission: StudioMission, target: MissionMoveTarget): number {
  if (target.kind === "route") {
    const routes = getMissionRoutes(mission);
    const waypoint = mission.waypoints.find(
      (item) =>
        !item.generatedByArea &&
        !item.generatedByAvoid &&
        (item.routeId === target.id || (!item.routeId && target.id === routes[0]?.id)),
    );
    return waypoint?.z ?? mission.takeoffAltM;
  }
  if (target.kind === "area") {
    const area = mission.areas.find((item) => item.id === target.id);
    return area ? getAreaFlightAltitudeM(area, mission.takeoffAltM, mission.worldType ?? "3D") : mission.takeoffAltM;
  }
  if (isMoveZoneTargetKind(target.kind)) {
    const zone = mission.avoids.find((item) => item.id === target.id);
    return zone?.placement?.resolved?.bottomZ ?? zone?.baseAltM ?? 0;
  }
  return mission.takeoffAltM;
}

export function clampMoveDelta(
  points: readonly XY[],
  dx: number,
  dy: number,
  worldType: "2D" | "3D" = "3D",
): { dx: number; dy: number } {
  let x = roundTenth(dx);
  let y = roundTenth(dy);
  if (worldType !== "3D" || points.length === 0) return { dx: x, dy: y };
  x = clampAxis(points, "x", x);
  y = clampAxis(points, "y", y);
  return { dx: roundTenth(x), dy: roundTenth(y) };
}

export function translateMissionTargetXY(
  mission: StudioMission,
  target: MissionMoveTarget,
  dx: number,
  dy: number,
  options?: { skipRoutingRefresh?: boolean },
): StudioMission {
  const targetPoints =
    target.kind === "route"
      ? mission.waypoints.filter(
          (point) =>
            !point.generatedByArea &&
            !point.generatedByAvoid &&
            (point.routeId === target.id || (!point.routeId && target.id === getMissionRoutes(mission)[0]?.id)),
        )
      : target.kind === "area"
        ? (mission.areas.find((area) => area.id === target.id)?.points ?? [])
        : isMoveZoneTargetKind(target.kind)
          ? (mission.avoids.find((zone) => zone.id === target.id)?.points ?? [])
          : [];
  const delta = clampMoveDelta(targetPoints, dx, dy, mission.worldType ?? "3D");
  if (delta.dx === 0 && delta.dy === 0) return mission;
  const shift = (point: XY) => ({ x: roundTenth(point.x + delta.dx), y: roundTenth(point.y + delta.dy) });
  let next: StudioMission;
  if (target.kind === "route") {
    next = {
      ...mission,
      waypoints: mission.waypoints.map((waypoint) =>
        !waypoint.generatedByArea &&
        !waypoint.generatedByAvoid &&
        (waypoint.routeId === target.id || (!waypoint.routeId && target.id === getMissionRoutes(mission)[0]?.id))
          ? { ...waypoint, ...shift(waypoint) }
          : waypoint,
      ),
    };
  } else if (target.kind === "area") {
    next = {
      ...mission,
      areas: mission.areas.map((area) =>
        area.id === target.id
          ? {
              ...area,
              points: area.points.map(shift),
              ...(area.shape === "cylinder" && area.center ? { center: shift(area.center) } : {}),
            }
          : area,
      ),
    };
    if (!options?.skipRoutingRefresh) next = regenerateAreaWaypoints(next);
  } else if (isMoveZoneTargetKind(target.kind)) {
    next = {
      ...mission,
      avoids: mission.avoids.map((zone) => {
        if (zone.id !== target.id) return zone;
        const shiftedPlacement = zone.placement
          ? {
              ...zone.placement,
              anchors: zone.placement.anchors.map((anchor) => ({
                ...anchor,
                position: { ...anchor.position, ...shift(anchor.position) },
              })),
              ...(zone.placement.resolved
                ? {
                    resolved: {
                      ...zone.placement.resolved,
                      mesh: {
                        ...zone.placement.resolved.mesh,
                        vertices: zone.placement.resolved.mesh.vertices.map((vertex) => ({
                          ...vertex,
                          ...shift(vertex),
                        })),
                      },
                    },
                  }
                : {}),
            }
          : undefined;
        const moved = {
          ...zone,
          points: zone.points.map(shift),
          ...(zone.shape === "cylinder" && zone.center ? { center: shift(zone.center) } : {}),
          ...(shiftedPlacement ? { placement: shiftedPlacement } : {}),
        };
        return moved.placement?.resolved
          ? {
              ...moved,
              placement: {
                ...moved.placement,
                resolved: { ...moved.placement.resolved, key: placementInputKey(moved, moved.placement) },
              },
            }
          : moved;
      }),
    };
  } else return mission;
  return options?.skipRoutingRefresh ? next : refreshAvoidDetours(next, mission);
}
