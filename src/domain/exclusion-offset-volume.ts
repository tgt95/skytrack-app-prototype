import type { SurfaceTriangle, SurfaceVector3, WorldSurfaceMesh } from "./exclusion-surface-types";
import type { OffsetResult, ResolvedNumericMesh, SelectedSurfacePatch } from "./exclusion-placement-types";
import { queryWorldSurfaceRay } from "./exclusion-surface-query";
import {
  clipSurfaceHalfSpace,
  clipSurfaceToConvex,
  sameSurfaceIdentity,
  projectedArea,
  surfaceMeshTopology,
  triangulatePlacementRing,
} from "./exclusion-surface-patch";

const EPS = 1e-8;
const verticesOf = (t: SurfaceTriangle) => [t.a, t.b, t.c];
const provenance = (t: SurfaceTriangle) => `${t.primitiveId}:${t.triangleIndex}`;
/** Closed, outward-wound prism. Bottom/top share the original footprint's vertices. */
function buildPrism(patch: SelectedSurfacePatch, base: number, top: number): ResolvedNumericMesh {
  const boundary = patch.boundary,
    n = boundary.length;
  const vertices: SurfaceVector3[] = [
    ...boundary.map((p) => ({ ...p, z: base })),
    ...boundary.map((p) => ({ ...p, z: top })),
  ];
  const indices: number[] = [];
  for (const triangle of patch.footprintTriangles) {
    const [a, b, c] = triangle.map((p) => boundary.findIndex((q) => q.x === p.x && q.y === p.y));
    if (a === undefined || b === undefined || c === undefined || Math.min(a, b, c) < 0)
      throw new Error("Patch footprint triangulation is inconsistent.");
    indices.push(c, b, a, a + n, b + n, c + n);
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    indices.push(i, j, j + n, i, j + n, i + n);
  }
  return { frame: "MISSION_ENU_METERS", vertices, indices };
}
function pointInsideClosedComponent(
  mesh: WorldSurfaceMesh,
  triangles: readonly SurfaceTriangle[],
  point: SurfaceVector3,
): boolean | null {
  // Repeat independent non-axis-aligned directions; disagreeing parity is unresolved.
  const parities: boolean[] = [];
  for (const direction of [
    { x: 1, y: 0.371, z: 0.127 },
    { x: 0.193, y: 1, z: 0.419 },
    { x: 0.311, y: 0.229, z: 1 },
  ]) {
    const distances: number[] = [];
    for (const triangle of triangles) {
      const result = queryWorldSurfaceRay(
        { ...mesh, triangles: [triangle] },
        { origin: point, direction },
        { minDistanceM: EPS },
      );
      if (!result.ok) return null;
      if (result.hit) distances.push(result.hit.distanceM);
    }
    distances.sort((a, b) => a - b);
    const unique = distances.filter((d, i) => i === 0 || d - (distances[i - 1] ?? 0) > EPS);
    parities.push(unique.length % 2 === 1);
  }
  return parities.every((p) => p === parities[0]) ? (parities[0] ?? false) : null;
}
/** Exact flat-base Offset over a certified support patch; other-layer contact blocks the result.
 * Reference numeric implementation, not a general solid validator. Ambiguous enclosure fails closed.
 */
