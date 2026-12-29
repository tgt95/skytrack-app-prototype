/* scene-surface-pick.ts — pure picking, local-plane and screen→ENU geometry
   used by the edit gestures (T-224 / W13a).

   This module owns no listeners, refs, entities or Viewer lifecycle. It reads
   live state through the ref objects its caller passes in, so every call sees
   the current mission and drawing altitude. Cesium is type-only; the runtime
   namespace arrives as an argument. */

import type { Cartesian2, Cartesian3, Ray, Viewer } from "cesium";
import {
  missionOrigin,
  type GeoOrigin,
  type SceneTool,
  type StudioMission,
  type SurfaceRay,
} from "@/domain/mission-model";
import { enuToLngLat, lngLatToEnu } from "./mission-scene-helpers";
import { missionGroundElevation } from "./mission-ground-elevation";
import { solveRayAtDrawingAltitude } from "./scene-drawing-plane-pick";

type CesiumNS = typeof import("cesium");
type MutableRef<T> = { current: T };
type WorldTerrainTriangle = readonly [Cartesian3, Cartesian3, Cartesian3];
type TerrainTriangleSpatialIndex = {
  minLng: number;
  maxLng: number;
  minLat: number;
  maxLat: number;
  columns: number;
  rows: number;
  cells: WorldTerrainTriangle[][];
  hitHeightMemo: Map<string, number>;
  groundHeightMemo: Map<string, { mission: StudioMission; height: number }>;
};

const terrainIndexes = new WeakMap<WorldTerrainTriangle[], TerrainTriangleSpatialIndex>();

export interface SurfacePickDeps {
  viewer: Viewer;
  Cesium: CesiumNS;
  missionRef: MutableRef<StudioMission>;
  drawAltRef: MutableRef<number>;
  worldTerrainTrianglesRef: MutableRef<Array<readonly [Cartesian3, Cartesian3, Cartesian3]>>;
  canvasPositionFromClient: (clientX: number, clientY: number) => Cartesian2;
}

export interface SurfacePick {
  pickWorldTerrainSurface(position: Cartesian2): Cartesian3 | undefined;
  pickVisibleSurface(position: Cartesian2): Cartesian3 | undefined;
  pickHomeSurface(position: Cartesian2): Cartesian3 | undefined;
  drawingPlaneAltitude(activeTool: SceneTool): number;
  pickAtDrawingAltitude(position: Cartesian2, activeTool: SceneTool): Cartesian3 | undefined;
  pickAtFlatEnuAltitude(position: Cartesian2, altitudeM: number): Cartesian3 | undefined;
  visibleGroundHeightAt(point: Cartesian3): number;
  wpMetersPerPixel(): number;
  wpXyFromScreen(clientX: number, clientY: number, planeZ: number): { x: number; y: number } | null;
}

