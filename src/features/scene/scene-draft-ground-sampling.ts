import type { Viewer } from "cesium";
import type { GeoOrigin } from "@/domain/mission-model";
import { createDraftGroundCache, type DraftGroundPoint } from "./draft-ground-cache";
import { enuToLngLat } from "./mission-scene-helpers";

type CesiumNS = typeof import("cesium");
const draftGroundCache = createDraftGroundCache();

export function clearDraftGroundCache(viewer: Viewer): void {
  draftGroundCache.clear(viewer);
}

function groundContextKey(
  surfaceKey: string,
  origin: GeoOrigin,
  worldActive: boolean,
  sampleHeightSupported: boolean,
  surfaceReady: boolean,
): string {
  return JSON.stringify([surfaceKey, origin, worldActive, sampleHeightSupported, surfaceReady]);
}

export function sampleDraftGroundHeights(
  viewer: Viewer,
  Cesium: CesiumNS,
  points: readonly DraftGroundPoint[],
  origin: GeoOrigin,
  worldActive: boolean,
  surfaceKey: string,
): (number | null)[] {
  if (!worldActive || !viewer.scene.sampleHeightSupported || points.length === 0) return points.map(() => null);

  const primitives = viewer.scene.primitives as unknown as {
    length?: number;
    get?: (index: number) => { _msSurfaceRole?: string; show?: boolean; ready?: boolean } | undefined;
  };
  const hiddenPrimitives: Array<{ primitive: { show?: boolean }; prevShow: boolean }> = [];
  let hasReadyWorldModel = false;
  for (let index = 0; index < (primitives.length ?? 0); index += 1) {
    const primitive = primitives.get?.(index);
    if (!primitive) continue;
    if (primitive._msSurfaceRole === "world") {
      if (primitive.ready !== false) hasReadyWorldModel = true;
    } else if (primitive.show !== false) {
      hiddenPrimitives.push({ primitive, prevShow: primitive.show ?? true });
    }
  }

  const sampleMissing = (missing: readonly DraftGroundPoint[]): (number | null)[] => {
    if (!hasReadyWorldModel) return missing.map(() => null);
    const prevGlobeShow = viewer.scene.globe?.show;
    try {
      for (const entry of hiddenPrimitives) entry.primitive.show = false;
      if (viewer.scene.globe) viewer.scene.globe.show = false;
      return missing.map((point) => {
        const geo = enuToLngLat(point.x, point.y, origin);
        try {
          const sampled = viewer.scene.sampleHeight(Cesium.Cartographic.fromDegrees(geo.lng, geo.lat));
          return typeof sampled === "number" && Number.isFinite(sampled) && Math.abs(sampled) < 10000 ? sampled : null;
        } catch {
          return null;
        }
      });
    } finally {
      for (const entry of hiddenPrimitives) entry.primitive.show = entry.prevShow;
      if (viewer.scene.globe && typeof prevGlobeShow === "boolean") viewer.scene.globe.show = prevGlobeShow;
    }
  };

  return draftGroundCache.sample(
    viewer,
    groundContextKey(surfaceKey, origin, worldActive, viewer.scene.sampleHeightSupported, hasReadyWorldModel),
    points,
    sampleMissing,
  );
}
