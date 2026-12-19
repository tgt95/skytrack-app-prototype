import type { Viewer } from "cesium";
import type { StudioMission } from "@/domain/mission-model";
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