export function createSurfacePick(deps: SurfacePickDeps): SurfacePick {
  const { viewer, Cesium, missionRef, drawAltRef, worldTerrainTrianglesRef, canvasPositionFromClient } = deps;
  const normalScratch = new Cesium.Cartesian3();
  const originScratch = new Cesium.Cartesian3();
  const directionScratch = new Cesium.Cartesian3();
  const hitScratch = new Cesium.Cartesian3();

  const terrainIndexFor = (triangles: WorldTerrainTriangle[]): TerrainTriangleSpatialIndex => {
    const cached = terrainIndexes.get(triangles);
    if (cached) return cached;
    const boxes = triangles.map((triangle) => {
      const corners = triangle.map((point) => Cesium.Cartographic.fromCartesian(point)).filter((value) => value);
      if (corners.length !== 3 || corners.some((corner) => !Number.isFinite(corner.longitude + corner.latitude)))
        return null;
      return {
        triangle,
        minLng: Math.min(...corners.map((corner) => corner.longitude)),
        maxLng: Math.max(...corners.map((corner) => corner.longitude)),
        minLat: Math.min(...corners.map((corner) => corner.latitude)),
        maxLat: Math.max(...corners.map((corner) => corner.latitude)),
      };
    });
    const valid = boxes.filter((box): box is NonNullable<typeof box> => box !== null);
    let minLng = Number.POSITIVE_INFINITY;
    let maxLng = Number.NEGATIVE_INFINITY;
    let minLat = Number.POSITIVE_INFINITY;
    let maxLat = Number.NEGATIVE_INFINITY;
    for (const box of valid) {
      minLng = Math.min(minLng, box.minLng);
      maxLng = Math.max(maxLng, box.maxLng);
      minLat = Math.min(minLat, box.minLat);
      maxLat = Math.max(maxLat, box.maxLat);
    }
    if (!valid.length) [minLng, maxLng, minLat, maxLat] = [0, 0, 0, 0];
    const columns = 32;
    const rows = 32;
    const cells = Array.from({ length: columns * rows }, () => [] as WorldTerrainTriangle[]);
    const cellRange = (min: number, max: number, extentMin: number, extentMax: number, count: number) => {
      const span = extentMax - extentMin;
      if (span <= 0) return [0, count - 1];
      return [
        Math.max(0, Math.min(count - 1, Math.floor(((min - extentMin) / span) * count))),
        Math.max(0, Math.min(count - 1, Math.floor(((max - extentMin) / span) * count))),
      ];
    };
    for (const box of valid) {
      const xRange = cellRange(box.minLng, box.maxLng, minLng, maxLng, columns);
      const yRange = cellRange(box.minLat, box.maxLat, minLat, maxLat, rows);
      const x0 = xRange[0] ?? 0;
      const x1 = xRange[1] ?? columns - 1;
      const y0 = yRange[0] ?? 0;
      const y1 = yRange[1] ?? rows - 1;
      for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) cells[y * columns + x]?.push(box.triangle);
    }
    const index = {
      minLng,
      maxLng,
      minLat,
      maxLat,
      columns,
      rows,
      cells,
      hitHeightMemo: new Map<string, number>(),
      groundHeightMemo: new Map<string, { mission: StudioMission; height: number }>(),
    };
    terrainIndexes.set(triangles, index);
    return index;
  };

  const pickWorldTerrainSurface = (position: Cartesian2): Cartesian3 | undefined => {
    if (worldTerrainTrianglesRef.current.length === 0) return undefined;
    const ray = viewer.camera.getPickRay(position);
    if (!ray) return undefined;
    let nearest: Cartesian3 | undefined;
    let nearestDistance = Number.POSITIVE_INFINITY;
    for (const triangle of worldTerrainTrianglesRef.current) {
      const hit = Cesium.IntersectionTests.rayTriangle(ray, triangle[0], triangle[1], triangle[2], false);
      if (!hit) continue;
      const distance = Cesium.Cartesian3.distance(ray.origin, hit);
      if (distance < nearestDistance) {
        nearest = hit;
        nearestDistance = distance;
      }
    }
    return nearest;
  };
  const pickVisibleSurface = (position: Cartesian2): Cartesian3 | undefined => {
    /* Use the rendered depth surface so clicks land beneath the cursor
       on terrain and local World relief. Mission overlays are visual
       guides rather than ground: do not let their elevated depth shift
       a new point when the cursor crosses an Area, Avoid zone, or draft. */
    let pickedEntityId: unknown;
    try {
      const picked = viewer.scene.pick(position) as { id?: { id?: unknown } } | undefined;
      pickedEntityId = picked?.id?.id;
    } catch {
      pickedEntityId = undefined;
    }
    const isMissionOverlay =
      typeof pickedEntityId === "string" &&
      pickedEntityId.startsWith("ms-") &&
      !pickedEntityId.startsWith("ms-world-terrain-");
    // Synthetic World relief sits above the ellipsoid and is not part
    // of Cesium's globe depth buffer. Resolve its triangles directly
    // when a mission overlay owns the top pixel, so draft geometry
    // still lands on the visible slope beneath that overlay.
    if (isMissionOverlay) {
      const terrainSurface = pickWorldTerrainSurface(position);
      if (terrainSurface) return terrainSurface;
    }
    if (!isMissionOverlay && viewer.scene.pickPositionSupported) {
      try {
        const surface = viewer.scene.pickPosition(position);
        if (surface && Number.isFinite(surface.x) && Number.isFinite(surface.y) && Number.isFinite(surface.z))
          return surface;
      } catch {
        /* use globe fallback */
      }
    }
    const ray = viewer.camera.getPickRay(position);
    const globeSurface = ray ? viewer.scene.globe.pick(ray, viewer.scene) : undefined;
    if (
      globeSurface &&
      Number.isFinite(globeSurface.x) &&
      Number.isFinite(globeSurface.y) &&
      Number.isFinite(globeSurface.z)
    )
      return globeSurface;
    const ellipsoidSurface = viewer.camera.pickEllipsoid(position, viewer.scene.globe.ellipsoid);
    return ellipsoidSurface && Number.isFinite(ellipsoidSurface.x) ? ellipsoidSurface : undefined;
  };
  const pickHomeSurface = (position: Cartesian2): Cartesian3 | undefined => {
    const ray = viewer.camera.getPickRay(position);
    if (ray && viewer.scene.mode === Cesium.SceneMode.SCENE3D) {
      const overlayExclusions: unknown[] = Array.from(viewer.entities.values).filter(
        (entity) =>
          typeof entity.id === "string" && entity.id.startsWith("ms-") && !entity.id.startsWith("ms-world-terrain-"),
      );
      const primitives = viewer.scene.primitives as unknown as {
        length?: number;
        get?: (index: number) => unknown;
      };
      const primitiveCount = typeof primitives?.length === "number" ? primitives.length : 0;
      for (let i = 0; i < primitiveCount; i += 1) {
        const primitive = primitives.get?.(i);
        if (primitive && (primitive as { _msSurfaceRole?: string })._msSurfaceRole !== "world") {
          overlayExclusions.push(primitive);
        }
      }
      try {
        const sceneWithRayPick = viewer.scene as unknown as {
          pickFromRay?: (
            ray: import("cesium").Ray,
            objectsToExclude?: unknown[],
          ) => { position?: Cartesian3 } | undefined;
        };
        const hit = sceneWithRayPick.pickFromRay?.(ray, overlayExclusions);
        if (
          hit?.position &&
          Number.isFinite(hit.position.x) &&
          Number.isFinite(hit.position.y) &&
          Number.isFinite(hit.position.z)
        ) {
          return hit.position;
        }
      } catch {
        /* fallback to pickVisibleSurface */
      }
    }
    const terrainHit = pickWorldTerrainSurface(position);
    if (terrainHit) return terrainHit;
    return pickVisibleSurface(position);
  };
  const drawingPlaneAltitude = (activeTool: SceneTool): number => {
    const currentMission = missionRef.current;
    if (activeTool === "route") return Math.max(drawAltRef.current, currentMission.takeoffAltM, 0.5);
    if (activeTool === "area") return Math.max(0, drawAltRef.current);
    if (activeTool === "avoid" || activeTool === "inclusion") return Math.max(0, drawAltRef.current);
    return 0;
  };
  const pickAtDrawingAltitude = (position: Cartesian2, activeTool: SceneTool): Cartesian3 | undefined =>
    solveRayAtDrawingAltitude({
      viewer,
      Cesium,
      mission: missionRef.current,
      position,
      planeAlt: drawingPlaneAltitude(activeTool),
      pickVisibleSurface,
    });
  const pickAtFlatEnuAltitude = (position: Cartesian2, altitudeM: number): Cartesian3 | undefined => {
    const ray = viewer.camera.getPickRay(position);
    if (!ray || !Number.isFinite(altitudeM)) return undefined;
    const origin = missionOrigin(missionRef.current);
    const originCartesian = Cesium.Cartesian3.fromDegrees(origin.lng, origin.lat, 0);
    const frame = Cesium.Transforms.eastNorthUpToFixedFrame(originCartesian);
    const point = Cesium.Matrix4.multiplyByPoint(
      frame,
      new Cesium.Cartesian3(0, 0, altitudeM),
      new Cesium.Cartesian3(),
    );
    const normal = Cesium.Ellipsoid.WGS84.geodeticSurfaceNormal(originCartesian, new Cesium.Cartesian3());
    const plane = new Cesium.Plane(normal, -Cesium.Cartesian3.dot(normal, point));
    const hit = Cesium.IntersectionTests.rayPlane(ray, plane, new Cesium.Cartesian3());
    return hit && [hit.x, hit.y, hit.z].every(Number.isFinite) ? hit : undefined;
  };
  const visibleGroundHeightAt = (point: Cartesian3): number => {
    const cartographic = Cesium.Cartographic.fromCartesian(point);
    if (!cartographic || !Number.isFinite(cartographic.longitude) || !Number.isFinite(cartographic.latitude)) return 0;
    const geo = {
      lng: (cartographic.longitude * 180) / Math.PI,
      lat: (cartographic.latitude * 180) / Math.PI,
    };
    const triangles = worldTerrainTrianglesRef.current;
    const index = terrainIndexFor(triangles);
    const key = `${Math.round(geo.lng * 1e6)}:${Math.round(geo.lat * 1e6)}`;
    const mission = missionRef.current;
    const cachedGround = index.groundHeightMemo.get(key);
    if (cachedGround?.mission === mission) return cachedGround.height;
    const enu = lngLatToEnu(geo.lng, geo.lat, missionOrigin(missionRef.current));
    let groundHeight = missionGroundElevation(
      viewer,
      Cesium,
      missionRef.current,
      missionOrigin(missionRef.current),
      enu,
    );
    // Local terrain fixtures are mesh overlays rather than Cesium
    // terrain tiles, so include their radial surface intersection.
    if (triangles.length) {
      const lng = cartographic.longitude;
      const lat = cartographic.latitude;
      if (lng >= index.minLng && lng <= index.maxLng && lat >= index.minLat && lat <= index.maxLat) {
        const x =
          index.maxLng === index.minLng
            ? 0
            : Math.min(
                index.columns - 1,
                Math.floor(((lng - index.minLng) / (index.maxLng - index.minLng)) * index.columns),
              );
        const y =
          index.maxLat === index.minLat
            ? 0
            : Math.min(index.rows - 1, Math.floor(((lat - index.minLat) / (index.maxLat - index.minLat)) * index.rows));
        let hitHeight = index.hitHeightMemo.get(key);
        if (hitHeight === undefined) {
          const normal = Cesium.Ellipsoid.WGS84.geodeticSurfaceNormal(point, normalScratch);
          Cesium.Cartesian3.multiplyByScalar(normal, 10000, directionScratch);
          Cesium.Cartesian3.add(point, directionScratch, originScratch);
          Cesium.Cartesian3.negate(normal, directionScratch);
          const ray = { origin: originScratch, direction: directionScratch };
          hitHeight = Number.NEGATIVE_INFINITY;
          for (const triangle of index.cells[y * index.columns + x] ?? []) {
            const hit = Cesium.IntersectionTests.rayTriangle(
              ray,
              triangle[0],
              triangle[1],
              triangle[2],
              false,
              hitScratch,
            );
            if (!hit) continue;
            const hitCartographic = Cesium.Cartographic.fromCartesian(hit);
            if (Number.isFinite(hitCartographic.height)) hitHeight = Math.max(hitHeight, hitCartographic.height);
          }
          if (index.hitHeightMemo.size >= 256) index.hitHeightMemo.clear();
          index.hitHeightMemo.set(key, hitHeight);
        }
        if (Number.isFinite(hitHeight)) groundHeight = Math.max(groundHeight, hitHeight);
      }
    }
    const result = Number.isFinite(groundHeight) ? groundHeight : 0;
    if (index.groundHeightMemo.size >= 256) index.groundHeightMemo.clear();
    index.groundHeightMemo.set(key, { mission, height: result });
    return result;
  };

  /* Metres per screen pixel uses the current camera height and canvas height,
     clamped and floored exactly as the original drag math did. */
  const wpMetersPerPixel = () =>
    Math.max(
      0.02,
      Math.min(8, (viewer.camera.positionCartographic?.height ?? 100) / Math.max(1, viewer.canvas.clientHeight)),
    );

  const wpXyFromScreen = (clientX: number, clientY: number, planeZ: number): { x: number; y: number } | null => {
    const ray = viewer.camera.getPickRay(canvasPositionFromClient(clientX, clientY));
    if (!ray) return null;
    // Plane point: any ENU point at planeZ works; use the mission
    // centroid longitude/latitude for a stable local normal.
    const snap = missionRef.current;
    let cx = 0;
    let cy = 0;
    let n = 0;
    for (const w of snap.waypoints) {
      cx += w.x;
      cy += w.y;
      n += 1;
    }
    if (n === 0) {
      cx = snap.spawn.x;
      cy = snap.spawn.y;
      n = 1;
    }
    const gc = enuToLngLat(cx / n, cy / n, missionOrigin(missionRef.current));
    const planePoint = Cesium.Cartesian3.fromDegrees(gc.lng, gc.lat, planeZ);
    const normal = Cesium.Ellipsoid.WGS84.geodeticSurfaceNormal(planePoint, new Cesium.Cartesian3());
    const plane = new Cesium.Plane(normal, -Cesium.Cartesian3.dot(normal, planePoint));
    const hit = Cesium.IntersectionTests.rayPlane(ray, plane, new Cesium.Cartesian3());
    if (!hit || !Number.isFinite(hit.x)) return null;
    const carto = Cesium.Cartographic.fromCartesian(hit);
    if (!carto || !Number.isFinite(carto.longitude) || !Number.isFinite(carto.latitude)) return null;
    return lngLatToEnu(
      (carto.longitude * 180) / Math.PI,
      (carto.latitude * 180) / Math.PI,
      missionOrigin(missionRef.current),
    );
  };

  return {
    pickWorldTerrainSurface,
    pickVisibleSurface,
    pickHomeSurface,
    drawingPlaneAltitude,
    pickAtDrawingAltitude,
    pickAtFlatEnuAltitude,
    visibleGroundHeightAt,
    wpMetersPerPixel,
    wpXyFromScreen,
  };
}

