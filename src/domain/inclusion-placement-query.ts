import type { AvoidZone, EnuPoint, EnuVec, StudioMission } from "./mission-types";
import { adjacentPairs, pointOnOrInsideRing, ringEdges } from "./area-scan";
import { checkPlacedExclusionReady } from "./avoid-detour";
import type { ExclusionPlacementRecordDiagnostic } from "./exclusion-placement-record";

export type PlacedPointHitResult =
  | { readonly ok: true; readonly hit: boolean }
  | { readonly ok: false; readonly diagnostic: ExclusionPlacementRecordDiagnostic };
export type PlacedSegmentHitResult = PlacedPointHitResult;
import {
  classifyExclusionSolidPoint,
  intersectExclusionSolidSegment,
  type ExclusionSolidMesh,
} from "./exclusion-solid-query";
import { missionPointToSurfaceEnu } from "./exclusion-coordinate-frame";
import type { SurfaceVector3 } from "./exclusion-surface-types";

const queryFailure = (message: string): { ok: false; diagnostic: ExclusionPlacementRecordDiagnostic } => ({
  ok: false,
  diagnostic: { code: "INVALID_QUERY", message },
});

function segmentSurfaceCuts(mesh: ExclusionSolidMesh, a: SurfaceVector3, b: SurfaceVector3): number[] {
  const direction = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
  const dot = (left: SurfaceVector3, right: SurfaceVector3) => left.x * right.x + left.y * right.y + left.z * right.z;
  const subtract = (left: SurfaceVector3, right: SurfaceVector3) => ({
    x: left.x - right.x,
    y: left.y - right.y,
    z: left.z - right.z,
  });
  const cross = (left: SurfaceVector3, right: SurfaceVector3) => ({
    x: left.y * right.z - left.z * right.y,
    y: left.z * right.x - left.x * right.z,
    z: left.x * right.y - left.y * right.x,
  });
  const cuts: number[] = [];
  for (let offset = 0; offset < mesh.indices.length; offset += 3) {
    const first = mesh.vertices[mesh.indices[offset] ?? -1];
    const second = mesh.vertices[mesh.indices[offset + 1] ?? -1];
    const third = mesh.vertices[mesh.indices[offset + 2] ?? -1];
    if (!first || !second || !third) continue;
    const edge1 = subtract(second, first);
    const edge2 = subtract(third, first);
    const p = cross(direction, edge2);
    const determinant = dot(edge1, p);
    if (Math.abs(determinant) <= 1e-12) continue;
    const inverse = 1 / determinant;
    const fromFirst = subtract(a, first);
    const u = dot(fromFirst, p) * inverse;
    if (u < 0 || u > 1) continue;
    const q = cross(fromFirst, edge1);
    const v = dot(direction, q) * inverse;
    if (v < 0 || u + v > 1) continue;
    const t = dot(edge2, q) * inverse;
    if (t > 0 && t < 1) cuts.push(t);
  }
  return cuts;
}

export function pointInZoneFootprint(point: EnuPoint, zone: AvoidZone): boolean {
  if (zone.shape === "cylinder" && zone.center && typeof zone.radiusM === "number")
    return Math.hypot(point.x - zone.center.x, point.y - zone.center.y) <= zone.radiusM;
  return pointOnOrInsideRing(point, zone.points);
}

function segmentCutsAtEdge(a: EnuPoint, b: EnuPoint, c: EnuPoint, d: EnuPoint): number | null {
  const rx = b.x - a.x;
  const ry = b.y - a.y;
  const sx = d.x - c.x;
  const sy = d.y - c.y;
  const denominator = rx * sy - ry * sx;
  if (Math.abs(denominator) < 1e-9) return null;
  const t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / denominator;
  const u = ((c.x - a.x) * ry - (c.y - a.y) * rx) / denominator;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
}

