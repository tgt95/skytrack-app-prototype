import type { Primitive, Viewer } from "cesium";
import type { GeoOrigin } from "@/domain/mission-model";
import { enuToLngLat } from "./mission-scene-helpers";

export interface ZoneSurfacePoint {
  x: number;
  y: number;
}

export interface ZoneContactMesh {
  vertices: ZoneSurfacePoint[];
  indices: number[];
}

export type ZoneContactSurfaceRole = "zone-contact-committed" | "zone-contact-draft";

type CesiumNS = typeof import("cesium");
type ContactPrimitive = Primitive & {
  _msSurfaceRole?: ZoneContactSurfaceRole;
  _msSurfaceId?: string;
  _msSurfaceKey?: string;
};

interface ZoneWorldHeightCache {
  surfaceIdentity: string;
  heights: Map<string, number | null>;
}

const zoneWorldHeightCaches = new WeakMap<Viewer, ZoneWorldHeightCache>();
const ZONE_HEIGHT_CACHE_LIMIT = 4_096;
const ZONE_HEIGHT_QUANTIZATION_M = 0.1;

export function clearZoneWorldHeightCache(viewer: Viewer): void {
  zoneWorldHeightCaches.delete(viewer);
}

export function sampleZoneWorldHeights(
  viewer: Viewer,
  Cesium: CesiumNS,
  origin: GeoOrigin,
  points: readonly ZoneSurfacePoint[],
  enabled: boolean,
  worldModelSurfaceKey = "",
  worldType: "2D" | "3D" = "3D",
): (number | null)[] {
  if (!enabled || !viewer.scene.sampleHeightSupported || points.length === 0) return points.map(() => null);
  const surfaceIdentity = `${worldModelSurfaceKey}|${worldType}|${origin.lat.toFixed(7)},${origin.lng.toFixed(7)}`;
  let cache = zoneWorldHeightCaches.get(viewer);
  if (!cache || cache.surfaceIdentity !== surfaceIdentity) {
    cache = { surfaceIdentity, heights: new Map() };
    zoneWorldHeightCaches.set(viewer, cache);
  }
  const pointKeys = points.map(
    (point) =>
      `${Math.round(point.x / ZONE_HEIGHT_QUANTIZATION_M)},${Math.round(point.y / ZONE_HEIGHT_QUANTIZATION_M)}`,
  );
  const missingByKey = new Map<string, ZoneSurfacePoint>();
  pointKeys.forEach((key, index) => {
    if (!cache?.heights.has(key)) {
      const point = points[index];
      if (point) missingByKey.set(key, point);
    }
  });
  if (missingByKey.size === 0) return pointKeys.map((key) => cache?.heights.get(key) ?? null);
  const primitives = viewer.scene.primitives as unknown as {
    length?: number;
    get?: (index: number) => { _msSurfaceRole?: string; show?: boolean; ready?: boolean } | undefined;
  };
  const hidden: Array<{ primitive: { show?: boolean }; previous: boolean }> = [];
  let hasReadyWorld = false;
  for (let index = 0; index < (primitives.length ?? 0); index += 1) {
    const primitive = primitives.get?.(index);
    if (primitive?._msSurfaceRole === "world") hasReadyWorld ||= primitive.ready !== false;
    else if (primitive && primitive.show !== false) hidden.push({ primitive, previous: primitive.show ?? true });
  }
  if (!hasReadyWorld) {
    return pointKeys.map((key) => cache?.heights.get(key) ?? null);
  }
  const globeShow = viewer.scene.globe?.show;
  try {
    for (const item of hidden) item.primitive.show = false;
    if (viewer.scene.globe) viewer.scene.globe.show = false;
    missingByKey.forEach((point, key) => {
      const geo = enuToLngLat(point.x, point.y, origin);
      try {
        const height = viewer.scene.sampleHeight(Cesium.Cartographic.fromDegrees(geo.lng, geo.lat));
        cache?.heights.set(
          key,
          typeof height === "number" && Number.isFinite(height) && Math.abs(height) < 10000 ? height : null,
        );
      } catch {
        cache?.heights.set(key, null);
      }
    });
  } finally {
    for (const item of hidden) item.primitive.show = item.previous;
    if (viewer.scene.globe && typeof globeShow === "boolean") viewer.scene.globe.show = globeShow;
  }
  while (cache.heights.size > ZONE_HEIGHT_CACHE_LIMIT) {
    const oldest = cache.heights.keys().next().value;
    if (oldest === undefined) break;
    cache.heights.delete(oldest);
  }
  return pointKeys.map((key) => cache?.heights.get(key) ?? null);
}