/* Closest approach between a pick ray and interior segment j of a polyline
   (Ericson 5.1.9, restricted to interior parameter bounds so endpoints never
   trigger edge-hover). When Cesium SceneTransforms is available and `screen`
   context is provided, enforces screen-pixel accuracy along the edge too. */
export interface SegmentHoverScreenOptions {
  scene: Viewer["scene"];
  cursor: { x: number; y: number };
  maxDistancePx?: number;
  endpointClearancePx?: number;
  minSegmentPx?: number;
  interiorPadding?: number;
}

export function closestSegmentToRay(
  Cesium: CesiumNS,
  ray: { origin: Cartesian3; direction: Cartesian3 },
  count: number,
  endpoint: (index: number) => Cartesian3 | null,
  thresholdMeters: number,
  screen?: SegmentHoverScreenOptions,
): number | null {
  const o = ray.origin;
  const u = new Cesium.Cartesian3();
  const v = new Cesium.Cartesian3();
  const w0 = new Cesium.Cartesian3();
  const pRay = new Cesium.Cartesian3();
  const pSeg = new Cesium.Cartesian3();
  const scaled = new Cesium.Cartesian3();
  Cesium.Cartesian3.normalize(ray.direction, u);
  const interiorPadding = screen?.interiorPadding ?? 0.12;
  const worldToWindow = screen ? Cesium.SceneTransforms?.worldToWindowCoordinates : undefined;
  const useScreen = typeof worldToWindow === "function" && screen != null;
  const maxDistancePx = screen?.maxDistancePx ?? 10;
  const endpointClearancePx = screen?.endpointClearancePx ?? 14;
  const minSegmentPx = screen?.minSegmentPx ?? 28;
  let best = useScreen ? maxDistancePx : thresholdMeters;
  let closest: number | null = null;
  for (let j = 1; j < count; j += 1) {
    const A = endpoint(j - 1);
    const B = endpoint(j);
    if (!A || !B) continue;
    if (useScreen && screen) {
      const pA = worldToWindow(screen.scene, A);
      const pB = worldToWindow(screen.scene, B);
      if (!pA || !pB) continue;
      const segDx = pB.x - pA.x;
      const segDy = pB.y - pA.y;
      const segLenPx = Math.hypot(segDx, segDy);
      if (segLenPx < minSegmentPx) continue;
      const mx = screen.cursor.x;
      const my = screen.cursor.y;
      if (Math.hypot(mx - pA.x, my - pA.y) < endpointClearancePx) continue;
      if (Math.hypot(mx - pB.x, my - pB.y) < endpointClearancePx) continue;
      const tScreen = ((mx - pA.x) * segDx + (my - pA.y) * segDy) / (segLenPx * segLenPx);
      if (tScreen < interiorPadding || tScreen > 1 - interiorPadding) continue;
      const perpPx = Math.abs((mx - pA.x) * segDy - (my - pA.y) * segDx) / segLenPx;
      if (perpPx < best) {
        best = perpPx;
        closest = j;
      }
      continue;
    }
    Cesium.Cartesian3.subtract(B, A, v);
    Cesium.Cartesian3.subtract(o, A, w0);
    const a11 = Cesium.Cartesian3.dot(u, u);
    const a12 = -Cesium.Cartesian3.dot(u, v);
    const a22 = Cesium.Cartesian3.dot(v, v);
    const b1 = -Cesium.Cartesian3.dot(u, w0);
    const b2 = Cesium.Cartesian3.dot(v, w0);
    const det = a11 * a22 - a12 * a12;
    if (Math.abs(det) < 1e-12 || a22 < 1e-12) continue;
    const s = (b1 * a22 - b2 * a12) / det;
    const t = (a11 * b2 - a12 * b1) / det;
    if (s < 0 || t <= interiorPadding || t >= 1 - interiorPadding) continue;
    Cesium.Cartesian3.multiplyByScalar(u, s, scaled);
    Cesium.Cartesian3.add(o, scaled, pRay);
    Cesium.Cartesian3.multiplyByScalar(v, t, scaled);
    Cesium.Cartesian3.add(A, scaled, pSeg);
    const d = Cesium.Cartesian3.distance(pRay, pSeg);
    if (d < best) {
      best = d;
      closest = j;
    }
  }
  return closest;
}