function segmentFootprintCuts(a: EnuPoint, b: EnuPoint, zone: AvoidZone): number[] | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (zone.shape === "cylinder") {
    if (!zone.center || typeof zone.radiusM !== "number" || zone.radiusM < 0) return null;
    const ox = a.x - zone.center.x;
    const oy = a.y - zone.center.y;
    const aa = dx * dx + dy * dy;
    const bb = 2 * (ox * dx + oy * dy);
    const cc = ox * ox + oy * oy - zone.radiusM * zone.radiusM;
    const cuts = [0, 1];
    if (aa > 0) {
      const discriminant = bb * bb - 4 * aa * cc;
      if (discriminant >= 0) {
        const root = Math.sqrt(discriminant);
        for (const t of [(-bb - root) / (2 * aa), (-bb + root) / (2 * aa)]) if (t > 0 && t < 1) cuts.push(t);
      }
    }
    return cuts;
  }
  const cuts = [0, 1];
  for (const { current, next } of ringEdges(zone.points)) {
    const t = segmentCutsAtEdge(a, b, current, next);
    if (t !== null) cuts.push(t);
  }
  return cuts;
}

/** Check an entire XY segment against a polygon ring or cylinder footprint. */
export function segmentInZoneFootprint(a: EnuPoint, b: EnuPoint, zone: AvoidZone): boolean {
  const cuts = segmentFootprintCuts(a, b, zone);
  if (!cuts) return false;
  return segmentFootprintParameters(cuts).every((t) =>
    pointInZoneFootprint({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, zone),
  );
}

function segmentFootprintParameters(cuts: number[]): number[] {
  cuts.sort((left, right) => left - right);
  const unique = cuts.filter((cut, index) => index === 0 || cut - (cuts[index - 1] ?? cut) > 1e-8);
  return [...unique, ...[...adjacentPairs(unique)].map(([previous, current]) => (previous + current) / 2)];
}

export function pointInInclusionVolume(point: EnuVec, zone: AvoidZone): boolean {
  const bottom = zone.baseAltM ?? 0;
  return pointInZoneFootprint(point, zone) && point.z >= bottom && point.z <= bottom + (zone.heightM ?? 120);
}

export function segmentInInclusionVolume(a: EnuVec, b: EnuVec, zone: AvoidZone): boolean {
  const cuts = segmentFootprintCuts(a, b, zone);
  if (!cuts) return false;
  const bottom = zone.baseAltM ?? 0;
  const top = bottom + (zone.heightM ?? 120);
  if (b.z !== a.z)
    for (const altitude of [bottom, top]) {
      const t = (altitude - a.z) / (b.z - a.z);
      if (t > 0 && t < 1) cuts.push(t);
    }
  cuts.sort((left, right) => left - right);
  const unique = cuts.filter((cut, index) => index === 0 || cut - (cuts[index - 1] ?? cut) > 1e-8);
  const at = (t: number): EnuVec => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });
  return (
    unique.every((t) => pointInInclusionVolume(at(t), zone)) &&
    [...adjacentPairs(unique)].every(([previous, current]) =>
      pointInInclusionVolume(at((previous + current) / 2), zone),
    )
  );
}

/** Query a placed Inclusion volume in the resolved surface frame. */
export function isPointInsidePlacedInclusion(
  point: EnuVec,
  zone: AvoidZone,
  mission: StudioMission,
): PlacedPointHitResult {
  const ready = checkPlacedExclusionReady(mission, zone);
  if (!ready.ok) return { ok: false, diagnostic: ready.diagnostic };
  const resolved = ready.placement.resolved;
  if (!resolved)
    return {
      ok: false,
      diagnostic: { code: "UNRESOLVED_PLACEMENT", message: "Inclusion zone placement geometry is missing." },
    };
  if (point.z < 0) return { ok: true, hit: false };
  try {
    const surfacePoint = missionPointToSurfaceEnu(mission, point);
    const classified = classifyExclusionSolidPoint(resolved.mesh, surfacePoint);
    if (!classified.ok) return queryFailure(classified.diagnostic.message);
    if (
      classified.location === "OUTSIDE" &&
      zone.placement?.mode === "surface" &&
      point.z >= 0 &&
      pointInZoneFootprint(point, zone) &&
      surfacePoint.z <= resolved.topZ + 1e-6
    ) {
      const height = zone.heightM ?? resolved.topZ - resolved.bottomZ;
      const sampleZ = resolved.topZ - Math.min(0.5, Math.max(1e-3, height * 0.25));
      const column = classifyExclusionSolidPoint(resolved.mesh, { ...surfacePoint, z: sampleZ });
      if (!column.ok) return queryFailure(column.diagnostic.message);
      if (column.location !== "OUTSIDE") return { ok: true, hit: true };
    }
    return { ok: true, hit: classified.location !== "OUTSIDE" };
  } catch {
    return queryFailure("The rendered mission point could not be resolved.");
  }
}

