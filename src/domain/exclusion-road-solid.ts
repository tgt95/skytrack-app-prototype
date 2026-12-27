import type { PlacementPoint2, ResolvedNumericMesh, SelectedSurfacePatch } from "./exclusion-placement-types";
import type { SurfaceMeshIdentity, SurfaceVector3 } from "./exclusion-surface-types";
import { projectedArea, SURFACE_WELD_M, triangulatePlacementRing } from "./exclusion-surface-patch";

export interface PlacementFaceProvenance {
  readonly role: "contact" | "road-bottom" | "road-side" | "envelope";
  readonly source?: {
    readonly identity: SurfaceMeshIdentity;
    readonly primitiveId: string;
    readonly triangleIndex: number;
  };
}
export type RoadClosureResult =
  | {
      readonly ok: true;
      readonly mesh: ResolvedNumericMesh;
      readonly faceProvenance: readonly PlacementFaceProvenance[];
      readonly bottomZ: number;
    }
  | {
      readonly ok: false;
      readonly diagnostic: {
        readonly code: "INVALID_PATCH" | "INVALID_BOUNDS" | "GEOMETRY_BUDGET" | "NON_MANIFOLD_ROAD" | "COVERAGE_HOLE";
        readonly message: string;
      };
    };
export type PlacementEnvelopeResult =
  | {
      readonly ok: true;
      readonly mesh: ResolvedNumericMesh;
      readonly faceProvenance: readonly PlacementFaceProvenance[];
    }
  | Extract<RoadClosureResult, { ok: false }>;
