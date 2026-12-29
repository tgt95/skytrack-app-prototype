import type { MissionMapSceneLayer, MissionTerrainLayer, StudioMission } from "./mission-types";
import { lngLatToEnu, missionOrigin } from "./geo-math";

export function terrainCoverage(mission: StudioMission) {
  const layer = mission.terrainLayer;
  if (!layer?.coverageRadiusM) return null;
  const center = lngLatToEnu(layer.center.lon, layer.center.lat, missionOrigin(mission));
  const radius = layer.coverageRadiusM;
  const outside = (point: { x: number; y: number }) => Math.hypot(point.x - center.x, point.y - center.y) > radius;
  const outsideAvoid = (zone: StudioMission["avoids"][number]) => {
    if (zone.points.some(outside)) return true;
    return (
      zone.shape === "cylinder" &&
      zone.center !== undefined &&
      Number.isFinite(zone.center.x) &&
      Number.isFinite(zone.center.y) &&
      Number.isFinite(zone.radiusM) &&
      Math.hypot(zone.center.x - center.x, zone.center.y - center.y) + (zone.radiusM as number) > radius
    );
  };
  return {
    center,
    radius,
    exceeded:
      mission.waypoints.some(outside) ||
      mission.areas.some((area) => area.points.some(outside) || area.scanLines?.some((line) => line.some(outside))) ||
      (mission.avoids ?? []).some(outsideAvoid),
  };
}

/** Attach restored map layers while keeping a saved coverage mission's frame. */
export function restoreMissionWorldLayers(
  mission: StudioMission,
  layers: {
    terrainLayer?: MissionTerrainLayer;
    mapSceneLayer?: MissionMapSceneLayer;
    preserveOrigin: boolean;
  },
): StudioMission {
  const restored = {
    ...mission,
    ...(layers.terrainLayer ? { terrainLayer: layers.terrainLayer } : {}),
    ...(layers.mapSceneLayer ? { mapSceneLayer: layers.mapSceneLayer } : {}),
  };
  const center = layers.mapSceneLayer?.center ?? layers.terrainLayer?.center;
  return layers.preserveOrigin || !center
    ? restored
    : { ...restored, origin: { ...mission.origin, lat: center.lat, lng: center.lon } };
}
