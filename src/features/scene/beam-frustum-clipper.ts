import { getMockCameraRayEnu, type EnuPoint, type GimbalAngles } from "@/domain/mission-model";

export interface Enu3D {
  x: number;
  y: number;
  z: number;
}

const IMAGE_CORNERS = [
  { right: -1, imageUp: -1 },
  { right: 1, imageUp: -1 },
  { right: 1, imageUp: 1 },
  { right: -1, imageUp: 1 },
] as const;

const RELIEF_EPSILON_M = 0.1;

export function resolveCameraRaysEnu(
  forward: EnuPoint,
  gimbalAngles: GimbalAngles,
  beamFov: { tanHalfHfov: number; tanHalfVfov: number },
): { centerRay: Enu3D | null; boresightHoriz: EnuPoint; cornerRays: Enu3D[] } {
  const gimbalRot = { rollDeg: gimbalAngles.roll, yawDeg: gimbalAngles.yaw };
  const rawCenterRay = getMockCameraRayEnu(forward, gimbalAngles.pitch, 0, 0, gimbalRot);
  const centerRay = rawCenterRay ? normalizeRay3D(rawCenterRay) : null;
  const boresightHorizLen = centerRay ? Math.hypot(centerRay.x, centerRay.y) : 0;
  const boresightHoriz =
    centerRay && boresightHorizLen > 1e-4
      ? { x: centerRay.x / boresightHorizLen, y: centerRay.y / boresightHorizLen }
      : forward;
  const cornerRays: Enu3D[] = [];
  for (const corner of IMAGE_CORNERS) {
    const ray = getMockCameraRayEnu(
      forward,
      gimbalAngles.pitch,
      corner.right * beamFov.tanHalfHfov,
      corner.imageUp * beamFov.tanHalfVfov,
      gimbalRot,
    );
    if (ray) cornerRays.push(normalizeRay3D(ray));
  }
  return { centerRay, boresightHoriz, cornerRays };
}

/** Clip a convex 3D polygon against a linear half-space where signedDistance >= 0. */
function clipPolygonByHalfSpace(polygon: Enu3D[], signedDistance: (point: Enu3D) => number): Enu3D[] {
  if (polygon.length === 0) return [];
  const output: Enu3D[] = [];
  for (let i = 0; i < polygon.length; i += 1) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    if (!a || !b) continue;
    const da = signedDistance(a);
    const db = signedDistance(b);
    const inA = da >= -1e-6;
    const inB = db >= -1e-6;
    if (inA && inB) {
      output.push(b);
    } else if (inA && !inB) {
      const t = da / (da - db);
      output.push({
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        z: a.z + (b.z - a.z) * t,
      });
    } else if (!inA && inB) {
      const t = da / (da - db);
      output.push({
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        z: a.z + (b.z - a.z) * t,
      });
      output.push(b);
    }
  }
  const deduped: Enu3D[] = [];
  for (const pt of output) {
    const prev = deduped[deduped.length - 1];
    if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y, pt.z - prev.z) > 1e-4) {
      deduped.push(pt);
    }
  }
  if (deduped.length > 1) {
    const first = deduped[0];
    const last = deduped[deduped.length - 1];
    if (first && last && Math.hypot(first.x - last.x, first.y - last.y, first.z - last.z) <= 1e-4) {
      deduped.pop();
    }
  }
  return deduped;
}

function dedupeAndSortPlanarLoop(points: Enu3D[], project2D: (point: Enu3D) => { u: number; v: number }): Enu3D[] {
  const unique: Enu3D[] = [];
  for (const pt of points) {
    if (!unique.some((existing) => Math.hypot(pt.x - existing.x, pt.y - existing.y, pt.z - existing.z) <= 1e-2)) {
      unique.push(pt);
    }
  }
  if (unique.length < 3) return [];
  const projected = unique.map((pt) => ({ pt, ...project2D(pt) }));
  const cu = projected.reduce((sum, item) => sum + item.u, 0) / projected.length;
  const cv = projected.reduce((sum, item) => sum + item.v, 0) / projected.length;
  projected.sort((a, b) => Math.atan2(a.v - cv, a.u - cu) - Math.atan2(b.v - cv, b.u - cu));
  return projected.map((item) => item.pt);
}

