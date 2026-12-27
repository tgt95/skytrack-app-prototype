import type { Viewer } from "cesium";
import type { GeoOrigin, StudioMission } from "@/domain/mission-model";
import { enuToLngLat } from "./mission-scene-helpers";
import { missionGroundElevation } from "./mission-ground-elevation";

type CesiumNS = typeof import("cesium");

interface GeneratedAreaWaypoint {
  id: string;
  x: number;
  y: number;
  z: number;
}

interface AreaWaypointGroundGuidesInput {
  viewer: Viewer;
  Cesium: CesiumNS;
  mission: StudioMission;
  origin: GeoOrigin;
  area: StudioMission["areas"][number];
  worldModelActive: boolean;
  renderedHeight: (point: { x: number; y: number; z: number }) => number;
}

/** Adds one committed vertical surface reference for each generated Area waypoint. */
export function addAreaWaypointGroundGuides({
  viewer,
  Cesium,
  mission,
  origin,
  area,
  worldModelActive,
  renderedHeight,
}: AreaWaypointGroundGuidesInput): void {
  const waypoints = mission.waypoints
    .filter((waypoint) => waypoint.generatedByArea === area.id)
    .sort((a, b) => a.seq - b.seq);
  if (waypoints.length === 0) return;
  const color = Cesium.Color.WHITE.withAlpha(0.68);
  const occludedMaterial = new Cesium.PolylineDashMaterialProperty({
    color: Cesium.Color.WHITE.withAlpha(0.25),
    dashLength: 10,
  });
  const worldHeights = sampleWorldHeights(viewer, Cesium, origin, waypoints, worldModelActive);
  for (const [index, waypoint] of waypoints.entries()) {
    if (![waypoint.x, waypoint.y, waypoint.z].every(Number.isFinite)) continue;
    const top = renderedHeight(waypoint);
    if (!Number.isFinite(top)) continue;
    let surface = worldHeights[index];
    if (surface === null || surface === undefined) {
      try {
        surface = missionGroundElevation(viewer, Cesium, mission, origin, waypoint);
      } catch {
        surface = 0;
      }
    }
    if (!Number.isFinite(surface)) surface = 0;
    // Keep the endpoint at the rendered waypoint and never draw a segment
    // above it when terrain is higher than its altitude.
    const bottom = Math.min(top, surface);
    const geo = enuToLngLat(waypoint.x, waypoint.y, origin);
    if (![geo.lng, geo.lat, bottom].every(Number.isFinite)) continue;
    viewer.entities.add({
      id: `ms-area-ground-guide-${area.id}-${waypoint.id}`,
      polyline: {
        positions: Cesium.Cartesian3.fromDegreesArrayHeights([geo.lng, geo.lat, top, geo.lng, geo.lat, bottom]),
        width: 1,
        material: color,
        depthFailMaterial: occludedMaterial,
        arcType: Cesium.ArcType.NONE,
      },
    });
    viewer.entities.add({
      id: `ms-area-ground-guide-point-${area.id}-${waypoint.id}`,
      position: Cesium.Cartesian3.fromDegrees(geo.lng, geo.lat, bottom + 0.04),
      point: {
        pixelSize: 4,
        color: Cesium.Color.WHITE.withAlpha(0.48),
        outlineColor: Cesium.Color.BLACK.withAlpha(0.38),
        outlineWidth: 1,
      },
    });
  }
}

function sampleWorldHeights(
  viewer: Viewer,
  Cesium: CesiumNS,
  origin: GeoOrigin,
  waypoints: readonly GeneratedAreaWaypoint[],
  worldModelActive: boolean,
): (number | null)[] {
  const empty = () => waypoints.map(() => null);
  if (!worldModelActive || !viewer.scene.sampleHeightSupported || waypoints.length === 0) return empty();
  const primitives = viewer.scene.primitives as unknown as {
    length?: number;
    get?: (index: number) => { _msSurfaceRole?: string; show?: boolean; ready?: boolean } | undefined;
  };
  const primitiveCount = typeof primitives?.length === "number" ? primitives.length : 0;
  let hasReadyWorldModel = false;
  const hiddenPrimitives: Array<{ primitive: { show?: boolean }; prevShow: boolean }> = [];
  for (let index = 0; index < primitiveCount; index += 1) {
    const primitive = primitives.get?.(index);
    if (!primitive) continue;
    if (primitive._msSurfaceRole === "world") {
      if (primitive.ready !== false) hasReadyWorldModel = true;
    } else if (primitive.show !== false) {
      hiddenPrimitives.push({ primitive, prevShow: primitive.show ?? true });
    }
  }
  if (!hasReadyWorldModel) return empty();
  const previousGlobeShow = viewer.scene.globe?.show;
  try {
    // Exclude overlays and globe terrain so the imported World mesh owns the hit.
    for (const entry of hiddenPrimitives) entry.primitive.show = false;
    if (viewer.scene.globe) viewer.scene.globe.show = false;
    return waypoints.map((waypoint) => {
      const geo = enuToLngLat(waypoint.x, waypoint.y, origin);
      try {
        const sampled = viewer.scene.sampleHeight(Cesium.Cartographic.fromDegrees(geo.lng, geo.lat));
        return typeof sampled === "number" && Number.isFinite(sampled) && Math.abs(sampled) < 10000 ? sampled : null;
      } catch {
        return null;
      }
    });
  } catch {
    return empty();
  } finally {
    for (const entry of hiddenPrimitives) entry.primitive.show = entry.prevShow;
    if (viewer.scene.globe && typeof previousGlobeShow === "boolean") viewer.scene.globe.show = previousGlobeShow;
  }
}
