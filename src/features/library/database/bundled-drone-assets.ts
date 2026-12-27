import miniProV6Url from "@/assets/drones/models/mini-pro-v6.glb?url";
import matrice4SeriesUrl from "@/assets/drones/models/dji-matrice-4-series.glb?url";
import djiAir2sUrl from "@/assets/drones/models/dji-air-2s.glb?url";
import djiMatriceT300Url from "@/assets/drones/models/dji-matrice-t300.glb?url";
import fallbackFpvDroneUrl from "@/assets/mission-fpv-drone.glb?url";

export interface BundledDroneAsset {
  id: string;
  droneId: string;
  fileName: string;
  url: string;
  /** Default glTF front azimuth in degrees (`0` = +X forward, Y-up). */
  defaultRotationDegrees: number;
  scale: number;
}

export const FALLBACK_FPV_DRONE_URL = fallbackFpvDroneUrl;

export const BUNDLED_DRONE_ASSETS: readonly BundledDroneAsset[] = [
  {
    id: "bundled-drone-mini-pro-v6",
    droneId: "mini-pro-v6",
    fileName: "mini-pro-v6.glb",
    url: miniProV6Url,
    defaultRotationDegrees: 0,
    scale: 1,
  },
  {
    id: "bundled-drone-matrice-4-series",
    droneId: "matrice-4e",
    fileName: "dji-matrice-4-series.glb",
    url: matrice4SeriesUrl,
    defaultRotationDegrees: 0,
    scale: 1,
  },
  {
    id: "bundled-drone-dji-air-2s",
    droneId: "dji-air-2s",
    fileName: "dji-air-2s.glb",
    url: djiAir2sUrl,
    defaultRotationDegrees: 0,
    scale: 1,
  },
  {
    id: "bundled-drone-dji-matrice-t300",
    droneId: "dji-matrice-t300",
    fileName: "dji-matrice-t300.glb",
    url: djiMatriceT300Url,
    defaultRotationDegrees: 0,
    scale: 1,
  },
];

const assetsById = new Map(BUNDLED_DRONE_ASSETS.map((asset) => [asset.id, asset]));
const assetsByDroneId = new Map(BUNDLED_DRONE_ASSETS.map((asset) => [asset.droneId, asset]));

export function bundledDroneAssetById(id: string): BundledDroneAsset | undefined {
  return assetsById.get(id);
}

export function bundledDroneAssetForDroneId(droneId: string): BundledDroneAsset | undefined {
  return assetsByDroneId.get(droneId);
}

export function isBundledDroneAssetId(id: string): boolean {
  return assetsById.has(id);
}