export function normalizeRay3D(ray: Enu3D): Enu3D {
  const len = Math.hypot(ray.x, ray.y, ray.z);
  return len > 1e-9 ? { x: ray.x / len, y: ray.y / len, z: ray.z / len } : ray;
}

export function clipRayEndpoint(
  origin: Enu3D,
  ray: Enu3D,
  boresightHoriz: EnuPoint,
  groundZ: number,
  maxForwardM: number,
): Enu3D {
  const fwdProj = ray.x * boresightHoriz.x + ray.y * boresightHoriz.y;
  let t = fwdProj > 0.05 ? maxForwardM / fwdProj : Number.POSITIVE_INFINITY;
  if (ray.z < -0.005 && origin.z > groundZ) {
    t = Math.min(t, (origin.z - groundZ) / -ray.z);
  }
  if (!Number.isFinite(t)) {
    t = maxForwardM;
  }
  return {
    x: origin.x + ray.x * t,
    y: origin.y + ray.y * t,
    z: Math.max(groundZ, origin.z + ray.z * t),
  };
}

/** Clip a 4-corner frustum pyramid in ENU against groundZ and a flat forward cap. */
export function computeClippedSweepEnu(
  originEnu: Enu3D,
  cornerRays: Enu3D[],
  boresightHoriz: EnuPoint,
  groundZ: number,
  maxForwardM: number,
) {
  if (cornerRays.length !== 4) {
    return { rayEnds: [], faces: [], groundFootprint: [], farCap: [] };
  }
  const boresightRight = { x: boresightHoriz.y, y: -boresightHoriz.x };
  const reachM = Math.max(maxForwardM * 4, originEnu.z * 20, 2000);
  const farCornerPts = cornerRays.map((ray) => ({
    x: originEnu.x + ray.x * reachM,
    y: originEnu.y + ray.y * reachM,
    z: originEnu.z + ray.z * reachM,
  }));
  const faces: Enu3D[][] = [];
  const groundVertices: Enu3D[] = [];
  const capVertices: Enu3D[] = [];

  for (let i = 0; i < farCornerPts.length; i += 1) {
    const corner = farCornerPts[i];
    const nextCorner = farCornerPts[(i + 1) % farCornerPts.length];
    if (!corner || !nextCorner) continue;
    const tri = [originEnu, corner, nextCorner];
    const aboveGround = clipPolygonByHalfSpace(tri, (pt) => pt.z - groundZ);
    const bounded = clipPolygonByHalfSpace(
      aboveGround,
      (pt) => maxForwardM - ((pt.x - originEnu.x) * boresightHoriz.x + (pt.y - originEnu.y) * boresightHoriz.y),
    );
    if (bounded.length >= 3) {
      faces.push(bounded);
      for (const pt of bounded) {
        if (Math.abs(pt.z - groundZ) <= 1e-2) groundVertices.push(pt);
        const fwd = (pt.x - originEnu.x) * boresightHoriz.x + (pt.y - originEnu.y) * boresightHoriz.y;
        if (Math.abs(fwd - maxForwardM) <= 1e-1) capVertices.push(pt);
      }
    }
  }

  return {
    rayEnds: cornerRays.map((ray) => clipRayEndpoint(originEnu, ray, boresightHoriz, groundZ, maxForwardM)),
    faces,
    groundFootprint: dedupeAndSortPlanarLoop(groundVertices, (pt) => ({
      u: pt.x,
      v: pt.y,
    })),
    farCap: dedupeAndSortPlanarLoop(capVertices, (pt) => ({
      u: (pt.x - originEnu.x) * boresightRight.x + (pt.y - originEnu.y) * boresightRight.y,
      v: pt.z,
    })),
  };
}