export function buildDrapedZoneWall(
  Cesium: CesiumNS,
  origin: GeoOrigin,
  ring: readonly ZoneSurfacePoint[],
  groundHeights: readonly number[],
  centerGround: number,
  offset: number,
  topHeight: number,
) {
  const positions: number[] = [];
  const minimumHeights: number[] = [];
  const maximumHeights: number[] = [];
  for (let index = 0; index <= ring.length; index += 1) {
    const ringIndex = index % ring.length;
    const point = ring[ringIndex];
    if (!point) continue;
    const geo = enuToLngLat(point.x, point.y, origin);
    positions.push(geo.lng, geo.lat);
    minimumHeights.push((groundHeights[ringIndex] ?? centerGround) + offset - 0.25);
    maximumHeights.push(topHeight);
  }
  return { positions: Cesium.Cartesian3.fromDegreesArray(positions), minimumHeights, maximumHeights };
}

export function buildZoneRingPositions(
  Cesium: CesiumNS,
  origin: GeoOrigin,
  ring: readonly ZoneSurfacePoint[],
  heights: readonly number[],
  close = false,
) {
  const flat = ring.flatMap((point, index) => {
    const geo = enuToLngLat(point.x, point.y, origin);
    return [geo.lng, geo.lat, heights[index] ?? 0];
  });
  if (close && ring[0]) {
    const geo = enuToLngLat(ring[0].x, ring[0].y, origin);
    flat.push(geo.lng, geo.lat, heights[0] ?? 0);
  }
  return Cesium.Cartesian3.fromDegreesArrayHeights(flat);
}

const MIN_CELL_SIZE_M = 1.5;
const MAX_CELLS_PER_ZONE = 25_000;
const CONTACT_LIFT_M = 0.04;
const POINT_KEY_SCALE = 1_000_000;
const AREA_EPSILON = 1e-7;

/**
 * Triangulate a possibly concave ground footprint into small convex cell patches.
 * Every patch stays within the polygon and includes a sampled center, so its
 * triangles follow World mesh variation across the footprint instead of only
 * interpolating between boundary heights.
 */
