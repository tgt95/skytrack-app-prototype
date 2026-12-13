import type { EnuPoint } from "@/domain/mission-model";

export interface Enu3D {
  x: number;
  y: number;
  z: number;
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