export interface TerrainRayHit {
  point: Enu3D;
  hitGround: boolean;
}

export function hasZRelief(points: readonly Enu3D[], thresholdM = RELIEF_EPSILON_M): boolean {
  let minZ = Number.POSITIVE_INFINITY;
  let maxZ = Number.NEGATIVE_INFINITY;
  for (const pt of points) {
    if (pt.z < minZ) minZ = pt.z;
    if (pt.z > maxZ) maxZ = pt.z;
  }
  return Number.isFinite(minZ) && maxZ - minZ > thresholdM;
}

/** March a ray in world-Z ENU coordinates against an arbitrary ground height sampler. */
export function intersectRayWithTerrain(
  origin: Enu3D,
  ray: Enu3D,
  boresightHoriz: EnuPoint,
  maxForwardM: number,
  sampleWorldGroundZ: (x: number, y: number) => number,
): TerrainRayHit {
  const originGround = sampleWorldGroundZ(origin.x, origin.y);
  if (origin.z <= originGround) {
    return { point: { x: origin.x, y: origin.y, z: originGround }, hitGround: true };
  }
  const fwdProj = ray.x * boresightHoriz.x + ray.y * boresightHoriz.y;
  const tFwd = fwdProj > 0.05 ? maxForwardM / fwdProj : Number.POSITIVE_INFINITY;
  const tMax = Math.min(tFwd, Math.max(maxForwardM * 4, 1500));
  const step = Math.max(4, Math.min(20, tMax / 80));

  let tPrev = 0;
  let t = Math.min(step, tMax);
  while (t <= tMax + 1e-6) {
    const clampedT = Math.min(t, tMax);
    const x = origin.x + ray.x * clampedT;
    const y = origin.y + ray.y * clampedT;
    if (origin.z + ray.z * clampedT <= sampleWorldGroundZ(x, y)) {
      let lo = tPrev;
      let hi = clampedT;
      for (let iter = 0; iter < 10; iter += 1) {
        const mid = (lo + hi) * 0.5;
        const mx = origin.x + ray.x * mid;
        const my = origin.y + ray.y * mid;
        if (origin.z + ray.z * mid <= sampleWorldGroundZ(mx, my)) hi = mid;
        else lo = mid;
      }
      const hx = origin.x + ray.x * hi;
      const hy = origin.y + ray.y * hi;
      return { point: { x: hx, y: hy, z: sampleWorldGroundZ(hx, hy) }, hitGround: true };
    }
    if (clampedT >= tMax) break;
    tPrev = clampedT;
    t = Math.min(clampedT + step, tMax);
  }

  const ex = origin.x + ray.x * tMax;
  const ey = origin.y + ray.y * tMax;
  return {
    point: { x: ex, y: ey, z: Math.max(sampleWorldGroundZ(ex, ey), origin.z + ray.z * tMax) },
    hitGround: false,
  };
}

function sampleTerrainEdge(
  a: Enu3D,
  b: Enu3D,
  sampleWorldGroundZ: (x: number, y: number) => number,
  maxSegmentM = 12,
  maxSubdivisionsPerEdge = 16,
): Enu3D[] {
  const horizLen = Math.hypot(b.x - a.x, b.y - a.y);
  const n = Math.max(1, Math.min(maxSubdivisionsPerEdge, Math.ceil(horizLen / maxSegmentM)));
  const edge: Enu3D[] = [];
  for (let k = 0; k <= n; k += 1) {
    const u = k / n;
    const x = a.x + (b.x - a.x) * u;
    const y = a.y + (b.y - a.y) * u;
    edge.push({ x, y, z: sampleWorldGroundZ(x, y) });
  }
  return edge;
}