export function buildZoneContactMesh(ring: readonly ZoneSurfacePoint[]): ZoneContactMesh {
  const polygon = normalizeRing(ring);
  if (polygon.length < 3) return { vertices: [], indices: [] };

  const minX = Math.min(...polygon.map((point) => point.x));
  const maxX = Math.max(...polygon.map((point) => point.x));
  const minY = Math.min(...polygon.map((point) => point.y));
  const maxY = Math.max(...polygon.map((point) => point.y));
  const polygonArea = Math.abs(signedArea(polygon));
  if (polygonArea <= AREA_EPSILON || maxX - minX <= AREA_EPSILON || maxY - minY <= AREA_EPSILON) {
    return { vertices: [], indices: [] };
  }

  // Keep the sampled mesh dense for ordinary exclusion footprints while placing
  // an upper bound on vertex count for unusually large mission areas.
  const cellSize = Math.max(MIN_CELL_SIZE_M, Math.sqrt(polygonArea / MAX_CELLS_PER_ZONE));
  const yLevels = [...new Set(polygon.map((point) => point.y).sort((a, b) => a - b))];
  const vertices: ZoneSurfacePoint[] = [];
  const indices: number[] = [];
  const vertexByKey = new Map<string, number>();

  const addVertex = (point: ZoneSurfacePoint): number => {
    const key = `${Math.round(point.x * POINT_KEY_SCALE)},${Math.round(point.y * POINT_KEY_SCALE)}`;
    const previous = vertexByKey.get(key);
    if (previous !== undefined) return previous;
    const index = vertices.length;
    vertices.push(point);
    vertexByKey.set(key, index);
    return index;
  };

  for (let level = 0; level < yLevels.length - 1; level += 1) {
    const levelMinY = yLevels[level];
    const levelMaxY = yLevels[level + 1];
    if (levelMinY === undefined || levelMaxY === undefined || levelMaxY - levelMinY <= AREA_EPSILON) continue;

    const rowCount = Math.max(1, Math.ceil((levelMaxY - levelMinY) / cellSize));
    for (let row = 0; row < rowCount; row += 1) {
      const y0 = levelMinY + ((levelMaxY - levelMinY) * row) / rowCount;
      const y1 = levelMinY + ((levelMaxY - levelMinY) * (row + 1)) / rowCount;
      const yMid = (y0 + y1) / 2;
      const crossings = polygon
        .flatMap((point, index) => {
          const next = polygon[(index + 1) % polygon.length];
          if (!next || point.y < yMid === next.y < yMid) return [];
          const edge = { a: point, b: next };
          return [{ edge, x: xAtY(edge, yMid) }];
        })
        .sort((left, right) => left.x - right.x);

      for (let crossing = 0; crossing + 1 < crossings.length; crossing += 2) {
        const left = crossings[crossing]?.edge;
        const right = crossings[crossing + 1]?.edge;
        if (!left || !right) continue;
        const trapezoid = [
          { x: xAtY(left, y0), y: y0 },
          { x: xAtY(right, y0), y: y0 },
          { x: xAtY(right, y1), y: y1 },
          { x: xAtY(left, y1), y: y1 },
        ];
        const leftX = Math.min(...trapezoid.map((point) => point.x));
        const rightX = Math.max(...trapezoid.map((point) => point.x));
        const firstCell = Math.max(0, Math.floor((leftX - minX) / cellSize));
        const endCell = Math.max(firstCell + 1, Math.ceil((rightX - minX) / cellSize));

        for (let column = firstCell; column < endCell; column += 1) {
          const cellLeft = minX + column * cellSize;
          const cellRight = cellLeft + cellSize;
          const clipped = cleanPolygon(clipToX(trapezoid, cellLeft, true));
          const cell = cleanPolygon(clipToX(clipped, cellRight, false));
          if (cell.length < 3 || Math.abs(signedArea(cell)) <= AREA_EPSILON) continue;
          if (signedArea(cell) < 0) cell.reverse();

          // The clipped cell is convex. Its vertex average stays inside and
          // provides a real interior World sample for the fan triangles.
          const center = cell.reduce(
            (sum, point) => ({ x: sum.x + point.x / cell.length, y: sum.y + point.y / cell.length }),
            { x: 0, y: 0 },
          );
          const centerIndex = addVertex(center);
          for (let edge = 0; edge < cell.length; edge += 1) {
            const start = cell[edge];
            const end = cell[(edge + 1) % cell.length];
            if (!start || !end || triangleArea(center, start, end) <= AREA_EPSILON) continue;
            indices.push(centerIndex, addVertex(start), addVertex(end));
          }
        }
      }
    }
  }

  return { vertices, indices };
}

