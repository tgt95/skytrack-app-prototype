import type { Viewer } from "cesium";
import type { StudioMission } from "@/domain/mission-model";
import { markDraftEntitiesActive, type DraftSyncContext } from "./scene-draft-entities";
import { enuToLngLat, type SceneToken } from "./mission-scene-helpers";
import { WORLD_TERRAIN_FIXTURES } from "./world-terrain-fixtures";

type CesiumNS = typeof import("cesium");
type Point2 = { x: number; y: number };
type EntityOptions = Parameters<Viewer["entities"]["add"]>[0];

const draftFloorCache = new WeakMap<Viewer, { key: string; staticIds: string[] }>();

export function clearDraftFloorCache(viewer: Viewer): void {
  draftFloorCache.delete(viewer);
}

export type DraftFloorBounds = {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  spacing: number;
};

function committedMissionPoints(mission: StudioMission): Point2[] {
  return [
    ...mission.waypoints.map(({ x, y }) => ({ x, y })),
    ...mission.areas.flatMap((area) => area.points.map(({ x, y }) => ({ x, y }))),
    ...mission.avoids.flatMap((avoid) => avoid.points.map(({ x, y }) => ({ x, y }))),
    { x: mission.spawn.x, y: mission.spawn.y },
  ];
}

export type WorldBoundsXY = { minX: number; minY: number; maxX: number; maxY: number };

export function staticDraftFloorBounds(mission: StudioMission, worldBoundsXY?: WorldBoundsXY | null): DraftFloorBounds {
  const points = committedMissionPoints(mission);
  const fixture =
    !worldBoundsXY && mission.worldType !== "2D" && mission.world !== "Blank space"
      ? WORLD_TERRAIN_FIXTURES[mission.world]
      : undefined;
  const fixtureRows = fixture?.elevationsM.length ?? 0;
  const fixtureCols = fixture?.elevationsM[0]?.length ?? 0;
  const fixtureHalfX = ((fixtureCols - 1) * (fixture?.sampleSpacingM ?? 0)) / 2;
  const fixtureHalfY = ((fixtureRows - 1) * (fixture?.sampleSpacingM ?? 0)) / 2;
  const rawMinX = Math.min(
    ...points.map(({ x }) => x),
    worldBoundsXY?.minX ?? Number.POSITIVE_INFINITY,
    mission.spawn.x - fixtureHalfX,
  );
  const rawMaxX = Math.max(
    ...points.map(({ x }) => x),
    worldBoundsXY?.maxX ?? Number.NEGATIVE_INFINITY,
    mission.spawn.x + fixtureHalfX,
  );
  const rawMinY = Math.min(
    ...points.map(({ y }) => y),
    worldBoundsXY?.minY ?? Number.POSITIVE_INFINITY,
    mission.spawn.y - fixtureHalfY,
  );
  const rawMaxY = Math.max(
    ...points.map(({ y }) => y),
    worldBoundsXY?.maxY ?? Number.NEGATIVE_INFINITY,
    mission.spawn.y + fixtureHalfY,
  );
  if (![rawMinX, rawMaxX, rawMinY, rawMaxY].every(Number.isFinite)) {
    return { minX: -30, maxX: 30, minY: -30, maxY: 30, spacing: 5 };
  }
  const fallbackMargin = worldBoundsXY ? 5 : 20;
  const minX = worldBoundsXY ? rawMinX - fallbackMargin : Math.min(rawMinX - fallbackMargin, mission.spawn.x - 30);
  const maxX = worldBoundsXY ? rawMaxX + fallbackMargin : Math.max(rawMaxX + fallbackMargin, mission.spawn.x + 30);
  const minY = worldBoundsXY ? rawMinY - fallbackMargin : Math.min(rawMinY - fallbackMargin, mission.spawn.y - 30);
  const maxY = worldBoundsXY ? rawMaxY + fallbackMargin : Math.max(rawMaxY + fallbackMargin, mission.spawn.y + 30);
  const rawRequiredSpacing = Math.max(maxX - minX, maxY - minY) / 40;
  const requiredSpacing =
    Number.isFinite(rawRequiredSpacing) && rawRequiredSpacing > 0 ? Math.min(rawRequiredSpacing, 1_000_000) : 5;
  const gridSpacings = [5, 10, 20, 25, 50, 100, 200, 500, 1000];
  const spacing =
    gridSpacings.find((candidate) => candidate >= requiredSpacing) ?? 10 ** Math.ceil(Math.log10(requiredSpacing));
  const snappedAxis = (min: number, max: number) => ({
    min: Math.floor(min / spacing) * spacing,
    max: Math.ceil(max / spacing) * spacing,
  });
  const xBounds = snappedAxis(minX, maxX);
  const yBounds = snappedAxis(minY, maxY);

  return {
    minX: xBounds.min,
    maxX: xBounds.max,
    minY: yBounds.min,
    maxY: yBounds.max,
    spacing,
  };
}

export function draftFloorCenter(mission: StudioMission): Point2 {
  const bounds = staticDraftFloorBounds(mission);
  return { x: (bounds.minX + bounds.maxX) / 2, y: (bounds.minY + bounds.maxY) / 2 };
}