export function resolveOffsetVolume(
  world: WorldSurfaceMesh,
  patch: SelectedSurfacePatch,
  minimumGapM: number,
  heightM: number,
): OffsetResult {
  const fail = (
    code: Extract<OffsetResult, { ok: false }>["diagnostic"]["code"],
    message: string,
    collisions?: readonly string[],
  ): OffsetResult => ({ ok: false, diagnostic: { code, message }, ...(collisions ? { collisions } : {}) });
  if (!Number.isFinite(minimumGapM) || minimumGapM < 0 || !Number.isFinite(heightM) || heightM <= 0)
    return fail("INVALID_SETTINGS", "Minimum gap must be nonnegative and Zone height positive.");
  if (!sameSurfaceIdentity(world.identity, patch.identity))
    return fail("STALE_WORLD", "Selected support belongs to another World revision or transform.");
  const footprint = triangulatePlacementRing(patch.boundary);
  if (
    !footprint ||
    !Number.isFinite(patch.minZ) ||
    !Number.isFinite(patch.maxZ) ||
    patch.minZ > patch.maxZ ||
    !patch.clippedTriangles.length
  )
    return fail("INVALID_FOOTPRINT", "Selected support patch is not certified.");
  if (
    world.frame !== "MISSION_ENU_METERS" ||
    patch.frame !== "MISSION_ENU_METERS" ||
    world.triangles.some((t) => verticesOf(t).some((p) => ![p.x, p.y, p.z].every(Number.isFinite)))
  )
    return fail("INVALID_MESH", "World must contain finite mission ENU triangles.");
  if (world.triangles.length > 20_000 || world.triangles.length * footprint.triangles.length > 500_000)
    return fail("GEOMETRY_BUDGET", "Offset obstruction query budget exceeded.");
  const baseZ = patch.maxZ + minimumGapM,
    topZ = baseZ + heightM;
  if (!Number.isFinite(topZ) || topZ <= baseZ)
    return fail("INVALID_SETTINGS", "Offset bounds are not finite or numerically distinguishable.");
  const selected = new Set(patch.sourceTriangleIndices);
  if ([...selected].some((i) => !Number.isInteger(i) || i < 0 || i >= world.triangles.length))
    return fail("STALE_WORLD", "Selected triangle indices are no longer available.");
  const selectedKeys = new Set([...patch.clippedTriangles, ...(patch.riserTriangles ?? [])].map(provenance));
  if (
    [...selected].some((i) => {
      const t = world.triangles[i];
      return !t || !selectedKeys.has(provenance(t));
    })
  )
    return fail("STALE_WORLD", "Selected triangle provenance has changed.");
  const minX = Math.min(...patch.boundary.map((p) => p.x)),
    maxX = Math.max(...patch.boundary.map((p) => p.x));
  const minY = Math.min(...patch.boundary.map((p) => p.y)),
    maxY = Math.max(...patch.boundary.map((p) => p.y));
  const topology = surfaceMeshTopology(world.triangles);
  const supportContacts = new Set(selected);
  for (const index of selected)
    for (const neighbor of topology.neighbors[index] ?? []) {
      const triangle = world.triangles[neighbor];
      if (!triangle) continue;
      const projected =
        (triangle.b.x - triangle.a.x) * (triangle.c.y - triangle.a.y) -
        (triangle.b.y - triangle.a.y) * (triangle.c.x - triangle.a.x);
      const interiorOverlap = footprint.triangles.some(
        (clip) => Math.abs(projectedArea(clipSurfaceToConvex(verticesOf(triangle), clip))) > patch.areaToleranceM2,
      );
      if (
        Math.abs(projected) > EPS &&
        projected * patch.seed.normal.z > 0 &&
        !interiorOverlap &&
        verticesOf(triangle).every((p) => p.z <= patch.maxZ + EPS)
      )
        supportContacts.add(neighbor);
    }
  const collisions = new Set<string>();
  world.triangles.forEach((triangle, index) => {
    if (supportContacts.has(index)) return;
    const points = verticesOf(triangle);
    if (
      Math.max(...points.map((p) => p.x)) < minX - EPS ||
      Math.min(...points.map((p) => p.x)) > maxX + EPS ||
      Math.max(...points.map((p) => p.y)) < minY - EPS ||
      Math.min(...points.map((p) => p.y)) > maxY + EPS ||
      Math.max(...points.map((p) => p.z)) < baseZ - EPS ||
      Math.min(...points.map((p) => p.z)) > topZ + EPS
    )
      return;
    for (const clip of footprint.triangles) {
      let clipped = clipSurfaceToConvex(points, clip);
      clipped = clipSurfaceHalfSpace(clipped, (p) => p.z - baseZ);
      clipped = clipSurfaceHalfSpace(clipped, (p) => topZ - p.z);
      if (clipped.length) {
        collisions.add(provenance(triangle));
        break;
      }
    }
  });
  if (collisions.size)
    return fail("OTHER_LAYER_COLLISION", "Offset volume contacts another World surface.", [...collisions]);
  const first = footprint.triangles[0];
  if (!first) return fail("INVALID_FOOTPRINT", "Footprint triangulation is empty.");
  const sample = {
    x: (first[0].x + first[1].x + first[2].x) / 3,
    y: (first[0].y + first[1].y + first[2].y) / 3,
    z: (baseZ + topZ) / 2,
  };
  for (let i = 0; i < topology.components.length; i++) {
    const component = topology.components[i];
    if (!component || component.every((index) => selected.has(index))) continue;
    const triangles = component.flatMap((index) => {
      const t = world.triangles[index];
      return t ? [t] : [];
    });
    const points = triangles.flatMap(verticesOf);
    if (
      !points.length ||
      sample.x < Math.min(...points.map((p) => p.x)) - EPS ||
      sample.x > Math.max(...points.map((p) => p.x)) + EPS ||
      sample.y < Math.min(...points.map((p) => p.y)) - EPS ||
      sample.y > Math.max(...points.map((p) => p.y)) + EPS ||
      sample.z < Math.min(...points.map((p) => p.z)) - EPS ||
      sample.z > Math.max(...points.map((p) => p.z)) + EPS
    )
      continue;
    if (!topology.closed[i])
      return fail("UNRESOLVED_CONTAINMENT", "An open World component may enclose the Offset volume.");
    // Edge incidence alone does not prove a non-self-intersecting solid. Reject enclosure-like
    // components conservatively even when parity says outside; a solid-certified adapter can refine this.
    const inside = pointInsideClosedComponent(world, triangles, sample);
    if (inside === true)
      return fail(
        "OTHER_LAYER_COLLISION",
        "Offset volume lies inside a closed World component.",
        triangles.map(provenance),
      );
    return fail("UNRESOLVED_CONTAINMENT", "World component solid validity is not certified for containment.");
  }
  const numericPatch = { ...patch, boundary: footprint.ring, footprintTriangles: footprint.triangles };
  return {
    ok: true,
    volume: {
      mode: "offset",
      baseZ,
      topZ,
      minimumGapM,
      heightM,
      selection: patch,
      mesh: buildPrism(numericPatch, baseZ, topZ),
    },
  };
}