/** Add or reuse the sampled contact mesh for one committed or pending zone. */
export function ensureZoneContactSurface({
  viewer,
  Cesium,
  role,
  surfaceId,
  worldModelKey,
  ring,
  origin,
  color,
  sampleWorldBatch,
}: {
  viewer: Viewer;
  Cesium: CesiumNS;
  role: ZoneContactSurfaceRole;
  surfaceId: string;
  worldModelKey: string;
  ring: readonly ZoneSurfacePoint[];
  origin: { lat: number; lng: number };
  color: import("cesium").Color;
  sampleWorldBatch: (points: ZoneSurfacePoint[]) => (number | null)[];
}): boolean {
  const colorKey = [color.red, color.green, color.blue, color.alpha].map((value) => value.toFixed(4)).join(",");
  const ringKey = ring.map((point) => `${point.x.toFixed(3)},${point.y.toFixed(3)}`).join(";");
  const surfaceKey = `${worldModelKey}|${colorKey}|${ringKey}`;
  const existing = contactPrimitives(viewer, role).find((primitive) => primitive._msSurfaceId === surfaceId);
  if (existing?._msSurfaceKey === surfaceKey) return true;
  if (existing) viewer.scene.primitives.remove(existing);
  if (!viewer.scene.sampleHeightSupported) return false;

  const mesh = buildZoneContactMesh(ring);
  if (mesh.vertices.length === 0 || mesh.indices.length < 3) return false;
  const sampledHeights = sampleWorldBatch(mesh.vertices);
  if (sampledHeights.length !== mesh.vertices.length) return false;
  const validCount = sampledHeights.reduce<number>((count, height) => count + (isFiniteHeight(height) ? 1 : 0), 0);
  if (validCount / mesh.vertices.length < 0.98) return false;

  const positions = new Float64Array(mesh.vertices.length * 3);
  const cartesianVertices: import("cesium").Cartesian3[] = [];
  for (let index = 0; index < mesh.vertices.length; index += 1) {
    const point = mesh.vertices[index];
    const height = sampledHeights[index];
    if (!point || !isFiniteHeight(height)) return false;
    const longitudeLatitude = enuToLngLat(point.x, point.y, origin);
    const cartesian = Cesium.Cartesian3.fromDegrees(
      longitudeLatitude.lng,
      longitudeLatitude.lat,
      height + CONTACT_LIFT_M,
    );
    cartesianVertices.push(cartesian);
    positions[index * 3] = cartesian.x;
    positions[index * 3 + 1] = cartesian.y;
    positions[index * 3 + 2] = cartesian.z;
  }

  const geometry = new Cesium.Geometry({
    attributes: {
      position: new Cesium.GeometryAttribute({
        componentDatatype: Cesium.ComponentDatatype.DOUBLE,
        componentsPerAttribute: 3,
        values: positions,
      }),
    } as import("cesium").GeometryAttributes,
    indices: mesh.indices.length < 65_536 ? new Uint16Array(mesh.indices) : new Uint32Array(mesh.indices),
    primitiveType: Cesium.PrimitiveType.TRIANGLES,
    boundingSphere: Cesium.BoundingSphere.fromVertices(Array.from(positions)),
  });
  const primitive = new Cesium.Primitive({
    geometryInstances: new Cesium.GeometryInstance({
      geometry,
      attributes: { color: Cesium.ColorGeometryInstanceAttribute.fromColor(color) },
    }),
    appearance: new Cesium.PerInstanceColorAppearance({
      flat: true,
      faceForward: true,
      translucent: true,
      closed: false,
    }),
    asynchronous: false,
    allowPicking: false,
    releaseGeometryInstances: true,
  });
  Object.assign(primitive, { _msSurfaceRole: role, _msSurfaceId: surfaceId, _msSurfaceKey: surfaceKey });
  viewer.scene.primitives.add(primitive);
  viewer.scene.requestRender();
  return true;
}

export function pruneZoneContactSurfaces(
  viewer: Viewer,
  role: ZoneContactSurfaceRole,
  keepIds: ReadonlySet<string>,
): void {
  for (const primitive of contactPrimitives(viewer, role)) {
    if (!primitive._msSurfaceId || !keepIds.has(primitive._msSurfaceId)) viewer.scene.primitives.remove(primitive);
  }
}

