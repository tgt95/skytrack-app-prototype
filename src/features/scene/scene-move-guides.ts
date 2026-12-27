import type { Viewer } from "cesium";
import {
  getAreaFlightAltitudeM,
  getMissionRouteWaypoints,
  missionOrigin,
  type StudioMission,
} from "@/domain/mission-model";
import type { MissionMoveTarget } from "@/domain/mission-move";
import { enuToLngLat } from "./mission-scene-helpers";
import { missionGroundElevation, missionRenderedHeight } from "./mission-ground-elevation";

type CesiumNS = typeof import("cesium");
type EnuHeight = { x: number; y: number; z: number };
const PREFIX = "ms-move-guide-";

function clear(viewer: Viewer): void {
  const entities = viewer.entities?.values?.slice?.() ?? [];
  for (const entity of entities) if (entity.id.startsWith(PREFIX)) viewer.entities.remove(entity);
}

function worldSampleHeights(
  viewer: Viewer,
  Cesium: CesiumNS,
  mission: StudioMission,
  points: readonly EnuHeight[],
  active: boolean,
): (number | null)[] {
  const empty = () => points.map(() => null);
  if (!active || !viewer.scene.sampleHeightSupported || !points.length || points.length > 25) return empty();
  const primitives = viewer.scene.primitives as unknown as {
    length?: number;
    get?: (index: number) => { _msSurfaceRole?: string; show?: boolean; ready?: boolean } | undefined;
  };
  const hidden: { primitive: { show?: boolean }; show: boolean }[] = [];
  let hasWorld = false;
  for (let i = 0; i < (primitives.length ?? 0); i += 1) {
    const primitive = primitives.get?.(i);
    if (primitive?._msSurfaceRole === "world" && primitive.ready !== false) hasWorld = true;
    else if (primitive && primitive.show !== false) hidden.push({ primitive, show: primitive.show ?? true });
  }
  if (!hasWorld) return empty();
  const globeShow = viewer.scene.globe?.show;
  try {
    for (const entry of hidden) entry.primitive.show = false;
    if (viewer.scene.globe) viewer.scene.globe.show = false;
    return points.map((point) => {
      const geo = enuToLngLat(point.x, point.y, missionOrigin(mission));
      try {
        const height = viewer.scene.sampleHeight(Cesium.Cartographic.fromDegrees(geo.lng, geo.lat));
        return typeof height === "number" && Number.isFinite(height) ? height : null;
      } catch {
        return null;
      }
    });
  } catch {
    return empty();
  } finally {
    for (const entry of hidden) entry.primitive.show = entry.show;
    if (viewer.scene.globe && typeof globeShow === "boolean") viewer.scene.globe.show = globeShow;
  }
}

export function clearMoveTargetGroundGuides(viewer: Viewer): void {
  if (!viewer.isDestroyed()) {
    clear(viewer);
    viewer.scene.requestRender();
  }
}

export function syncMoveTargetGroundGuides(
  viewer: Viewer,
  Cesium: CesiumNS,
  mission: StudioMission,
  target: MissionMoveTarget,
  worldModelActive = false,
): void {
  if (viewer.isDestroyed()) return;
  const origin = missionOrigin(mission);
  let points: EnuHeight[] = [];
  if (target.kind === "route") {
    points = getMissionRouteWaypoints(mission, target.id).map((point) => ({ x: point.x, y: point.y, z: point.z }));
  } else if (target.kind === "area") {
    const area = mission.areas.find((item) => item.id === target.id);
    if (area) {
      const generated = mission.waypoints
        .filter((point) => point.generatedByArea === area.id)
        .sort((a, b) => a.seq - b.seq);
      points =
        generated.length > 0 && generated.length <= 24
          ? generated.map(({ x, y, z }) => ({ x, y, z }))
          : area.points.map(({ x, y }) => ({
              x,
              y,
              z: getAreaFlightAltitudeM(area, mission.takeoffAltM, mission.worldType ?? "3D"),
            }));
    }
  } else {
    const zone = mission.avoids.find((item) => item.id === target.id);
    if (zone) {
      const ring =
        zone.shape === "cylinder" && zone.center && typeof zone.radiusM === "number"
          ? [
              zone.center,
              { x: zone.center.x + zone.radiusM, y: zone.center.y },
              { x: zone.center.x - zone.radiusM, y: zone.center.y },
              { x: zone.center.x, y: zone.center.y + zone.radiusM },
              { x: zone.center.x, y: zone.center.y - zone.radiusM },
            ]
          : zone.points;
      const top = zone.placement?.resolved?.topZ ?? (zone.baseAltM ?? 0) + (zone.heightM ?? 0);
      points = ring.map((point) => ({
        x: point.x,
        y: point.y,
        z: target.kind === "noLanding" && !zone.heightM ? ((point as EnuHeight).z ?? top) : top,
      }));
    }
  }
  points = points.filter((point) => [point.x, point.y, point.z].every(Number.isFinite)).slice(0, 25);
  const sampled = worldSampleHeights(viewer, Cesium, mission, points, worldModelActive);
  const color = Cesium.Color.WHITE.withAlpha(0.74);
  const occludedMaterial = new Cesium.PolylineDashMaterialProperty({
    color: Cesium.Color.WHITE.withAlpha(0.28),
    dashLength: 10,
  });
  points.forEach((point, index) => {
    const geo = enuToLngLat(point.x, point.y, origin);
    const top = missionRenderedHeight(viewer, Cesium, mission, origin, point);
    let surface = sampled[index];
    if (surface === null || surface === undefined)
      surface = missionGroundElevation(viewer, Cesium, mission, origin, point);
    if (![geo.lng, geo.lat, top, surface].every(Number.isFinite)) return;
    const linePositions = Cesium.Cartesian3.fromDegreesArrayHeights([geo.lng, geo.lat, top, geo.lng, geo.lat, surface]);
    const lineId = `${PREFIX}line-${index}`;
    const dotId = `${PREFIX}dot-${index}`;
    const getEntity = (id: string) =>
      viewer.entities.getById?.(id) ?? viewer.entities.values.find((entity) => entity.id === id);
    const line = getEntity(lineId);
    if (line?.polyline) {
      line.polyline.positions = linePositions as never;
      line.polyline.material = color as never;
      line.polyline.depthFailMaterial = occludedMaterial as never;
      line.show = true;
    } else {
      viewer.entities.add({
        id: lineId,
        polyline: {
          positions: linePositions,
          width: 1.5,
          material: color,
          depthFailMaterial: occludedMaterial,
          arcType: Cesium.ArcType.NONE,
        },
      });
    }
    const dot = getEntity(dotId);
    const position = Cesium.Cartesian3.fromDegrees(geo.lng, geo.lat, surface + 0.04);
    if (dot?.point) {
      dot.position = position as never;
      dot.show = true;
    } else {
      viewer.entities.add({
        id: dotId,
        position,
        point: {
          pixelSize: 5,
          color: Cesium.Color.WHITE.withAlpha(0.8),
          outlineColor: Cesium.Color.BLACK.withAlpha(0.45),
          outlineWidth: 1,
        },
      });
    }
  });
  for (const entity of viewer.entities.values.slice()) {
    const match = entity.id.match(/^ms-move-guide-(?:line|dot)-(\d+)$/);
    if (match && Number(match[1]) >= points.length) viewer.entities.remove(entity);
  }
  viewer.scene.requestRender();
}