export function draftFloorGridSegments(bounds: DraftFloorBounds) {
  if (
    !Number.isFinite(bounds.spacing) ||
    bounds.spacing <= 0 ||
    ![bounds.minX, bounds.maxX, bounds.minY, bounds.maxY].every(Number.isFinite) ||
    bounds.maxX < bounds.minX ||
    bounds.maxY < bounds.minY
  )
    return [];
  const requiredSpacing = Math.min(
    1_000_000,
    Math.max(bounds.spacing, (bounds.maxX - bounds.minX) / 1_000, (bounds.maxY - bounds.minY) / 1_000, 0.01),
  );
  const segments: { id: string; from: Point2; to: Point2 }[] = [];
  let index = 0;
  for (let x = bounds.minX; x <= bounds.maxX && index < 10_000; x += requiredSpacing) {
    segments.push({
      id: `ms-draw-plane-grid-x-${index}`,
      from: { x, y: bounds.minY },
      to: { x, y: bounds.maxY },
    });
    index += 1;
  }
  index = 0;
  for (let y = bounds.minY; y <= bounds.maxY && index < 20_000; y += requiredSpacing) {
    segments.push({
      id: `ms-draw-plane-grid-y-${index}`,
      from: { x: bounds.minX, y },
      to: { x: bounds.maxX, y },
    });
    index += 1;
  }
  return segments;
}

export function syncDraftFloor(options: {
  viewer: Viewer;
  Cesium: CesiumNS;
  mission: StudioMission;
  worldBoundsXY?: WorldBoundsXY | null;
  cursor: Point2 | null;
  floorPoints?: Point2[] | null;
  rulerAlt: number;
  origin: { lat: number; lng: number };
  renderedHeight: (point: { x: number; y: number; z: number }) => number;
  color: (token: SceneToken, alpha: number) => import("cesium").Color;
  sync: (entity: EntityOptions) => void;
  entitySync: DraftSyncContext;
}) {
  const { viewer, Cesium, mission, cursor, floorPoints, rulerAlt, origin, renderedHeight, color, sync, entitySync } =
    options;
  const bounds = staticDraftFloorBounds(mission, options.worldBoundsXY);
  const height = rulerAlt;
  const planeColorKey = color("--primary", 0.04).toCssColorString();
  const key = JSON.stringify([
    origin.lng,
    origin.lat,
    rulerAlt,
    bounds.minX,
    bounds.maxX,
    bounds.minY,
    bounds.maxY,
    bounds.spacing,
    planeColorKey,
  ]);
  const cached = draftFloorCache.get(viewer);
  if (cached?.key === key && cached.staticIds.length > 0) {
    const firstId = cached.staticIds[0];
    const lastId = cached.staticIds[cached.staticIds.length - 1];
    if (firstId && lastId && viewer.entities.getById(firstId) && viewer.entities.getById(lastId)) {
      markDraftEntitiesActive(entitySync, cached.staticIds);
    } else {
      clearDraftFloorCache(viewer);
    }
  }
  const floorCacheHit = draftFloorCache.get(viewer)?.key === key;
  const geoPosition = (point: Point2, z = height) => {
    const geo = enuToLngLat(point.x, point.y, origin);
    return Cesium.Cartesian3.fromDegrees(geo.lng, geo.lat, renderedHeight({ ...point, z }));
  };
  if (!floorCacheHit) {
    const corners = [
      { x: bounds.minX, y: bounds.minY },
      { x: bounds.maxX, y: bounds.minY },
      { x: bounds.maxX, y: bounds.maxY },
      { x: bounds.minX, y: bounds.maxY },
    ];
    const staticIds = ["ms-draw-plane"];
    sync({
      id: "ms-draw-plane",
      name: "Drawing plane",
      polygon: {
        hierarchy: corners.map((point) => geoPosition(point)),
        perPositionHeight: true,
        material: color("--primary", 0.04),
        outline: true,
        outlineColor: color("--primary", 0.45),
        outlineWidth: 1,
      },
    });
    for (const segment of draftFloorGridSegments(bounds)) {
      staticIds.push(segment.id);
      sync({
        id: segment.id,
        polyline: {
          positions: [geoPosition(segment.from), geoPosition(segment.to)],
          width: 1,
          material: color("--primary", 0.25),
          arcType: Cesium.ArcType.NONE,
        },
      });
    }
    draftFloorCache.set(viewer, { key, staticIds });
  }
  floorPoints?.forEach((point, index) => {
    sync({
      id: `ms-pending-floor-corner-${index}`,
      polyline: {
        positions: [geoPosition(point, height), geoPosition(point, 0)],
        width: 1,
        material: color("--primary", 0.65),
        depthFailMaterial: new Cesium.PolylineDashMaterialProperty({
          color: color("--primary", 0.25),
          dashLength: 10,
        }),
        arcType: Cesium.ArcType.NONE,
      },
    });
  });
  if (!cursor) return;
  const cursorGeo = enuToLngLat(cursor.x, cursor.y, origin);
  sync({
    id: "ms-pending-floor-drop",
    polyline: {
      positions: [geoPosition(cursor, height), geoPosition(cursor, 0)],
      width: 1.5,
      material: color("--primary", 0.65),
      depthFailMaterial: new Cesium.PolylineDashMaterialProperty({ color: color("--primary", 0.25), dashLength: 10 }),
      arcType: Cesium.ArcType.NONE,
    },
  });
  sync({
    id: "ms-pending-floor-cursor",
    position: geoPosition(cursor),
    point: { pixelSize: 6, color: color("--primary", 0.95), outlineColor: Cesium.Color.WHITE, outlineWidth: 1 },
  });
  sync({
    id: "ms-pending-floor-label",
    position: geoPosition(cursor),
    label: {
      text: `Floor ${height.toFixed(1)} m`,
      font: "11px sans-serif",
      fillColor: color("--primary", 1),
      outlineColor: Cesium.Color.BLACK,
      outlineWidth: 2,
      style: Cesium.LabelStyle.FILL_AND_OUTLINE,
      pixelOffset: new Cesium.Cartesian2(10, -10),
      disableDepthTestDistance: Number.POSITIVE_INFINITY,
    },
    show: Boolean(cursorGeo),
  });
}
