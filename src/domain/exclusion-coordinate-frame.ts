import { enuToLngLat, missionOrigin } from "./geo-math";
import type { MissionTerrainLayer, StudioMission } from "./mission-types";
import type { SurfaceVector3 } from "./exclusion-surface-types";

/** Match the imported DEM provider, including its edge fade. Degrees in, meters out. */
export function exclusionTerrainElevation(layer: MissionTerrainLayer, longitude: number, latitude: number): number {
  const [west, south, east, north] = layer.bbox;
  if (longitude < west || longitude > east || latitude < south || latitude > north) return layer.baseElevationM;
  const last = layer.gridSize - 1;
  if (last < 1 || east <= west || north <= south) return layer.baseElevationM;
  const column = ((longitude - west) / (east - west)) * last;
  const row = ((north - latitude) / (north - south)) * last;
  const c0 = Math.min(last, Math.floor(column));
  const r0 = Math.min(last, Math.floor(row));
  const cw = column - c0;
  const rw = row - r0;
  const at = (r: number, c: number) => layer.elevationsM[r * layer.gridSize + c];
  const nw = at(r0, c0);
  const ne = at(r0, Math.min(last, c0 + 1));
  const sw = at(Math.min(last, r0 + 1), c0);
  const se = at(Math.min(last, r0 + 1), Math.min(last, c0 + 1));
  if (nw === undefined || ne === undefined || sw === undefined || se === undefined) return layer.baseElevationM;
  const relative = (nw * (1 - cw) + ne * cw) * (1 - rw) + (sw * (1 - cw) + se * cw) * rw;
  const edgeDistance = Math.min(
    (longitude - west) * 111_320 * Math.cos((latitude * Math.PI) / 180),
    (east - longitude) * 111_320 * Math.cos((latitude * Math.PI) / 180),
    (latitude - south) * 111_320,
    (north - latitude) * 111_320,
  );
  const fade = Math.max(1, layer.sourceResolutionM ?? layer.widthM / last);
  const ratio = Math.max(0, Math.min(1, edgeDistance / fade));
  return layer.baseElevationM + relative * ratio * ratio * (3 - 2 * ratio);
}

/** WGS84 geodetic height into the exact tangent frame used by the World model matrix. */
export function geodeticToSurfaceEnu(
  longitude: number,
  latitude: number,
  elevationM: number,
  origin: { lng: number; lat: number },
): SurfaceVector3 {
  const toRad = Math.PI / 180;
  const lon = origin.lng * toRad;
  const lat = origin.lat * toRad;
  const ecef = (lng: number, phi: number, height: number): SurfaceVector3 => {
    const radius = 6_378_137 / Math.sqrt(1 - 0.0066943799901413165 * Math.sin(phi) ** 2);
    return {
      x: (radius + height) * Math.cos(phi) * Math.cos(lng),
      y: (radius + height) * Math.cos(phi) * Math.sin(lng),
      z: (radius * (1 - 0.0066943799901413165) + height) * Math.sin(phi),
    };
  };
  const anchor = ecef(lon, lat, 0);
  const position = ecef(longitude * toRad, latitude * toRad, elevationM);
  const x = position.x - anchor.x;
  const y = position.y - anchor.y;
  const z = position.z - anchor.z;
  return {
    x: -Math.sin(lon) * x + Math.cos(lon) * y,
    y: -Math.sin(lat) * Math.cos(lon) * x - Math.sin(lat) * Math.sin(lon) * y + Math.cos(lat) * z,
    z: Math.cos(lat) * Math.cos(lon) * x + Math.cos(lat) * Math.sin(lon) * y + Math.sin(lat) * z,
  };
}

/** Existing Route coordinates use the scene's small-area geographic conversion and ground offset.
 * Convert through that rendered position; never compare their raw z directly with World ENU.
 * Current scene ground is imported DEM or the default ellipsoid; custom external terrain needs a resolver.
 */
export function missionPointToSurfaceEnu(
  mission: Pick<StudioMission, "origin" | "terrainLayer" | "drones" | "worldHome" | "spawn">,
  point: SurfaceVector3,
  resolveGround?: (point: { x: number; y: number }) => number,
): SurfaceVector3 {
  const origin = missionOrigin(mission);
  const geo = enuToLngLat(point.x, point.y, origin);
  const home = mission.drones?.find(
    (drone) => Number.isFinite(drone.homeElevationM) && drone.home?.x === point.x && drone.home.y === point.y,
  );
  const land = mission.drones?.find(
    (drone) => Number.isFinite(drone.landElevationM) && drone.land?.x === point.x && drone.land.y === point.y,
  );
  const linkedHome = mission.worldHome && point.x === mission.spawn.x && point.y === mission.spawn.y;
  const ground =
    resolveGround?.(point) ??
    home?.homeElevationM ??
    land?.landElevationM ??
    (linkedHome ? mission.worldHome?.groundElevationM : undefined) ??
    (mission.terrainLayer ? exclusionTerrainElevation(mission.terrainLayer, geo.lng, geo.lat) : 0);
  return geodeticToSurfaceEnu(geo.lng, geo.lat, ground + point.z, origin);
}