/** Convert a Cesium pick ray into mission ENU meters matching createWorldModelFrame. */
export function getExclusionPickRay(Cesium: CesiumNS, origin: GeoOrigin, ray: Ray | undefined): SurfaceRay | null {
  if (!ray) return null;
  const enuOrigin = Cesium.Cartesian3.fromDegrees(origin.lng, origin.lat, 0);
  const enuFrame = Cesium.Transforms.eastNorthUpToFixedFrame(enuOrigin);
  const inverseEnu = Cesium.Matrix4.inverse(enuFrame, new Cesium.Matrix4());
  const localOrigin = Cesium.Matrix4.multiplyByPoint(inverseEnu, ray.origin, new Cesium.Cartesian3());
  const localDir = Cesium.Matrix4.multiplyByPointAsVector(inverseEnu, ray.direction, new Cesium.Cartesian3());
  const dirLen = Math.hypot(localDir.x, localDir.y, localDir.z);
  if (
    !Number.isFinite(localOrigin.x) ||
    !Number.isFinite(localOrigin.y) ||
    !Number.isFinite(localOrigin.z) ||
    !Number.isFinite(dirLen) ||
    dirLen <= 1e-12
  ) {
    return null;
  }
  return {
    origin: { x: localOrigin.x, y: localOrigin.y, z: localOrigin.z },
    direction: { x: localDir.x / dirLen, y: localDir.y / dirLen, z: localDir.z / dirLen },
  };
}