/** Check endpoints and every interval midpoint so a segment cannot escape a concave solid. */
export function isSegmentInsidePlacedInclusion(
  a: EnuVec,
  b: EnuVec,
  zone: AvoidZone,
  mission: StudioMission,
): PlacedSegmentHitResult {
  const ready = checkPlacedExclusionReady(mission, zone);
  if (!ready.ok) return { ok: false, diagnostic: ready.diagnostic };
  const resolved = ready.placement.resolved;
  if (!resolved)
    return {
      ok: false,
      diagnostic: { code: "UNRESOLVED_PLACEMENT", message: "Inclusion zone placement geometry is missing." },
    };
  if (a.z < 0 || b.z < 0) return { ok: true, hit: false };
  const mesh = resolved.mesh;
  let surfaceA: SurfaceVector3;
  let surfaceB: SurfaceVector3;
  try {
    surfaceA = missionPointToSurfaceEnu(mission, a);
    surfaceB = missionPointToSurfaceEnu(mission, b);
  } catch {
    return queryFailure("The rendered mission segment could not be resolved.");
  }
  const insideA = classifyExclusionSolidPoint(mesh, surfaceA);
  if (!insideA.ok) return queryFailure(insideA.diagnostic.message);
  const insideB = classifyExclusionSolidPoint(mesh, surfaceB);
  if (!insideB.ok) return queryFailure(insideB.diagnostic.message);
  const pitFallback = (): boolean => {
    if (
      zone.placement?.mode !== "surface" ||
      a.z < 0 ||
      b.z < 0 ||
      !segmentInZoneFootprint(a, b, zone) ||
      Math.max(surfaceA.z, surfaceB.z) > resolved.topZ + 1e-6
    )
      return false;
    const cuts = segmentFootprintCuts(a, b, zone);
    if (!cuts) return false;
    return segmentFootprintParameters(cuts).every((t) => {
      const result = isPointInsidePlacedInclusion(
        { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t },
        zone,
        mission,
      );
      return result.ok && result.hit;
    });
  };
  if (insideA.location === "OUTSIDE" || insideB.location === "OUTSIDE") return { ok: true, hit: pitFallback() };
  const intersections = intersectExclusionSolidSegment(mesh, surfaceA, surfaceB);
  if (!intersections.ok) return queryFailure(intersections.diagnostic.message);
  const cuts = [0, 1, ...segmentSurfaceCuts(mesh, surfaceA, surfaceB)].sort((left, right) => left - right);
  const unique = cuts.filter((cut, index) => index === 0 || cut - (cuts[index - 1] ?? cut) > 1e-8);
  for (let index = 1; index < unique.length; index += 1) {
    const previous = unique[index - 1];
    const current = unique[index];
    if (previous === undefined || current === undefined) continue;
    const t = (previous + current) / 2;
    const midpoint = {
      x: surfaceA.x + (surfaceB.x - surfaceA.x) * t,
      y: surfaceA.y + (surfaceB.y - surfaceA.y) * t,
      z: surfaceA.z + (surfaceB.z - surfaceA.z) * t,
    };
    const classified = classifyExclusionSolidPoint(mesh, midpoint);
    if (!classified.ok) return queryFailure(classified.diagnostic.message);
    if (classified.location === "OUTSIDE") return { ok: true, hit: pitFallback() };
  }
  return { ok: true, hit: true };
}