const WELD = SURFACE_WELD_M;
const MAX_TRIANGLES = 4096;
const MAX_EDGE_CANDIDATES = 2_000_000;
const fail = (
  code: Extract<RoadClosureResult, { ok: false }>["diagnostic"]["code"],
  message: string,
): Extract<RoadClosureResult, { ok: false }> => ({ ok: false, diagnostic: { code, message } });
const finite = (p: SurfaceVector3) => [p.x, p.y, p.z].every(Number.isFinite);
const sub = (a: SurfaceVector3, b: SurfaceVector3) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a: SurfaceVector3, b: SurfaceVector3) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: SurfaceVector3, b: SurfaceVector3) => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
function edgeMap(indices: readonly number[]): Map<string, { a: number; b: number }[]> {
  const edges = new Map<string, { a: number; b: number }[]>();
  for (let i = 0; i < indices.length; i += 3)
    for (let j = 0; j < 3; j++) {
      const a = indices[i + j],
        b = indices[i + ((j + 1) % 3)];
      if (a === undefined || b === undefined) continue;
      const key = `${Math.min(a, b)}:${Math.max(a, b)}`;
      edges.set(key, [...(edges.get(key) ?? []), { a, b }]);
    }
  return edges;
}
function closedPositive(mesh: ResolvedNumericMesh): boolean {
  if (
    [...edgeMap(mesh.indices).values()].some(
      (owners) => owners.length !== 2 || owners[0]?.a !== owners[1]?.b || owners[0]?.b !== owners[1]?.a,
    )
  )
    return false;
  const origin = mesh.vertices[0];
  if (!origin) return false;
  let volume = 0;
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const a = mesh.vertices[mesh.indices[i] ?? -1],
      b = mesh.vertices[mesh.indices[i + 1] ?? -1],
      c = mesh.vertices[mesh.indices[i + 2] ?? -1];
    if (!a || !b || !c) return false;
    const normal = cross(sub(b, a), sub(c, a)),
      area = Math.hypot(normal.x, normal.y, normal.z);
    if (!Number.isFinite(area) || area === 0) return false;
    volume += dot(sub(a, origin), cross(sub(b, origin), sub(c, origin))) / 6;
  }
  return Number.isFinite(volume) && volume > 0;
}
/** Flat authored envelope; no contact geometry or computational road-bottom guard is added. */
export function buildPlacementEnvelope(
  patch: SelectedSurfacePatch,
  baseZ: number,
  topZ: number,
): PlacementEnvelopeResult {
  if (!Number.isFinite(baseZ) || !Number.isFinite(topZ) || baseZ >= topZ)
    return fail("INVALID_BOUNDS", "Envelope bounds must be finite with base below top.");
  const footprint = triangulatePlacementRing(patch.boundary);
  if (patch.frame !== "MISSION_ENU_METERS" || !footprint)
    return fail("INVALID_PATCH", "Envelope needs a valid mission ENU footprint.");
  const ring = footprint.ring,
    n = ring.length,
    vertices = [...ring.map((p) => ({ ...p, z: baseZ })), ...ring.map((p) => ({ ...p, z: topZ }))],
    indices: number[] = [];
  for (const triangle of footprint.triangles) {
    const [a, b, c] = triangle.map((p) => ring.indexOf(p));
    if (a === undefined || b === undefined || c === undefined || Math.min(a, b, c) < 0)
      return fail("INVALID_PATCH", "Footprint triangulation is inconsistent.");
    indices.push(c, b, a, a + n, b + n, c + n);
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    indices.push(i, j, j + n, i, j + n, i + n);
  }
  const mesh: ResolvedNumericMesh = { frame: "MISSION_ENU_METERS", vertices, indices };
  if (!closedPositive(mesh)) return fail("NON_MANIFOLD_ROAD", "Envelope is not a closed positive-volume mesh.");
  return {
    ok: true,
    mesh,
    faceProvenance: Array.from({ length: indices.length / 3 }, () => ({ role: "envelope" as const })),
  };
}
function onBoundary(a: SurfaceVector3, b: SurfaceVector3, ring: readonly PlacementPoint2[]): boolean {
  return ring.some((p, i) => {
    const q = ring[(i + 1) % ring.length];
    if (!q) return false;
    const dx = q.x - p.x,
      dy = q.y - p.y,
      l2 = dx * dx + dy * dy;
    if (l2 === 0) return false;
    return [a, b].every((v) => {
      const t = ((v.x - p.x) * dx + (v.y - p.y) * dy) / l2;
      return (
        t >= -WELD / Math.sqrt(l2) &&
        t <= 1 + WELD / Math.sqrt(l2) &&
        Math.abs(dx * (v.y - p.y) - dy * (v.x - p.x)) / Math.sqrt(l2) <= WELD
      );
    });
  });
}
/** Close only a B2-certified single-valued road sheet. Contact remains exact source geometry
 * within the 1 micrometer weld. Walls/bottom are generated closure, never contact faces.
 * Edge stitching uses x-sorted candidate lookup and an explicit candidate budget, not a grid.
 */
