import type { Viewer } from "cesium";
import type { MissionArea, StudioMission, Waypoint } from "@/domain/mission-model";
import { enuToLngLat } from "./mission-scene-helpers";
import { sampleMissionTerrainElevation } from "./mapspace-terrain-provider";

type CesiumNS = typeof import("cesium");

/** Resolve the scene's ground elevation from the imported DEM or active globe. */
export function missionGroundElevation(
  viewer: Viewer,
  Cesium: CesiumNS,
  mission: StudioMission,
  origin: { lat: number; lng: number },
  point: { x: number; y: number },
): number {
  const snappedDroneHome = mission.drones?.find(
    (drone) =>
      drone.home &&
      typeof drone.homeElevationM === "number" &&
      Number.isFinite(drone.homeElevationM) &&
      point.x === drone.home.x &&
      point.y === drone.home.y,
  );
  if (snappedDroneHome?.homeElevationM !== undefined) {
    return snappedDroneHome.homeElevationM;
  }
  const snappedDroneLand = mission.drones?.find(
    (drone) =>
      drone.land &&
      typeof drone.landElevationM === "number" &&
      Number.isFinite(drone.landElevationM) &&
      point.x === drone.land.x &&
      point.y === drone.land.y,
  );
  if (snappedDroneLand?.landElevationM !== undefined) {
    return snappedDroneLand.landElevationM;
  }
  if (mission.worldHome && point.x === mission.spawn.x && point.y === mission.spawn.y) {
    return mission.worldHome.groundElevationM;
  }
  const geo = enuToLngLat(point.x, point.y, origin);
  const sampled = mission.terrainLayer
    ? sampleMissionTerrainElevation(Cesium, mission.terrainLayer, geo.lng, geo.lat)
    : viewer.scene.globe.getHeight(Cesium.Cartographic.fromDegrees(geo.lng, geo.lat));
  return sampled != null && Number.isFinite(sampled) ? sampled : 0;
}

/** Convert a mission-relative altitude (AGL/ground offset) to Cesium height. */
export function missionRenderedHeight(
  viewer: Viewer,
  Cesium: CesiumNS,
  mission: StudioMission,
  origin: { lat: number; lng: number },
  point: { x: number; y: number; z: number },
): number {
  return missionGroundElevation(viewer, Cesium, mission, origin, point) + point.z;
}

/** Resolve a flat Area's shared terrain reference, or null when terrain awareness is enabled. */
export function missionAreaReferenceGroundElevation(
  viewer: Viewer,
  Cesium: CesiumNS,
  mission: StudioMission,
  origin: { lat: number; lng: number },
  area: MissionArea,
): number | null {
  if (area.reconnaissance?.terrainAwareness === true) return null;
  const points = [...area.points, ...(area.center ? [area.center] : []), ...(area.scanLines?.flat() ?? [])];
  if (area.points.length > 0) {
    points.push({
      x: area.points.reduce((sum, point) => sum + point.x, 0) / area.points.length,
      y: area.points.reduce((sum, point) => sum + point.y, 0) / area.points.length,
    });
  }
  const unique = new Map<string, { x: number; y: number }>();
  for (const point of points) {
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
    unique.set(`${point.x},${point.y}`, point);
  }
  let maxGround: number | null = null;
  for (const point of unique.values()) {
    const ground = missionGroundElevation(viewer, Cesium, mission, origin, point);
    if (Number.isFinite(ground)) maxGround = maxGround === null ? ground : Math.max(maxGround, ground);
  }
  return maxGround ?? 0;
}

/** Convert an Area-relative altitude using its shared flat plane when enabled. */
export function missionAreaRenderedHeight(
  viewer: Viewer,
  Cesium: CesiumNS,
  mission: StudioMission,
  origin: { lat: number; lng: number },
  area: MissionArea,
  point: { x: number; y: number; z: number },
): number {
  return (
    (missionAreaReferenceGroundElevation(viewer, Cesium, mission, origin, area) ??
      missionGroundElevation(viewer, Cesium, mission, origin, point)) + point.z
  );
}

/** Resolve waypoint ground from its owning Area when it is generated there. */
export function missionWaypointGroundElevation(
  viewer: Viewer,
  Cesium: CesiumNS,
  mission: StudioMission,
  origin: { lat: number; lng: number },
  waypoint: Pick<Waypoint, "x" | "y" | "generatedByArea">,
): number {
  const area = waypoint.generatedByArea
    ? mission.areas.find((candidate) => candidate.id === waypoint.generatedByArea)
    : undefined;
  return area
    ? (missionAreaReferenceGroundElevation(viewer, Cesium, mission, origin, area) ??
        missionGroundElevation(viewer, Cesium, mission, origin, waypoint))
    : missionGroundElevation(viewer, Cesium, mission, origin, waypoint);
}

export function missionWaypointRenderedHeight(
  viewer: Viewer,
  Cesium: CesiumNS,
  mission: StudioMission,
  origin: { lat: number; lng: number },
  waypoint: Pick<Waypoint, "x" | "y" | "z" | "generatedByArea">,
): number {
  return missionWaypointGroundElevation(viewer, Cesium, mission, origin, waypoint) + waypoint.z;
}
