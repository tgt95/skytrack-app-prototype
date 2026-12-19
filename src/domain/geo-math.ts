import {
  DEFAULT_MISSION_ORIGIN,
  getAreaFlightAltitudeM,
  type EnuPoint,
  type EnuVec,
  type GeoAttribution,
  type GeoOrigin,
  type MissionDroneColorToken,
  type MissionSequenceItem,
  type StudioMission,
} from "./mission-types";
import { getMissionDroneLandingPoint, getMissionLandingPoint } from "./mission-landing";
import {
  getMissionRoutes,
  getMissionRouteWaypoints,
  getMissionSequence,
  normalizeMissionRoutes,
} from "./mission-sequence";
import { generateAreaScan, generateAreaTraversal, isValidRing, ringEdges } from "./area-scan";

/** True for a finite latitude/longitude pair usable as a mission origin. */
export function isValidGeoOrigin(value: unknown): value is GeoOrigin {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Partial<GeoOrigin>;
  return (
    typeof candidate.lat === "number" &&
    Number.isFinite(candidate.lat) &&
    candidate.lat >= -90 &&
    candidate.lat <= 90 &&
    typeof candidate.lng === "number" &&
    Number.isFinite(candidate.lng) &&
    candidate.lng >= -180 &&
    candidate.lng <= 180 &&
    (candidate.attribution === undefined ||
      (typeof candidate.attribution === "object" &&
        candidate.attribution !== null &&
        typeof candidate.attribution.label === "string" &&
        candidate.attribution.label.trim().length > 0 &&
        typeof candidate.attribution.href === "string" &&
        isHttpsUrl(candidate.attribution.href)))
  );
}

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

/** Effective geographic origin: the mission's own anchor, or the legacy
    default when absent/invalid. Never mutates the mission. */
export function missionOrigin(mission: Pick<StudioMission, "origin">): GeoOrigin {
  return isValidGeoOrigin(mission.origin)
    ? { lat: mission.origin.lat, lng: mission.origin.lng }
    : { ...DEFAULT_MISSION_ORIGIN };
}

const DEG_PER_M_LAT = 1 / 111320;

function lonScaleForLat(lat: number): number {
  return 1 / (111320 * Math.cos((lat * Math.PI) / 180));
}

/* Small-area ENU/geographic conversion shared by the Cesium scene and the
   dormant Leaflet map. Always origin-aware; the default origin keeps legacy
   callers working. Inputs and output object shape stay unchanged. */
export function enuToLngLat(x: number, y: number, origin: GeoOrigin = missionOrigin({})): { lng: number; lat: number } {
  return { lng: origin.lng + x * lonScaleForLat(origin.lat), lat: origin.lat + y * DEG_PER_M_LAT };
}

export function lngLatToEnu(lng: number, lat: number, origin: GeoOrigin = missionOrigin({})): { x: number; y: number } {
  const scale = lonScaleForLat(origin.lat);
  return { x: (lng - origin.lng) / scale, y: (lat - origin.lat) / DEG_PER_M_LAT };
}

/** Shoelace polygon area in local ENU square meters. Returns 0 for rings with
    fewer than three points; absolute value keeps reversed rings positive. */
export function polygonAreaM2(points: { x: number; y: number }[]): number {
  if (points.length < 3) return 0;
  let twiceArea = 0;
  for (const { current, next } of ringEdges(points)) {
    twiceArea += current.x * next.y - next.x * current.y;
  }
  return Math.abs(twiceArea) / 2;
}

/** Return a copy of `mission` anchored at `origin`, preserving every local
    x/y/z coordinate unchanged. Only geodetic placement moves. */
export function withMissionOrigin(
  mission: StudioMission,
  origin: GeoOrigin,
  attribution?: GeoAttribution,
): StudioMission {
  return {
    ...mission,
    origin: {
      lat: origin.lat,
      lng: origin.lng,
      ...(attribution ? { attribution: { ...attribution } } : {}),
    },
  };
}

export function dist3(a: EnuVec, b: EnuVec): number {
  return Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
}

export interface MissionHomeDeparture {
  droneId: string;
  droneName: string;
  colorToken: MissionDroneColorToken;
  home: { x: number; y: number };
  start: EnuVec;
}

