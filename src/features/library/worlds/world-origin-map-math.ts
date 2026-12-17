import { BASEMAPS, type MissionBasemapStyle } from "@/features/scene/basemaps";

export const TILE_SIZE = 256;

export function clampLat(lat: number) {
  return Math.max(-85.05112878, Math.min(85.05112878, lat));
}

export function wrapLon(lon: number) {
  return ((((lon + 180) % 360) + 360) % 360) - 180;
}

export function lonToWorldX(lon: number, zoom: number) {
  return ((wrapLon(lon) + 180) / 360) * TILE_SIZE * 2 ** zoom;
}

export function latToWorldY(lat: number, zoom: number) {
  const rad = (clampLat(lat) * Math.PI) / 180;
  return ((1 - Math.asinh(Math.tan(rad)) / Math.PI) / 2) * TILE_SIZE * 2 ** zoom;
}

export function worldXToLon(wx: number, zoom: number) {
  return wrapLon((wx / (TILE_SIZE * 2 ** zoom)) * 360 - 180);
}

export function worldYToLat(wy: number, zoom: number) {
  const n = Math.PI * (1 - (2 * wy) / (TILE_SIZE * 2 ** zoom));
  return clampLat((Math.atan(Math.sinh(n)) * 180) / Math.PI);
}

export function roundGeoCoord(value: number) {
  return Number(value.toFixed(6));
}

export function buildVisibleOsmTiles(
  center: { lat: number; lon: number },
  zoom: number,
  width: number,
  height: number,
  basemapStyle: MissionBasemapStyle = "basic",
) {
  const basemap = BASEMAPS[basemapStyle];
  const worldTiles = 2 ** zoom;
  const centerWx = lonToWorldX(center.lon, zoom);
  const centerWy = latToWorldY(center.lat, zoom);
  const halfW = width / 2;
  const halfH = height / 2;
  const minTx = Math.floor((centerWx - halfW) / TILE_SIZE);
  const maxTx = Math.floor((centerWx + halfW) / TILE_SIZE);
  const minTy = Math.max(0, Math.floor((centerWy - halfH) / TILE_SIZE));
  const maxTy = Math.min(worldTiles - 1, Math.floor((centerWy + halfH) / TILE_SIZE));

  const tiles: { key: string; url: string; left: number; top: number }[] = [];
  for (let ty = minTy; ty <= maxTy; ty += 1) {
    for (let tx = minTx; tx <= maxTx; tx += 1) {
      const wrappedX = ((tx % worldTiles) + worldTiles) % worldTiles;
      tiles.push({
        key: `${basemapStyle}-${zoom}-${tx}-${ty}`,
        url: basemap.url.replace("{z}", String(zoom)).replace("{x}", String(wrappedX)).replace("{y}", String(ty)),
        left: tx * TILE_SIZE - centerWx + halfW,
        top: ty * TILE_SIZE - centerWy + halfH,
      });
    }
  }
  return { tiles, centerWx, centerWy, halfW, halfH };
}