export function clearZoneContactSurfaces(viewer: Viewer, role: ZoneContactSurfaceRole): void {
  for (const primitive of contactPrimitives(viewer, role)) viewer.scene.primitives.remove(primitive);
}

function contactPrimitives(viewer: Viewer, role: ZoneContactSurfaceRole): ContactPrimitive[] {
  const primitives = viewer.scene.primitives;
  const result: ContactPrimitive[] = [];
  if (!primitives) return result;
  for (let index = 0; index < primitives.length; index += 1) {
    const primitive = primitives.get(index) as ContactPrimitive | undefined;
    if (primitive?._msSurfaceRole === role) result.push(primitive);
  }
  return result;
}

function isFiniteHeight(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value) && Math.abs(value) < 10_000;
}

function normalizeRing(ring: readonly ZoneSurfacePoint[]): ZoneSurfacePoint[] {
  const normalized = ring.filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y));
  if (normalized.length > 1) {
    const first = normalized[0];
    const last = normalized[normalized.length - 1];
    if (first && last && Math.hypot(first.x - last.x, first.y - last.y) <= AREA_EPSILON) normalized.pop();
  }
  return normalized.filter((point, index) => {
    const previous = normalized[(index + normalized.length - 1) % normalized.length];
    return !previous || Math.hypot(previous.x - point.x, previous.y - point.y) > AREA_EPSILON;
  });
}

function xAtY(edge: { a: ZoneSurfacePoint; b: ZoneSurfacePoint }, y: number): number {
  const denominator = edge.b.y - edge.a.y;
  if (Math.abs(denominator) <= AREA_EPSILON) return edge.a.x;
  return edge.a.x + ((edge.b.x - edge.a.x) * (y - edge.a.y)) / denominator;
}

function clipToX(polygon: readonly ZoneSurfacePoint[], edgeX: number, keepGreater: boolean): ZoneSurfacePoint[] {
  if (polygon.length === 0) return [];
  const result: ZoneSurfacePoint[] = [];
  const inside = (point: ZoneSurfacePoint) =>
    keepGreater ? point.x >= edgeX - AREA_EPSILON : point.x <= edgeX + AREA_EPSILON;
  let previous = polygon[polygon.length - 1];
  if (!previous) return [];
  let previousInside = inside(previous);
  for (const current of polygon) {
    const currentInside = inside(current);
    if (currentInside !== previousInside) {
      const denominator = current.x - previous.x;
      if (Math.abs(denominator) > AREA_EPSILON) {
        const t = (edgeX - previous.x) / denominator;
        result.push({ x: edgeX, y: previous.y + (current.y - previous.y) * t });
      }
    }
    if (currentInside) result.push(current);
    previous = current;
    previousInside = currentInside;
  }
  return result;
}

function cleanPolygon(polygon: readonly ZoneSurfacePoint[]): ZoneSurfacePoint[] {
  const result: ZoneSurfacePoint[] = [];
  for (const point of polygon) {
    const previous = result[result.length - 1];
    if (!previous || Math.hypot(point.x - previous.x, point.y - previous.y) > AREA_EPSILON) result.push(point);
  }
  if (result.length > 1) {
    const first = result[0];
    const last = result[result.length - 1];
    if (first && last && Math.hypot(first.x - last.x, first.y - last.y) <= AREA_EPSILON) result.pop();
  }
  return result;
}

function signedArea(polygon: readonly ZoneSurfacePoint[]): number {
  let area = 0;
  for (let index = 0; index < polygon.length; index += 1) {
    const current = polygon[index];
    const next = polygon[(index + 1) % polygon.length];
    if (current && next) area += current.x * next.y - next.x * current.y;
  }
  return area / 2;
}

function triangleArea(a: ZoneSurfacePoint, b: ZoneSurfacePoint, c: ZoneSurfacePoint): number {
  return Math.abs((a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y)) / 2);
}