export function closeSelectedRoadPatch(patch: SelectedSurfacePatch, bottomZ = patch.minZ - 1): RoadClosureResult {
  if (
    !Number.isFinite(bottomZ) ||
    !Number.isFinite(patch.minZ) ||
    !Number.isFinite(patch.maxZ) ||
    bottomZ >= patch.minZ - WELD
  )
    return fail("INVALID_BOUNDS", "Road bottom must lie below selected support by more than the weld tolerance.");
  const footprint = triangulatePlacementRing(patch.boundary),
    taggedInput = [
      ...patch.clippedTriangles.map((t) => ({ t, isRiser: false })),
      ...(patch.riserTriangles ?? []).map((t) => ({ t, isRiser: true })),
    ];
  if (
    patch.frame !== "MISSION_ENU_METERS" ||
    !footprint ||
    !taggedInput.length ||
    !Number.isFinite(patch.areaToleranceM2) ||
    patch.areaToleranceM2 <= 0
  )
    return fail("INVALID_PATCH", "Road closure needs a certified nonempty support patch.");
  if (taggedInput.length > MAX_TRIANGLES) return fail("GEOMETRY_BUDGET", "Road contact triangle budget exceeded.");
  const vertices: SurfaceVector3[] = [],
    buckets = new Map<string, number[]>();
  const weld = (p: SurfaceVector3) => {
    const cells = [Math.floor(p.x / WELD), Math.floor(p.y / WELD), Math.floor(p.z / WELD)];
    for (let x = -1; x <= 1; x++)
      for (let y = -1; y <= 1; y++)
        for (let z = -1; z <= 1; z++)
          for (const id of buckets.get(`${(cells[0] ?? 0) + x},${(cells[1] ?? 0) + y},${(cells[2] ?? 0) + z}`) ?? []) {
            const q = vertices[id];
            if (q && Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) <= WELD) return id;
          }
    const id = vertices.length;
    vertices.push({ x: p.x, y: p.y, z: p.z });
    const key = cells.join(",");
    buckets.set(key, [...(buckets.get(key) ?? []), id]);
    return id;
  };
  const originals: {
    ids: number[];
    source: PlacementFaceProvenance;
    normal: SurfaceVector3;
    planePoint: SurfaceVector3;
    isRiser: boolean;
  }[] = [];
  for (const { t, isRiser } of taggedInput) {
    const points = [t.a, t.b, t.c];
    if (!points.every(finite) || !t.primitiveId || !Number.isInteger(t.triangleIndex) || t.triangleIndex < 0)
      return fail("INVALID_PATCH", "Contact source is invalid.");
    const normal = cross(sub(t.b, t.a), sub(t.c, t.a)),
      length = Math.hypot(normal.x, normal.y, normal.z);
    if (!Number.isFinite(length) || length === 0)
      return fail("INVALID_PATCH", "Contact source must be a finite source triangle.");
    const ids = points.map(weld);
    if (new Set(ids).size !== 3) return fail("INVALID_PATCH", "Welding collapses a contact triangle.");
    if (!isRiser && normal.z < -1e-6 * length) ids.reverse();
    originals.push({
      ids,
      source: {
        role: "contact",
        source: { identity: { ...patch.identity }, primitiveId: t.primitiveId, triangleIndex: t.triangleIndex },
      },
      normal,
      planePoint: t.a,
      isRiser,
    });
  }
  const treads = originals.filter((o) => !o.isRiser);
  const seedNormalLength = Math.hypot(patch.seed.normal.x, patch.seed.normal.y, patch.seed.normal.z);
  const flipRisers =
    seedNormalLength > 0 &&
    patch.seed.normal.z < -1e-6 * seedNormalLength &&
    treads.length > 0 &&
    treads.every((o) => o.normal.z < 0);
  if (flipRisers) for (const o of originals) if (o.isRiser) o.ids.reverse();
  const min = Math.min(...vertices.map((p) => p.z)),
    max = Math.max(...vertices.map((p) => p.z));
  if (bottomZ >= min - WELD || Math.abs(min - patch.minZ) > WELD || Math.abs(max - patch.maxZ) > WELD)
    return fail("INVALID_BOUNDS", "Patch height metadata or road bottom is inconsistent.");
  const sorted = vertices.map((p, id) => ({ p, id })).sort((a, b) => a.p.x - b.p.x);
  const lower = (x: number) => {
    let lo = 0,
      hi = sorted.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if ((sorted[mid]?.p.x ?? Infinity) < x) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };
  const indices: number[] = [],
    provenance: PlacementFaceProvenance[] = [],
    topIsRiser: boolean[] = [];
  let work = 0;
  const emit = (a: number, b: number, c: number, source: PlacementFaceProvenance, isRiser = false) => {
    indices.push(a, b, c);
    provenance.push(source);
    if (source.role === "contact") topIsRiser.push(isRiser);
  };
  for (const original of originals) {
    const boundary: number[] = [];
    for (let e = 0; e < 3; e++) {
      const ai = original.ids[e],
        bi = original.ids[(e + 1) % 3],
        a = vertices[ai ?? -1],
        b = vertices[bi ?? -1];
      if (ai === undefined || bi === undefined || !a || !b) return fail("INVALID_PATCH", "Contact index is missing.");
      const edge = sub(b, a),
        l2 = dot(edge, edge),
        length = Math.sqrt(l2),
        split: { id: number; t: number }[] = [{ id: ai, t: 0 }];
      for (let cursor = lower(Math.min(a.x, b.x) - WELD); cursor < sorted.length; cursor++) {
        const candidate = sorted[cursor];
        if (!candidate || candidate.p.x > Math.max(a.x, b.x) + WELD) break;
        if (++work > MAX_EDGE_CANDIDATES) return fail("GEOMETRY_BUDGET", "Road edge-stitching budget exceeded.");
        if (candidate.id === ai || candidate.id === bi) continue;
        const delta = sub(candidate.p, a),
          t = dot(delta, edge) / l2;
        if (t <= WELD / length || t >= 1 - WELD / length) continue;
        if (Math.hypot(delta.x - t * edge.x, delta.y - t * edge.y, delta.z - t * edge.z) <= WELD)
          split.push({ id: candidate.id, t });
      }
      split.sort((a, b) => a.t - b.t);
      boundary.push(...split.map((p) => p.id));
    }
    if (new Set(boundary).size !== boundary.length)
      return fail("NON_MANIFOLD_ROAD", "Contact edge subdivisions are ambiguous.");
    const verify = (id: number) => {
      const p = vertices[id];
      return (
        !!p &&
        Math.abs(dot(sub(p, original.planePoint), original.normal)) /
          Math.hypot(original.normal.x, original.normal.y, original.normal.z) <=
          WELD + 1e-12
      );
    };
    if (!boundary.every(verify)) return fail("INVALID_PATCH", "Welded contact exceeds source-plane tolerance.");
    if (boundary.length === 3) {
      const [a, b, c] = boundary;
      if (a !== undefined && b !== undefined && c !== undefined) emit(a, b, c, original.source, original.isRiser);
    } else {
      const center = boundary.reduce(
          (sum, id) => {
            const p = vertices[id];
            return p
              ? { x: sum.x + p.x / boundary.length, y: sum.y + p.y / boundary.length, z: sum.z + p.z / boundary.length }
              : sum;
          },
          { x: 0, y: 0, z: 0 },
        ),
        ci = weld(center);
      if (!verify(ci)) return fail("INVALID_PATCH", "Contact fan center exceeds source-plane tolerance.");
      for (let i = 0; i < boundary.length; i++) {
        const a = boundary[i],
          b = boundary[(i + 1) % boundary.length];
        if (a !== undefined && b !== undefined) emit(ci, a, b, original.source, original.isRiser);
      }
    }
  }
  const topCount = vertices.length,
    topIndices = [...indices],
    topArea = topIndices.reduce((sum, _, i) => {
      if (i % 3 || topIsRiser[i / 3]) return sum;
      const a = vertices[topIndices[i] ?? -1],
        b = vertices[topIndices[i + 1] ?? -1],
        c = vertices[topIndices[i + 2] ?? -1];
      const area = a && b && c ? projectedArea([a, b, c]) : NaN;
      return area >= -1e-10 ? sum + Math.max(0, area) : NaN;
    }, 0);
  const tolerance = Math.max(
    patch.areaToleranceM2,
    SURFACE_WELD_M * Math.sqrt(Math.abs(projectedArea(footprint.ring))) * 8,
  );
  if (!Number.isFinite(topArea) || Math.abs(topArea - Math.abs(projectedArea(footprint.ring))) > tolerance)
    return fail("COVERAGE_HOLE", "Contact triangles do not cover the footprint.");
  const perimeter: { a: number; b: number }[] = [];
  for (const owners of edgeMap(topIndices).values()) {
    if (owners.length === 2 && owners[0]?.a === owners[1]?.b && owners[0]?.b === owners[1]?.a) continue;
    const edge = owners[0],
      a = vertices[edge?.a ?? -1],
      b = vertices[edge?.b ?? -1];
    if (owners.length !== 1 || !edge || !a || !b)
      return fail("NON_MANIFOLD_ROAD", "Contact sheet has overlapping or inconsistent edges.");
    if (!onBoundary(a, b, footprint.ring))
      return fail("COVERAGE_HOLE", "Contact perimeter contains a hole or unmatched interior edge.");
    perimeter.push(edge);
  }
  // Independent flat cap uses the certified footprint, subdivided at every projected
  // contact vertex. Vertical source triangles never become degenerate bottom faces.
  const bottomIds = vertices.slice(0, topCount).map((p) => weld({ x: p.x, y: p.y, z: bottomZ }));
  const capCandidates = [...new Set(bottomIds)];
  const fan = (polygon: number[], source: PlacementFaceProvenance) => {
    const clean = polygon.filter((id, i) => id !== polygon[(i + polygon.length - 1) % polygon.length]);
    if (clean.length < 3) return;
    if (clean.length === 3) {
      const [a, b, c] = clean;
      if (a !== undefined && b !== undefined && c !== undefined) emit(a, b, c, source);
      return;
    }
    const center = clean.reduce(
        (sum, id) => {
          const p = vertices[id];
          return p
            ? { x: sum.x + p.x / clean.length, y: sum.y + p.y / clean.length, z: sum.z + p.z / clean.length }
            : sum;
        },
        { x: 0, y: 0, z: 0 },
      ),
      ci = weld(center);
    clean.forEach((id, i) => {
      const next = clean[(i + 1) % clean.length];
      if (next !== undefined) emit(ci, id, next, source);
    });
  };
  for (const triangle of footprint.triangles) {
    const polygon: number[] = [];
    for (let i = 0; i < 3; i++) {
      const a = triangle[i],
        b = triangle[(i + 1) % 3];
      if (!a || !b) continue;
      const dx = b.x - a.x,
        dy = b.y - a.y,
        l2 = dx * dx + dy * dy,
        split: { id: number; t: number }[] = [];
      for (const id of capCandidates) {
        if (++work > MAX_EDGE_CANDIDATES) return fail("GEOMETRY_BUDGET", "Road cap-stitching budget exceeded.");
        const p = vertices[id];
        if (!p) continue;
        const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2;
        if (t >= -1e-10 && t < 1 - 1e-10 && Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy) <= WELD)
          split.push({ id, t });
      }
      split.push({ id: weld({ ...a, z: bottomZ }), t: 0 });
      split.sort((a, b) => a.t - b.t);
      polygon.push(...split.map((p) => p.id).filter((id, i, ids) => i === 0 || id !== ids[i - 1]));
    }
    fan(polygon.reverse(), { role: "road-bottom" });
  }
  for (const { a, b } of perimeter) {
    const pa = vertices[a],
      pb = vertices[b];
    if (!pa || !pb) continue;
    if (Math.hypot(pa.x - pb.x, pa.y - pb.y) <= WELD) continue;
    const column = (p: SurfaceVector3) =>
      vertices
        .slice(0, topCount)
        .flatMap((q, id) =>
          Math.hypot(q.x - p.x, q.y - p.y) <= WELD && q.z < p.z - WELD && q.z > bottomZ + WELD ? [id] : [],
        )
        .sort((i, j) => (vertices[j]?.z ?? 0) - (vertices[i]?.z ?? 0));
    fan([a, ...column(pa), weld({ ...pa, z: bottomZ }), weld({ ...pb, z: bottomZ }), ...column(pb).reverse(), b], {
      role: "road-side",
    });
  }
  const mesh: ResolvedNumericMesh = { frame: "MISSION_ENU_METERS", vertices, indices };
  if (!closedPositive(mesh)) return fail("NON_MANIFOLD_ROAD", "Road closure is not a closed positive-volume mesh.");
  return { ok: true, mesh, faceProvenance: provenance, bottomZ };
}
