import type { MissionMapSceneLayer, MissionTerrainLayer, StudioMission } from "./mission-types";
import { lngLatToEnu, missionOrigin } from "./geo-math";
import { restoreWorld2DOrigin } from "./world-2d-setup";

export function terrainCoverage(mission: StudioMission) {
  const layer = mission.terrainLayer;
  if (!layer?.coverageRadiusM) return null;
  const center = lngLatToEnu(layer.center.lon, layer.center.lat, missionOrigin(mission));
  const radius = layer.coverageRadiusM;
  const outside = (point: { x: number; y: number }) =>
    Math.abs(point.x - center.x) > radius || Math.abs(point.y - center.y) > radius;
  const outsideAvoid = (zone: StudioMission["avoids"][number]) => {
    if (zone.points.some(outside)) return true;
    return (
      zone.shape === "cylinder" &&
      zone.center !== undefined &&
      Number.isFinite(zone.center.x) &&
      Number.isFinite(zone.center.y) &&
      Number.isFinite(zone.radiusM) &&
      (Math.abs(zone.center.x - center.x) + (zone.radiusM as number) > radius ||
        Math.abs(zone.center.y - center.y) + (zone.radiusM as number) > radius)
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
    libraryOrigin?: unknown;
    identity?: Pick<StudioMission, "id" | "name"> &
      Partial<Pick<StudioMission, "world" | "worldType" | "worldId" | "vehicle" | "droneId">>;
  },
): StudioMission {
  const restored = {
    ...mission,
    ...(layers.identity
      ? {
          id: layers.identity.id,
          name: layers.identity.name,
          ...(layers.identity.world ? { world: layers.identity.world } : {}),
          ...(layers.identity.worldType ? { worldType: layers.identity.worldType } : {}),
          ...(layers.identity.worldId ? { worldId: layers.identity.worldId } : {}),
          ...(layers.identity.vehicle ? { vehicle: layers.identity.vehicle } : {}),
          ...(layers.identity.droneId ? { droneId: layers.identity.droneId } : {}),
        }
      : {}),
    ...(layers.terrainLayer ? { terrainLayer: layers.terrainLayer } : {}),
    ...(layers.mapSceneLayer ? { mapSceneLayer: layers.mapSceneLayer } : {}),
  };
  const center = layers.mapSceneLayer?.center ?? layers.terrainLayer?.center;
  if (restored.worldType === "2D") {
    const sceneCenter = layers.mapSceneLayer?.center ?? restored.mapSceneLayer?.center ?? null;
    const terrainCenter = layers.terrainLayer?.center ?? restored.terrainLayer?.center ?? null;
    return {
      ...restored,
      origin: restoreWorld2DOrigin(restored.origin, layers.libraryOrigin, sceneCenter, terrainCenter),
    };
  }
  return layers.preserveOrigin || !center
    ? restored
    : { ...restored, origin: { ...mission.origin, lat: center.lat, lng: center.lon } };
}
