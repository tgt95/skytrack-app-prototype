import { clipSurfaceHalfSpace, clipSurfaceToConvex } from "./exclusion-surface-clipping";
export { clipSurfaceHalfSpace, clipSurfaceToConvex } from "./exclusion-surface-clipping";
import { extendStepSupport } from "./exclusion-step-support";
import type {
  SurfaceHit,
  SurfaceMeshIdentity,
  SurfaceTriangle,
  SurfaceVector3,
  WorldSurfaceMesh,
} from "./exclusion-surface-types";
import type { PatchResult, PlacementPoint2, SelectedSurfacePatch } from "./exclusion-placement-types";

/** Local meter-scale reference budgets. Weld = 1 micrometer; projected arithmetic uses 1e-10 m². */
export const SURFACE_WELD_M = 1e-6;
const EPS = 1e-10;
const MAX_TRIANGLES = 20_000;
const MAX_PIECES = 4096;
const cross2 = (a: PlacementPoint2, b: PlacementPoint2, c: PlacementPoint2) =>
  (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
export function projectedArea(points: readonly PlacementPoint2[]): number {
  const origin = points[0];
  if (!origin) return 0;
  let area = 0;
  for (let i = 1; i + 1 < points.length; i++) {
    const a = points[i],
      b = points[i + 1];
    if (a && b) area += cross2(origin, a, b);
  }
  return area / 2;
}
const finite = (p: SurfaceVector3) => [p.x, p.y, p.z].every(Number.isFinite);
const trianglePoints = (t: SurfaceTriangle) => [t.a, t.b, t.c];
export function sameSurfaceIdentity(a: SurfaceMeshIdentity, b: SurfaceMeshIdentity): boolean {
  return ["worldId", "revisionId", "assetId", "transformKey"].every(
    (key) => a[key as keyof SurfaceMeshIdentity] === b[key as keyof SurfaceMeshIdentity],
  );
}
const onSegment = (p: PlacementPoint2, a: PlacementPoint2, b: PlacementPoint2) =>
  Math.abs(cross2(a, b, p)) <= EPS &&
  p.x >= Math.min(a.x, b.x) - EPS &&
  p.x <= Math.max(a.x, b.x) + EPS &&
  p.y >= Math.min(a.y, b.y) - EPS &&
  p.y <= Math.max(a.y, b.y) + EPS;
function segmentsMeet(a: PlacementPoint2, b: PlacementPoint2, c: PlacementPoint2, d: PlacementPoint2): boolean {
  const abC = cross2(a, b, c),
    abD = cross2(a, b, d),
    cdA = cross2(c, d, a),
    cdB = cross2(c, d, b);
  return (
    (abC * abD < 0 && cdA * cdB < 0) ||
    onSegment(c, a, b) ||
    onSegment(d, a, b) ||
    onSegment(a, c, d) ||
    onSegment(b, c, d)
  );
}
/** Rejects repeated vertices and intersecting edges; removes redundant straight-edge corners. */
export function triangulatePlacementRing(
  input: readonly PlacementPoint2[],
): { ring: PlacementPoint2[]; triangles: [PlacementPoint2, PlacementPoint2, PlacementPoint2][] } | null {
  if (input.length < 3 || input.length > 128 || input.some((p) => ![p.x, p.y].every(Number.isFinite))) return null;
  const ring = input.map((p) => ({ x: p.x, y: p.y }));
  for (let i = 0; i < ring.length; i++)
    for (let j = i + 1; j < ring.length; j++) {
      const a = ring[i],
        b = ring[j];
      if (a && b && Math.hypot(a.x - b.x, a.y - b.y) <= SURFACE_WELD_M) return null;
    }
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i],
      b = ring[(i + 1) % ring.length],
      previous = ring[(i + ring.length - 1) % ring.length];
    if (!a || !b || !previous) return null;
    if (Math.abs(cross2(previous, a, b)) <= EPS && !onSegment(a, previous, b)) return null;
    for (let j = i + 1; j < ring.length; j++) {
      if (j === i + 1 || (i === 0 && j === ring.length - 1)) continue;
      const c = ring[j],
        d = ring[(j + 1) % ring.length];
      if (c && d && segmentsMeet(a, b, c, d)) return null;
    }
  }
  if (!Number.isFinite(projectedArea(ring)) || Math.abs(projectedArea(ring)) <= EPS) return null;
  let simplified = true;
  while (simplified && ring.length > 3) {
    simplified = false;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[(i + ring.length - 1) % ring.length],
        b = ring[i],
        c = ring[(i + 1) % ring.length];
      if (a && b && c && Math.abs(cross2(a, b, c)) <= EPS) {
        ring.splice(i, 1);
        simplified = true;
        break;
      }
    }
  }
  if (projectedArea(ring) < 0) ring.reverse();
  const remaining = [...ring],
    triangles: [PlacementPoint2, PlacementPoint2, PlacementPoint2][] = [];
  while (remaining.length > 3) {
    let found = false;
    for (let i = 0; i < remaining.length; i++) {
      const a = remaining[(i + remaining.length - 1) % remaining.length],
        b = remaining[i],
        c = remaining[(i + 1) % remaining.length];
      if (!a || !b || !c || cross2(a, b, c) <= EPS) continue;
      if (
        remaining.some(
          (p) =>
            p !== a &&
            p !== b &&
            p !== c &&
            cross2(a, b, p) >= -EPS &&
            cross2(b, c, p) >= -EPS &&
            cross2(c, a, p) >= -EPS,
        )
      )
        continue;
      triangles.push([a, b, c]);
      remaining.splice(i, 1);
      found = true;
      break;
    }
    if (!found) return null;
  }
  const [a, b, c] = remaining;
  if (!a || !b || !c) return null;
  triangles.push([a, b, c]);
  return { ring, triangles };
}
/** Geometric shared-edge welding; proximity checks include neighboring hash buckets. No source mutation. */
export function surfaceMeshTopology(triangles: readonly SurfaceTriangle[]): {
  neighbors: number[][];
  components: number[][];
  closed: boolean[];
} {
  const points: SurfaceVector3[] = [],
    buckets = new Map<string, number[]>(),
    edges = new Map<string, { triangle: number; direction: number }[]>();
  const vertex = (p: SurfaceVector3) => {
    const cell = [Math.floor(p.x / SURFACE_WELD_M), Math.floor(p.y / SURFACE_WELD_M), Math.floor(p.z / SURFACE_WELD_M)];
    for (let x = -1; x <= 1; x++)
      for (let y = -1; y <= 1; y++)
        for (let z = -1; z <= 1; z++)
          for (const id of buckets.get(`${(cell[0] ?? 0) + x},${(cell[1] ?? 0) + y},${(cell[2] ?? 0) + z}`) ?? []) {
            const q = points[id];
            if (q && Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) <= SURFACE_WELD_M) return id;
          }
    const id = points.length;
    points.push(p);
    const key = cell.join(",");
    buckets.set(key, [...(buckets.get(key) ?? []), id]);
    return id;
  };
  const neighbors = triangles.map(() => [] as number[]),
    bad = new Set<number>();
  triangles.forEach((t, index) => {
    const ids = trianglePoints(t).map(vertex);
    for (let i = 0; i < 3; i++) {
      const a = ids[i],
        b = ids[(i + 1) % 3];
      if (a === undefined || b === undefined) continue;
      const key = `${Math.min(a, b)}:${Math.max(a, b)}`;
      edges.set(key, [...(edges.get(key) ?? []), { triangle: index, direction: a < b ? 1 : -1 }]);
    }
  });
  for (const owners of edges.values()) {
    if (owners.length !== 2 || owners[0]?.direction === owners[1]?.direction)
      for (const owner of owners) bad.add(owner.triangle);
    for (const a of owners)
      for (const b of owners) if (a.triangle !== b.triangle) neighbors[a.triangle]?.push(b.triangle);
  }
  const seen = new Set<number>(),
    components: number[][] = [],
    closed: boolean[] = [];
  for (let i = 0; i < triangles.length; i++) {
    if (seen.has(i)) continue;
    const component: number[] = [],
      queue = [i];
    seen.add(i);
    for (let cursor = 0; cursor < queue.length; cursor++) {
      const index = queue[cursor];
      if (index === undefined) continue;
      component.push(index);
      for (const next of neighbors[index] ?? [])
        if (!seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
    }
    components.push(component);
    closed.push(component.every((index) => !bad.has(index)));
  }
  return { neighbors, components, closed };
}
const normal = (t: SurfaceTriangle) => {
  const u = { x: t.b.x - t.a.x, y: t.b.y - t.a.y, z: t.b.z - t.a.z },
    v = { x: t.c.x - t.a.x, y: t.c.y - t.a.y, z: t.c.z - t.a.z };
  return { x: u.y * v.z - u.z * v.y, y: u.z * v.x - u.x * v.z, z: u.x * v.y - u.y * v.x };
};
/** Exact clipped triangles certify a single-valued support sheet; no height resampling. */
export function selectSurfacePatch(
  mesh: WorldSurfaceMesh,
  seed: SurfaceHit,
  boundary: readonly PlacementPoint2[],
  boundaryHits: readonly SurfaceHit[] = [],
): PatchResult {
  const fail = (code: Extract<PatchResult, { ok: false }>["diagnostic"]["code"], message: string): PatchResult => ({
    ok: false,
    diagnostic: { code, message },
  });
  const footprint = triangulatePlacementRing(boundary);
  if (!footprint) return fail("INVALID_FOOTPRINT", "Footprint must be a finite simple XY ring.");
  if (
    mesh.frame !== "MISSION_ENU_METERS" ||
    mesh.triangles.some(
      (t) =>
        !trianglePoints(t).every(finite) ||
        !t.primitiveId ||
        !Number.isInteger(t.triangleIndex) ||
        t.triangleIndex < 0 ||
        !Number.isFinite(Math.hypot(...Object.values(normal(t)))) ||
        Math.hypot(...Object.values(normal(t))) === 0,
    )
  )
    return fail("INVALID_MESH", "World triangles must use finite mission ENU coordinates.");
  const minX = Math.min(...boundary.map((p) => p.x)) - SURFACE_WELD_M;
  const maxX = Math.max(...boundary.map((p) => p.x)) + SURFACE_WELD_M;
  const minY = Math.min(...boundary.map((p) => p.y)) - SURFACE_WELD_M;
  const maxY = Math.max(...boundary.map((p) => p.y)) + SURFACE_WELD_M;
  const regionIndices: number[] = [];
  mesh.triangles.forEach((t, index) => {
    if (
      Math.max(t.a.x, t.b.x, t.c.x) >= minX &&
      Math.min(t.a.x, t.b.x, t.c.x) <= maxX &&
      Math.max(t.a.y, t.b.y, t.c.y) >= minY &&
      Math.min(t.a.y, t.b.y, t.c.y) <= maxY
    )
      regionIndices.push(index);
  });
  if (regionIndices.length !== mesh.triangles.length) {
    const result = selectSurfacePatch(
      {
        ...mesh,
        triangles: regionIndices.flatMap((index) => {
          const t = mesh.triangles[index];
          return t ? [t] : [];
        }),
      },
      seed,
      boundary,
      boundaryHits,
    );
    return result.ok
      ? {
          ok: true,
          patch: {
            ...result.patch,
            sourceTriangleIndices: result.patch.sourceTriangleIndices.flatMap((index) => {
              const original = regionIndices[index];
              return original === undefined ? [] : [original];
            }),
          },
        }
      : result;
  }
  if (mesh.triangles.length > MAX_TRIANGLES || mesh.triangles.length * footprint.triangles.length > 500_000)
    return fail("GEOMETRY_BUDGET", "Selected region triangle budget exceeded.");
  if (
    !sameSurfaceIdentity(mesh.identity, seed.identity) ||
    boundaryHits.some((hit) => !sameSurfaceIdentity(mesh.identity, hit.identity))
  )
    return fail("STALE_WORLD", "Surface selection belongs to another World revision or transform.");
  const matches = mesh.triangles
    .map((t, i) => (t.primitiveId === seed.primitiveId && t.triangleIndex === seed.triangleIndex ? i : -1))
    .filter((i) => i >= 0);
  if (matches.length !== 1) return fail("INVALID_SEED", "Surface seed provenance is missing or duplicated.");
  const seedIndex = matches[0];
  const source = seedIndex === undefined ? undefined : mesh.triangles[seedIndex];
  if (seed.frame !== "MISSION_ENU_METERS" || !source || !finite(seed.position))
    return fail("INVALID_SEED", "Surface seed is invalid.");
  const [wa, wb, wc] = seed.barycentric;
  if (
    ![wa, wb, wc].every(Number.isFinite) ||
    Math.min(wa, wb, wc) < -1e-8 ||
    Math.abs(wa + wb + wc - 1) > 1e-8 ||
    Math.hypot(
      seed.position.x - (wa * source.a.x + wb * source.b.x + wc * source.c.x),
      seed.position.y - (wa * source.a.y + wb * source.b.y + wc * source.c.y),
      seed.position.z - (wa * source.a.z + wb * source.b.z + wc * source.c.z),
    ) > SURFACE_WELD_M
  )
    return fail("INVALID_SEED", "Surface seed does not lie on its source triangle.");
  const normals = mesh.triangles.map(normal),
    sn = normal(source),
    sl = Math.hypot(sn.x, sn.y, sn.z);
  if (!sl || Math.abs(sn.z) / sl <= 1e-6)
    return fail("UNSUPPORTED_SUPPORT", "Choose a floor/support surface with nonzero XY projection.");
  const pieces = mesh.triangles.map((t) =>
    footprint.triangles.flatMap((clip) => {
      const polygon = clipSurfaceToConvex(trianglePoints(t), clip);
      const result: SurfaceTriangle[] = [];
      for (let i = 1; i + 1 < polygon.length; i++) {
        const a = polygon[0],
          b = polygon[i],
          c = polygon[i + 1];
        if (a && b && c && Math.abs(projectedArea([a, b, c])) > EPS) result.push({ ...t, a, b, c });
      }
      return result;
    }),
  );
  if (seedIndex === undefined || !pieces[seedIndex]?.length)
    return fail("INVALID_SEED", "Seed triangle does not intersect the footprint.");
  if (pieces.reduce((sum, p) => sum + p.length, 0) > MAX_PIECES)
    return fail("GEOMETRY_BUDGET", "Clipped triangle budget exceeded.");
  const { neighbors } = surfaceMeshTopology(mesh.triangles),
    selected = new Set<number>([seedIndex]),
    queue = [seedIndex];
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const index = queue[cursor],
      n = index === undefined ? undefined : normals[index];
    if (index === undefined || !n) continue;
    for (const next of neighbors[index] ?? []) {
      const nn = normals[next];
      if (selected.has(next) || !nn || !pieces[next]?.length) continue;
      const length = Math.hypot(nn.x, nn.y, nn.z);
      if (!length || Math.abs(nn.z) / length <= 1e-6 || nn.z * sn.z <= 0 || n.x * nn.x + n.y * nn.y + n.z * nn.z <= 0)
        continue;
      selected.add(next);
      queue.push(next);
    }
  }
  const step = extendStepSupport(
    normals,
    neighbors,
    pieces,
    selected,
    queue,
    sn.z,
    Math.abs(projectedArea(footprint.ring)),
  );
  if (!step.ok) return step;
  const clipped = [...selected].flatMap((index) => pieces[index] ?? []),
    area = Math.abs(projectedArea(footprint.ring)),
    tolerance = Math.max(EPS, area * 1e-9);
  let minZ = Infinity,
    maxZ = -Infinity;
  for (const t of clipped)
    for (const p of trianglePoints(t)) {
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
  const keptRisers = new Set<number>();
  const riserTriangles: SurfaceTriangle[] = [];
  for (const index of step.risers) {
    const t = mesh.triangles[index];
    if (!t) continue;
    const emitted: SurfaceTriangle[] = [];
    let extendsOutsideBand = false;
    for (const clip of footprint.triangles) {
      const xyPoly = clipSurfaceToConvex(trianglePoints(t), clip);
      if (xyPoly.some((p) => p.z < minZ - SURFACE_WELD_M || p.z > maxZ + SURFACE_WELD_M)) {
        extendsOutsideBand = true;
        continue;
      }
      let poly = clipSurfaceHalfSpace(xyPoly, (p) => p.z - minZ);
      poly = clipSurfaceHalfSpace(poly, (p) => maxZ - p.z);
      for (let i = 1; i + 1 < poly.length; i++) {
        const a = poly[0],
          b = poly[i],
          c = poly[i + 1];
        if (!a || !b || !c) continue;
        const area3 = Math.hypot(
          (b.y - a.y) * (c.z - a.z) - (b.z - a.z) * (c.y - a.y),
          (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z),
          (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x),
        );
        if (area3 > 1e-16) emitted.push({ ...t, a, b, c });
      }
    }
    if (emitted.length && !extendsOutsideBand) {
      keptRisers.add(index);
      riserTriangles.push(...emitted);
    }
  }
  if (
    boundaryHits.some(
      (hit) =>
        !mesh.triangles.some(
          (t, i) =>
            (selected.has(i) || keptRisers.has(i)) &&
            t.primitiveId === hit.primitiveId &&
            t.triangleIndex === hit.triangleIndex,
        ),
    )
  )
    return fail("BOUNDARY_LAYER_MISMATCH", "Boundary hits do not belong to the selected support sheet.");
  const boxes = clipped
    .map((t, index) => ({
      t,
      index,
      minX: Math.min(t.a.x, t.b.x, t.c.x),
      maxX: Math.max(t.a.x, t.b.x, t.c.x),
      minY: Math.min(t.a.y, t.b.y, t.c.y),
      maxY: Math.max(t.a.y, t.b.y, t.c.y),
    }))
    .sort((a, b) => a.minX - b.minX);
  let comparisons = 0;
  for (let i = 0; i < boxes.length; i++) {
    const a = boxes[i];
    if (!a) continue;
    for (let j = i + 1; j < boxes.length; j++) {
      const b = boxes[j];
      if (!b || b.minX > a.maxX + EPS) break;
      if (b.minY > a.maxY + EPS || b.maxY < a.minY - EPS) continue;
      if (++comparisons > 1_000_000) return fail("GEOMETRY_BUDGET", "Support overlap certification budget exceeded.");
      let clip = trianglePoints(b.t);
      if (projectedArea(clip) < 0) clip.reverse();
      if (Math.abs(projectedArea(clipSurfaceToConvex(trianglePoints(a.t), clip))) > tolerance)
        return fail("AMBIGUOUS_SHEET", "Selected support overlaps itself in XY.");
    }
  }
  const covered = clipped.reduce((sum, t) => sum + Math.abs(projectedArea(trianglePoints(t))), 0);
  if (Math.abs(covered - area) > tolerance)
    return fail("COVERAGE_HOLE", "Selected support does not cover the complete footprint.");
  const patch: SelectedSurfacePatch = {
    frame: "MISSION_ENU_METERS",
    identity: { ...mesh.identity },
    seed: {
      ...seed,
      identity: { ...seed.identity },
      position: { ...seed.position },
      normal: { ...seed.normal },
      barycentric: [...seed.barycentric],
    },
    boundary: footprint.ring,
    footprintTriangles: footprint.triangles,
    sourceTriangleIndices: [...selected, ...keptRisers],
    riserTriangles: riserTriangles.map((t) => ({ ...t, a: { ...t.a }, b: { ...t.b }, c: { ...t.c } })),
    clippedTriangles: clipped.map((t) => ({ ...t, a: { ...t.a }, b: { ...t.b }, c: { ...t.c } })),
    minZ,
    maxZ,
    areaToleranceM2: tolerance,
  };
  return { ok: true, patch };
}
