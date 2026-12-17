import { BASEMAPS } from "@/shared/basemaps";
import type { MissionBasemapStyle } from "@/shared/map-tiles";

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

export type ParsedWorldOriginQuery =
  | {
      kind: "coords";
      lat: number;
      lon: number;
      zoom?: number;
      source: "google-maps" | "osm" | "coordinates";
    }
  | { kind: "short-google-link" };

function validLatLon(lat: number, lon: number) {
  return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
}

function parseCoordPair(raw: string, requireDecimalOrComma = false): { lat: number; lon: number } | null {
  const cleaned = raw.trim().replace(/^loc:/i, "").replace(/^\(/, "").replace(/\)$/, "").trim();
  const match = cleaned.match(/^([+-]?\d+(?:\.\d+)?)\s*[,;\s]\s*([+-]?\d+(?:\.\d+)?)$/);
  const latRaw = match?.[1];
  const lonRaw = match?.[2];
  if (!latRaw || !lonRaw) return null;
  if (requireDecimalOrComma && !cleaned.includes(",") && !latRaw.includes(".") && !lonRaw.includes(".")) {
    return null;
  }
  const lat = Number(latRaw);
  const lon = Number(lonRaw);
  if (!validLatLon(lat, lon)) return null;
  return { lat: roundGeoCoord(lat), lon: roundGeoCoord(lon) };
}

/** Parses pasted Google Maps links, OSM links, geo URIs, or raw `lat, lon` strings into WGS84 coordinates. */
export function parseWorldOriginQuery(raw: string): ParsedWorldOriginQuery | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (/^https?:\/\/(?:maps\.app\.goo\.gl|goo\.gl\/maps)\b/i.test(trimmed)) {
    return { kind: "short-google-link" };
  }

  if (/^geo:/i.test(trimmed)) {
    const pair = parseCoordPair(trimmed.slice(4).split(/[?;]/)[0] ?? "");
    return pair ? { kind: "coords", ...pair, source: "coordinates" } : null;
  }

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const url = new URL(trimmed);
      const host = url.hostname.toLowerCase();

      if (host.includes("openstreetmap.org")) {
        const mlat = url.searchParams.get("mlat");
        const mlon = url.searchParams.get("mlon");
        if (mlat && mlon) {
          const pair = parseCoordPair(`${mlat},${mlon}`);
          if (pair) return { kind: "coords", ...pair, source: "osm" };
        }
        const hashMatch = url.hash.match(/map=(\d{1,2})\/([+-]?\d+(?:\.\d+)?)\/([+-]?\d+(?:\.\d+)?)/);
        if (hashMatch) {
          const pair = parseCoordPair(`${hashMatch[2]},${hashMatch[3]}`);
          const zoom = Number(hashMatch[1]);
          if (pair) return { kind: "coords", ...pair, zoom: Number.isFinite(zoom) ? zoom : undefined, source: "osm" };
        }
      }

      if (host.includes("google.") || url.pathname.includes("/maps")) {
        const dataPin = url.href.match(/!3d([+-]?\d+(?:\.\d+)?)!4d([+-]?\d+(?:\.\d+)?)/);
        const atMatch = url.href.match(/@([+-]?\d+(?:\.\d+)?),([+-]?\d+(?:\.\d+)?)(?:,(\d+(?:\.\d+)?)z)?/);
        const zoom = atMatch?.[3] ? Math.round(Number(atMatch[3])) : undefined;
        if (dataPin) {
          const pair = parseCoordPair(`${dataPin[1]},${dataPin[2]}`);
          if (pair) return { kind: "coords", ...pair, zoom, source: "google-maps" };
        }
        for (const param of ["q", "query", "ll", "sll", "center", "destination"]) {
          const val = url.searchParams.get(param);
          if (val) {
            const pair = parseCoordPair(val);
            if (pair) return { kind: "coords", ...pair, zoom, source: "google-maps" };
          }
        }
        if (atMatch) {
          const pair = parseCoordPair(`${atMatch[1]},${atMatch[2]}`);
          if (pair) return { kind: "coords", ...pair, zoom, source: "google-maps" };
        }
      }
    } catch {
      return null;
    }
    return null;
  }

  const direct = parseCoordPair(trimmed, true);
  return direct ? { kind: "coords", ...direct, source: "coordinates" } : null;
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
