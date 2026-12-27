import miniProV6Url from "@/assets/drones/models/mini-pro-v6.glb?url";
import matrice4SeriesUrl from "@/assets/drones/models/dji-matrice-4-series.glb?url";
import djiAir2sUrl from "@/assets/drones/models/dji-air-2s.glb?url";
import djiMatriceT300Url from "@/assets/drones/models/dji-matrice-t300.glb?url";
import miniProV6ThumbnailUrl from "@/assets/drones/mini-pro-v6-thumb-isolated.png?url";
import matrice4SeriesThumbnailUrl from "@/assets/drones/dji-matrice-4-series-thumb-isolated.png?url";
import djiAir2sThumbnailUrl from "@/assets/drones/dji-air-2s-thumb-isolated.png?url";
import djiMatriceT300ThumbnailUrl from "@/assets/drones/dji-matrice-t300-thumb-isolated.png?url";
import fallbackFpvDroneUrl from "@/assets/mission-fpv-drone.glb?url";
import type { WorkspaceDroneProfile } from "./drone-store-types";

export interface BundledDroneAsset {
  id: string;
  droneId: string;
  fileName: string;
  url: string;
  thumbnailUrl: string;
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
    thumbnailUrl: miniProV6ThumbnailUrl,
    defaultRotationDegrees: 0,
    scale: 1,
  },
  {
    id: "bundled-drone-matrice-4-series",
    droneId: "matrice-4e",
    fileName: "dji-matrice-4-series.glb",
    url: matrice4SeriesUrl,
    thumbnailUrl: matrice4SeriesThumbnailUrl,
    defaultRotationDegrees: 0,
    scale: 1,
  },
  {
    id: "bundled-drone-dji-air-2s",
    droneId: "dji-air-2s",
    fileName: "dji-air-2s.glb",
    url: djiAir2sUrl,
    thumbnailUrl: djiAir2sThumbnailUrl,
    defaultRotationDegrees: 0,
    scale: 1,
  },
  {
    id: "bundled-drone-dji-matrice-t300",
    droneId: "dji-matrice-t300",
    fileName: "dji-matrice-t300.glb",
    url: djiMatriceT300Url,
    thumbnailUrl: djiMatriceT300ThumbnailUrl,
    defaultRotationDegrees: 0,
    scale: 1,
  },
];

const assetsById = new Map(BUNDLED_DRONE_ASSETS.map((asset) => [asset.id, asset]));
const assetsByDroneId = new Map(BUNDLED_DRONE_ASSETS.map((asset) => [asset.droneId, asset]));
const thumbnailByDisplayName = new Map<string, string>([
  ["Mini-Pro", miniProV6ThumbnailUrl],
  ["DJI Matrice 4 Series", matrice4SeriesThumbnailUrl],
  ["DJI Air 2S", djiAir2sThumbnailUrl],
  ["DJI Matrice T300", djiMatriceT300ThumbnailUrl],
]);

export function bundledDroneAssetById(id: string): BundledDroneAsset | undefined {
  return assetsById.get(id);
}

export function bundledDroneAssetForDroneId(droneId: string): BundledDroneAsset | undefined {
  return assetsByDroneId.get(droneId);
}

export function isBundledDroneAssetId(id: string): boolean {
  return assetsById.has(id);
}

export function resolveDroneProfileThumbnail(
  profile: Pick<
    WorkspaceDroneProfile,
    "id" | "name" | "appearanceMode" | "appearanceGlbAssetId" | "appearanceGlbThumbnailDataUrl" | "thumbnailDataUrl"
  >,
): string | undefined {
  const bundledFallback =
    bundledDroneAssetForDroneId(profile.id)?.thumbnailUrl ?? thumbnailByDisplayName.get(profile.name);
  if (profile.appearanceMode === "generated-8-bit") {
    return bundledFallback ? undefined : profile.thumbnailDataUrl;
  }
  if (profile.appearanceGlbThumbnailDataUrl) {
    return profile.appearanceGlbThumbnailDataUrl;
  }
  const bundledByAssetId = profile.appearanceGlbAssetId
    ? bundledDroneAssetById(profile.appearanceGlbAssetId)?.thumbnailUrl
    : undefined;
  if (bundledByAssetId) {
    return bundledByAssetId;
  }
  if (!profile.appearanceGlbAssetId && bundledFallback) {
    return bundledFallback;
  }
  return profile.thumbnailDataUrl;
}