function sequenceItemStart(mission: StudioMission, item: MissionSequenceItem): EnuVec | null {
  const routes = getMissionRoutes(mission);
  if (item.type === "route") {
    const route = routes.find((candidate) => candidate.id === item.id);
    if (!route) return null;
    const first = getMissionRouteWaypoints(mission, route.id)[0];
    return first ? { x: first.x, y: first.y, z: first.z } : null;
  }

  const area = (mission.areas ?? []).find((candidate) => candidate.id === item.id);
  if (!area || !isValidRing(area.points)) return null;
  const traversal = generateAreaTraversal(area, area.scanLines ?? generateAreaScan(area));
  const firstPoint = traversal[0];
  if (!firstPoint) return null;
  const areaWaypoints = mission.waypoints
    .filter((waypoint) => waypoint.generatedByArea === area.id)
    .sort((a, b) => a.seq - b.seq);
  return {
    x: firstPoint.x,
    y: firstPoint.y,
    z: areaWaypoints[0]?.z ?? getAreaFlightAltitudeM(area, mission.takeoffAltM, mission.worldType ?? "3D"),
  };
}

/* Derived mission-geometry start: Home is a separate ground location; the
   first active Route/Area in sequence order supplies the mission start.
   Code JSON may reorder blocks without reordering its waypoint array, so never
   use array index 0 as a proxy for the first sequence item. An Area start uses
   scan altitude so the home connector meets the first rendered scan point. */
export function getMissionStart(mission: StudioMission): EnuVec {
  for (const item of getMissionSequence(mission)) {
    const start = sequenceItemStart(mission, item);
    if (start) return start;
  }
  return { x: mission.spawn.x, y: mission.spawn.y, z: mission.takeoffAltM };
}

/** First active Route/Area start assigned to a specific mission-local drone ID. */
export function getMissionStartForDrone(mission: StudioMission, droneId: string): EnuVec | null {
  const normalized = normalizeMissionRoutes(mission);
  for (const item of getMissionSequence(normalized)) {
    const ownerId =
      item.type === "route"
        ? normalized.routes?.find((route) => route.id === item.id)?.assignedDroneId
        : normalized.areas.find((area) => area.id === item.id)?.assignedDroneId;
    if (ownerId !== droneId) continue;
    const start = sequenceItemStart(normalized, item);
    if (start) return start;
  }
  return null;
}

/** One departure target per fleet member with an active assigned block, from its own Home. */
export function getMissionHomeDepartures(mission: StudioMission): MissionHomeDeparture[] {
  const normalized = normalizeMissionRoutes(mission);
  return (normalized.drones ?? []).flatMap((drone) => {
    const start = getMissionStartForDrone(normalized, drone.id);
    if (!start) return [];
    const home = drone.home ?? normalized.spawn;
    return [
      {
        droneId: drone.id,
        droneName: drone.name,
        colorToken: drone.colorToken,
        home: { x: home.x, y: home.y },
        start,
      },
    ];
  });
}

/** Return the last traversed point in the final active Route/Area block. */
export function getMissionEnd(mission: StudioMission): EnuVec | null {
  const routes = getMissionRoutes(mission);
  const sequence = getMissionSequence(mission);

  for (let index = sequence.length - 1; index >= 0; index -= 1) {
    const item = sequence[index];
    if (!item) continue;
    if (item.type === "route") {
      const routeIndex = routes.findIndex((route) => route.id === item.id);
      if (routeIndex < 0) continue;
      const route = routes[routeIndex];
      if (!route) continue;
      const routeId = route.id;
      const routeWaypoints = getMissionRouteWaypoints(mission, routeId);
      const last = routeWaypoints[routeWaypoints.length - 1];
      if (last) return { x: last.x, y: last.y, z: last.z };
      continue;
    }

    const area = mission.areas.find((candidate) => candidate.id === item.id);
    if (!area || !isValidRing(area.points)) continue;
    const scanPoints = generateAreaTraversal(area, area.scanLines ?? generateAreaScan(area));
    const point = scanPoints[scanPoints.length - 1];
    if (!point) continue;
    const areaWaypoints = mission.waypoints
      .filter((waypoint) => waypoint.generatedByArea === area.id)
      .sort((a, b) => a.seq - b.seq);
    const waypoint = areaWaypoints[areaWaypoints.length - 1];
    return {
      x: point.x,
      y: point.y,
      z: waypoint?.z ?? getAreaFlightAltitudeM(area, mission.takeoffAltM, mission.worldType ?? "3D"),
    };
  }

  return null;
}