function sampleAirborneEdge(
  a: Enu3D,
  b: Enu3D,
  sampleWorldGroundZ: (x: number, y: number) => number,
  maxSegmentM = 12,
  maxSubdivisionsPerEdge = 16,
): Enu3D[] {
  const horizLen = Math.hypot(b.x - a.x, b.y - a.y);
  const n = Math.max(1, Math.min(maxSubdivisionsPerEdge, Math.ceil(horizLen / maxSegmentM)));
  const edge: Enu3D[] = [];
  for (let k = 0; k <= n; k += 1) {
    const u = k / n;
    const x = a.x + (b.x - a.x) * u;
    const y = a.y + (b.y - a.y) * u;
    const z = a.z + (b.z - a.z) * u;
    edge.push({ x, y, z: Math.max(sampleWorldGroundZ(x, y), z) });
  }
  return edge;
}

/** Subdivide closed polygon edges and drape vertices onto sampleWorldGroundZ. */
export function sampleTerrainEdgeLoop(
  corners: Enu3D[],
  sampleWorldGroundZ: (x: number, y: number) => number,
  maxSegmentM = 12,
  maxSubdivisionsPerEdge = 16,
): { loop: Enu3D[]; edges: Enu3D[][] } {
  const loop: Enu3D[] = [];
  const edges: Enu3D[][] = [];
  for (let i = 0; i < corners.length; i += 1) {
    const a = corners[i];
    const b = corners[(i + 1) % corners.length];
    if (!a || !b) continue;
    const edge = sampleTerrainEdge(a, b, sampleWorldGroundZ, maxSegmentM, maxSubdivisionsPerEdge);
    edges.push(edge);
    for (let k = 0; k < edge.length - 1; k += 1) {
      const pt = edge[k];
      if (pt) loop.push(pt);
    }
  }
  return { loop, edges };
}

function hasReliefAroundSweep(
  originWorld: Enu3D,
  originGround: number,
  hitPoints: Enu3D[],
  sampleWorldGroundZ: (x: number, y: number) => number,
): boolean {
  const check = (x: number, y: number) => Math.abs(sampleWorldGroundZ(x, y) - originGround) > RELIEF_EPSILON_M;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < hitPoints.length; i += 1) {
    const a = hitPoints[i];
    const b = hitPoints[(i + 1) % hitPoints.length];
    if (!a || !b) continue;
    if (check(a.x, a.y)) return true;
    if (check((originWorld.x + a.x) * 0.5, (originWorld.y + a.y) * 0.5)) return true;
    if (check((a.x + b.x) * 0.5, (a.y + b.y) * 0.5)) return true;
    cx += a.x;
    cy += a.y;
  }
  return hitPoints.length > 0 && check(cx / hitPoints.length, cy / hitPoints.length);
}

/** Sweep a 4-corner frustum against real terrain relief, preserving flat-plane clipping when terrain is level. */
export function computeTerrainSweepWorldEnu(
  originWorld: Enu3D,
  cornerRays: Enu3D[],
  boresightHoriz: EnuPoint,
  maxForwardM: number,
  sampleWorldGroundZ: (x: number, y: number) => number,
) {
  if (cornerRays.length !== 4) {
    return { rayEnds: [], faces: [], groundFootprint: [], farCap: [], hasTerrainRelief: false };
  }
  const originGround = sampleWorldGroundZ(originWorld.x, originWorld.y);
  const rayHits = cornerRays.map((ray) =>
    intersectRayWithTerrain(originWorld, ray, boresightHoriz, maxForwardM, sampleWorldGroundZ),
  );
  const rayEnds = rayHits.map((hit) => hit.point);
  if (!hasReliefAroundSweep(originWorld, originGround, rayEnds, sampleWorldGroundZ)) {
    const flat = computeClippedSweepEnu(originWorld, cornerRays, boresightHoriz, originGround, maxForwardM);
    return { ...flat, hasTerrainRelief: false };
  }

  if (rayHits.every((hit) => hit.hitGround)) {
    const { loop, edges } = sampleTerrainEdgeLoop(rayEnds, sampleWorldGroundZ);
    return {
      rayEnds,
      faces: edges.map((edge) => [originWorld, ...edge]),
      groundFootprint: loop,
      farCap: [],
      hasTerrainRelief: true,
    };
  }

  const boresightRight = { x: boresightHoriz.y, y: -boresightHoriz.x };
  const faces: Enu3D[][] = [];
  const groundVertices: Enu3D[] = [];
  const capVertices: Enu3D[] = [];

  for (let i = 0; i < 4; i += 1) {
    const j = (i + 1) % 4;
    const a = rayHits[i];
    const b = rayHits[j];
    const rayA = cornerRays[i];
    const rayB = cornerRays[j];
    if (!a || !b || !rayA || !rayB) continue;

    if (a.hitGround && b.hitGround) {
      const edgePts = sampleTerrainEdge(a.point, b.point, sampleWorldGroundZ);
      faces.push([originWorld, ...edgePts]);
      groundVertices.push(...edgePts);
    } else if (!a.hitGround && !b.hitGround) {
      const edgePts = sampleAirborneEdge(a.point, b.point, sampleWorldGroundZ);
      faces.push([originWorld, ...edgePts]);
      capVertices.push(a.point, b.point);
    } else {
      const horizLen = Math.hypot(b.point.x - a.point.x, b.point.y - a.point.y);
      const n = Math.max(4, Math.min(16, Math.ceil(horizLen / 12)));
      const edgePts: Enu3D[] = [];
      for (let k = 0; k <= n; k += 1) {
        const hit =
          k === 0
            ? a
            : k === n
              ? b
              : intersectRayWithTerrain(
                  originWorld,
                  normalizeRay3D({
                    x: rayA.x + (rayB.x - rayA.x) * (k / n),
                    y: rayA.y + (rayB.y - rayA.y) * (k / n),
                    z: rayA.z + (rayB.z - rayA.z) * (k / n),
                  }),
                  boresightHoriz,
                  maxForwardM,
                  sampleWorldGroundZ,
                );
        edgePts.push(hit.point);
        if (hit.hitGround) groundVertices.push(hit.point);
        else capVertices.push(hit.point);
      }
      faces.push([originWorld, ...edgePts]);
    }
  }

  return {
    rayEnds,
    faces,
    groundFootprint: dedupeAndSortPlanarLoop(groundVertices, (pt) => ({ u: pt.x, v: pt.y })),
    farCap: dedupeAndSortPlanarLoop(capVertices, (pt) => ({
      u: (pt.x - originWorld.x) * boresightRight.x + (pt.y - originWorld.y) * boresightRight.y,
      v: pt.z,
    })),
    hasTerrainRelief: true,
  };
}

/** Intersect all 4 camera corner rays with terrain and return a subdivided ground footprint loop. */
export function projectTerrainFootprintLoop(
  originWorld: Enu3D,
  cornerRays: Enu3D[],
  boresightHoriz: EnuPoint,
  maxForwardM: number,
  sampleWorldGroundZ: (x: number, y: number) => number,
): { corners: Enu3D[]; loop: Enu3D[]; edges: Enu3D[][]; hasRelief: boolean } | null {
  if (cornerRays.length !== 4) return null;
  const footprintMaxForwardM = Math.max(maxForwardM, 800);
  const hits = cornerRays.map((ray) =>
    intersectRayWithTerrain(originWorld, ray, boresightHoriz, footprintMaxForwardM, sampleWorldGroundZ),
  );
  if (hits.some((hit) => !hit.hitGround)) return null;
  const corners = hits.map((hit) => hit.point);
  const { loop, edges } = sampleTerrainEdgeLoop(corners, sampleWorldGroundZ);
  return { corners, loop, edges, hasRelief: hasZRelief(loop) };
}