export interface MissionHomeReturn {
  droneId: string;
  droneName: string;
  colorToken: MissionDroneColorToken;
  end: EnuVec;
  landing: EnuPoint;
  hasCustomLand: boolean;
}

function sequenceItemEnd(mission: StudioMission, item: MissionSequenceItem): EnuVec | null {
  const routes = getMissionRoutes(mission);
  if (item.type === "route") {
    const route = routes.find((candidate) => candidate.id === item.id);
    if (!route) return null;
    const routeWaypoints = getMissionRouteWaypoints(mission, route.id);
    const last = routeWaypoints[routeWaypoints.length - 1];
    return last ? { x: last.x, y: last.y, z: last.z } : null;
  }

  const area = mission.areas.find((candidate) => candidate.id === item.id);
  if (!area || !isValidRing(area.points)) return null;
  const scanPoints = generateAreaTraversal(area, area.scanLines ?? generateAreaScan(area));
  const point = scanPoints[scanPoints.length - 1];
  if (!point) return null;
  const areaWaypoints = mission.waypoints
    .filter((waypoint) => waypoint.generatedByArea === area.id)
    .sort((a, b) => a.seq - b.seq);
  const waypoint = areaWaypoints[areaWaypoints.length - 1];
  return {
    x: point.x,
    y: point.y,
    z: waypoint?.z ?? getAreaFlightAltitudeM(area, mission.takeoffAltM, mission.worldType ?? "3D"),
  };
}

/** Last active Route/Area point assigned to a specific mission-local drone ID. */
export function getMissionEndForDrone(mission: StudioMission, droneId: string): EnuVec | null {
  const normalized = normalizeMissionRoutes(mission);
  const sequence = getMissionSequence(normalized);
  for (let index = sequence.length - 1; index >= 0; index -= 1) {
    const item = sequence[index];
    if (!item) continue;
    const ownerId =
      item.type === "route"
        ? normalized.routes?.find((route) => route.id === item.id)?.assignedDroneId
        : normalized.areas.find((area) => area.id === item.id)?.assignedDroneId;
    if (ownerId !== droneId) continue;
    const end = sequenceItemEnd(normalized, item);
    if (end) return end;
  }
  return null;
}

/** One return leg per fleet member with an active assigned block, targeting Land if set or Home otherwise. */
export function getMissionHomeReturns(mission: StudioMission): MissionHomeReturn[] {
  const normalized = normalizeMissionRoutes(mission);
  return (normalized.drones ?? []).flatMap((drone) => {
    const end = getMissionEndForDrone(normalized, drone.id);
    if (!end) return [];
    const landing = getMissionDroneLandingPoint(normalized, drone.id) ?? drone.land ?? drone.home ?? normalized.spawn;
    return [
      {
        droneId: drone.id,
        droneName: drone.name,
        colorToken: drone.colorToken,
        end,
        landing: { x: landing.x, y: landing.y },
        hasCustomLand: Boolean(drone.land),
      },
    ];
  });
}

/** Home is a ground point; take-off altitude is applied by the flight path. */
export function getMissionHome(mission: StudioMission): EnuVec {
  return { x: mission.spawn.x, y: mission.spawn.y, z: 0 };
}

export function routeLengthM(mission: StudioMission): number {
  if (mission.waypoints.length === 0) return 0;
  let total = 0;
  const pts: EnuVec[] = [...mission.waypoints];
  const home = getMissionHome(mission);
  const launch = { ...home, z: mission.takeoffAltM };
  const first = pts[0];
  if (!first) return 0;
  total += dist3(home, launch) + dist3(launch, first);
  for (let i = 1; i < pts.length; i += 1) {
    const previous = pts[i - 1];
    const current = pts[i];
    if (previous && current) total += dist3(previous, current);
  }
  if (mission.returnHomeOnEnd && mission.waypoints.length > 0) {
    const last = mission.waypoints[mission.waypoints.length - 1];
    if (!last) return total;
    const landing = getMissionLandingPoint(mission) ?? mission.spawn;
    const homeAtCruise = { x: landing.x, y: landing.y, z: last.z };
    total += dist3(last, homeAtCruise) + dist3(homeAtCruise, { x: landing.x, y: landing.y, z: 0 });
  } else {
    const last = mission.waypoints[mission.waypoints.length - 1];
    if (!last) return total;
    total += Math.max(0, last.z);
  }
  return total;
}

export function actionCount(mission: StudioMission): number {
  return mission.waypoints.reduce((n, w) => n + w.actions.length, 0);
}
