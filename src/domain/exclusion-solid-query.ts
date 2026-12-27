import type { SurfaceVector3 } from "./exclusion-surface-types";

/** A resolved closed volume. Positions are mission ENU meters, never Route AGL. */
export interface ExclusionSolidMesh {
  readonly frame: "MISSION_ENU_METERS";
  readonly vertices: readonly SurfaceVector3[];
  readonly indices: readonly number[];
}
export interface ExclusionSolidBudget {
  readonly maxVertices?: number;
  readonly maxTriangles?: number;
  readonly maxExtentM?: number;
}
export interface ExclusionSolidDiagnostic {
  readonly code: "INVALID_MESH" | "NON_MANIFOLD_INPUT" | "GEOMETRY_BUDGET" | "INVALID_QUERY";
  readonly message: string;
}
export type SolidValidationResult =
  | { readonly ok: true; readonly min: SurfaceVector3; readonly max: SurfaceVector3; readonly triangleCount: number }
  | { readonly ok: false; readonly diagnostic: ExclusionSolidDiagnostic };
export type SolidPointResult =
  | { readonly ok: true; readonly location: "INSIDE" | "OUTSIDE" | "BOUNDARY" }
  | { readonly ok: false; readonly diagnostic: ExclusionSolidDiagnostic };
export type SolidSegmentResult =
  | { readonly ok: true; readonly intersects: boolean }
  | { readonly ok: false; readonly diagnostic: ExclusionSolidDiagnostic };

type Triangle = readonly [SurfaceVector3, SurfaceVector3, SurfaceVector3];
const defaultValidationCache = new WeakMap<ExclusionSolidMesh, SolidValidationResult>();
const frozenMeshes = new WeakSet<ExclusionSolidMesh>();
/** Mark a mesh as immutable so its topology and bounds can safely use the weak validation cache. */
export function freezeExclusionSolidMesh(mesh: ExclusionSolidMesh): ExclusionSolidMesh {
  for (const vertex of mesh.vertices) Object.freeze(vertex);
  Object.freeze(mesh.vertices);
  Object.freeze(mesh.indices);
  Object.freeze(mesh);
  frozenMeshes.add(mesh);
  return mesh;
}
function isDeepFrozen(mesh: ExclusionSolidMesh): boolean {
  return (
    frozenMeshes.has(mesh) ||
    (Object.isFrozen(mesh) &&
      Object.isFrozen(mesh.vertices) &&
      Object.isFrozen(mesh.indices) &&
      mesh.vertices.every(Object.isFrozen))
  );
}
const finite = (v: SurfaceVector3) => v && [v.x, v.y, v.z].every(Number.isFinite);
const sub = (a: SurfaceVector3, b: SurfaceVector3): SurfaceVector3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const addScaled = (a: SurfaceVector3, b: SurfaceVector3, scale: number): SurfaceVector3 => ({
  x: a.x + b.x * scale,
  y: a.y + b.y * scale,
  z: a.z + b.z * scale,
});
const dot = (a: SurfaceVector3, b: SurfaceVector3) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: SurfaceVector3, b: SurfaceVector3): SurfaceVector3 => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
const lengthSquared = (v: SurfaceVector3) => dot(v, v);
const invalid = (code: ExclusionSolidDiagnostic["code"], message: string) => ({
  ok: false as const,
  diagnostic: { code, message },
});
const key = (p: SurfaceVector3) => `${p.x},${p.y},${p.z}`;
function triangleAt(mesh: ExclusionSolidMesh, offset: number): Triangle | null {
  const a = mesh.vertices[mesh.indices[offset] ?? -1];
  const b = mesh.vertices[mesh.indices[offset + 1] ?? -1];
  const c = mesh.vertices[mesh.indices[offset + 2] ?? -1];
  return a && b && c ? [a, b, c] : null;
}

/** Reference O(F) topology check; exact coincident positions share an edge identity.
 * Does not certify absence of geometric self-intersections or overlapping shells.
 */
export function validateExclusionSolidMesh(
  mesh: ExclusionSolidMesh,
  budget: ExclusionSolidBudget = {},
): SolidValidationResult {
  const useCache =
    budget.maxVertices === undefined && budget.maxTriangles === undefined && budget.maxExtentM === undefined;
  const immutable = isDeepFrozen(mesh);
  const cached = useCache && immutable ? defaultValidationCache.get(mesh) : undefined;
  if (cached) return cached;
  const maxVertices = budget.maxVertices ?? 250_000;
  const maxTriangles = budget.maxTriangles ?? 250_000;
  const maxExtent = budget.maxExtentM ?? 1_000_000;
  if (
    ![maxVertices, maxTriangles].every((v) => Number.isInteger(v) && v > 0) ||
    !Number.isFinite(maxExtent) ||
    maxExtent <= 0
  )
    return invalid("INVALID_QUERY", "Geometry budgets must be positive and finite.");
  if (
    mesh.frame !== "MISSION_ENU_METERS" ||
    mesh.vertices.length < 4 ||
    mesh.indices.length < 12 ||
    mesh.indices.length % 3 !== 0
  )
    return invalid("INVALID_MESH", "A closed mission ENU triangle mesh is required.");
  if (mesh.vertices.length > maxVertices || mesh.indices.length / 3 > maxTriangles)
    return invalid("GEOMETRY_BUDGET", "The mesh exceeds the configured geometry budget.");
  const min = { x: Infinity, y: Infinity, z: Infinity };
  const max = { x: -Infinity, y: -Infinity, z: -Infinity };
  const positionIds = new Map<string, number>();
  const canonical: number[] = [];
  for (const p of mesh.vertices) {
    if (!finite(p)) return invalid("INVALID_MESH", "Mesh coordinates must be finite.");
    min.x = Math.min(min.x, p.x);
    min.y = Math.min(min.y, p.y);
    min.z = Math.min(min.z, p.z);
    max.x = Math.max(max.x, p.x);
    max.y = Math.max(max.y, p.y);
    max.z = Math.max(max.z, p.z);
    const positionKey = key(p);
    let id = positionIds.get(positionKey);
    if (id === undefined) {
      id = positionIds.size;
      positionIds.set(positionKey, id);
    }
    canonical.push(id);
  }
  if (Math.max(max.x - min.x, max.y - min.y, max.z - min.z) > maxExtent)
    return invalid("GEOMETRY_BUDGET", "The mesh extent exceeds the configured geometry budget.");
  const edges = new Map<string, { count: number; balance: number }>();
  for (let offset = 0; offset < mesh.indices.length; offset += 3) {
    const ids = mesh.indices.slice(offset, offset + 3);
    if (!ids.every((i) => Number.isInteger(i) && i >= 0 && i < mesh.vertices.length))
      return invalid("INVALID_MESH", "Triangle indices must reference existing vertices.");
    const tri = triangleAt(mesh, offset);
    if (!tri || lengthSquared(cross(sub(tri[1], tri[0]), sub(tri[2], tri[0]))) === 0)
      return invalid("INVALID_MESH", "Degenerate triangles are not valid solid boundaries.");
    for (let edge = 0; edge < 3; edge++) {
      const from = canonical[ids[edge] ?? -1];
      const to = canonical[ids[(edge + 1) % 3] ?? -1];
      if (from === undefined || to === undefined || from === to)
        return invalid("INVALID_MESH", "Triangle edges must have distinct finite endpoints.");
      const edgeKey = from < to ? `${from}:${to}` : `${to}:${from}`;
      const record = edges.get(edgeKey) ?? { count: 0, balance: 0 };
      record.count++;
      record.balance += from < to ? 1 : -1;
      edges.set(edgeKey, record);
    }
  }
  if ([...edges.values()].some((e) => e.count !== 2 || e.balance !== 0))
    return invalid("NON_MANIFOLD_INPUT", "Each boundary edge must have two oppositely oriented faces.");
  const result: SolidValidationResult = {
    ok: true,
    min: immutable ? Object.freeze(min) : min,
    max: immutable ? Object.freeze(max) : max,
    triangleCount: mesh.indices.length / 3,
  };
  if (useCache && immutable) defaultValidationCache.set(mesh, result);
  return result;
}

function pointTriangleDistanceSquared(p: SurfaceVector3, [a, b, c]: Triangle): number {
  const ab = sub(b, a),
    ac = sub(c, a),
    ap = sub(p, a);
  const d1 = dot(ab, ap),
    d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return lengthSquared(ap);
  const bp = sub(p, b),
    d3 = dot(ab, bp),
    d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return lengthSquared(bp);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return lengthSquared(sub(p, addScaled(a, ab, d1 / (d1 - d3))));
  const cp = sub(p, c),
    d5 = dot(ab, cp),
    d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return lengthSquared(cp);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return lengthSquared(sub(p, addScaled(a, ac, d2 / (d2 - d6))));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0)
    return lengthSquared(sub(p, addScaled(b, sub(c, b), (d4 - d3) / (d4 - d3 + d5 - d6))));
  const denominator = 1 / (va + vb + vc);
  return lengthSquared(sub(p, addScaled(addScaled(a, ab, vb * denominator), ac, vc * denominator)));
}
function classifyValidated(mesh: ExclusionSolidMesh, point: SurfaceVector3, tolerance: number): SolidPointResult {
  let angle = 0;
  for (let offset = 0; offset < mesh.indices.length; offset += 3) {
    const tri = triangleAt(mesh, offset);
    if (!tri) return invalid("INVALID_MESH", "A triangle is missing.");
    if (pointTriangleDistanceSquared(point, tri) <= tolerance * tolerance) return { ok: true, location: "BOUNDARY" };
    const a = sub(tri[0], point),
      b = sub(tri[1], point),
      c = sub(tri[2], point);
    const la = Math.hypot(a.x, a.y, a.z),
      lb = Math.hypot(b.x, b.y, b.z),
      lc = Math.hypot(c.x, c.y, c.z);
    angle += 2 * Math.atan2(dot(a, cross(b, c)), la * lb * lc + dot(a, b) * lc + dot(b, c) * la + dot(c, a) * lb);
  }
  return { ok: true, location: Math.abs(angle) > 2 * Math.PI ? "INSIDE" : "OUTSIDE" };
}

/** Boundary is included explicitly; no WASM, browser or ground-height conversion. */
export function classifyExclusionSolidPoint(
  mesh: ExclusionSolidMesh,
  point: SurfaceVector3,
  toleranceM = 1e-7,
): SolidPointResult {
  if (!finite(point) || !Number.isFinite(toleranceM) || toleranceM < 0)
    return invalid("INVALID_QUERY", "Point and nonnegative tolerance must be finite.");
  const valid = validateExclusionSolidMesh(mesh);
  if (
    valid.ok &&
    (point.x < valid.min.x - toleranceM ||
      point.x > valid.max.x + toleranceM ||
      point.y < valid.min.y - toleranceM ||
      point.y > valid.max.y + toleranceM ||
      point.z < valid.min.z - toleranceM ||
      point.z > valid.max.z + toleranceM)
  )
    return { ok: true, location: "OUTSIDE" };
  return valid.ok ? classifyValidated(mesh, point, toleranceM) : valid;
}
function segmentSegmentDistanceSquared(p1: SurfaceVector3, q1: SurfaceVector3, p2: SurfaceVector3, q2: SurfaceVector3) {
  const d1 = sub(q1, p1),
    d2 = sub(q2, p2),
    r = sub(p1, p2);
  const a = dot(d1, d1),
    e = dot(d2, d2),
    f = dot(d2, r);
  let s = 0,
    t = 0;
  if (a === 0 && e === 0) return lengthSquared(r);
  if (a === 0) t = Math.max(0, Math.min(1, f / e));
  else {
    const c = dot(d1, r);
    if (e === 0) s = Math.max(0, Math.min(1, -c / a));
    else {
      const b = dot(d1, d2),
        denominator = a * e - b * b;
      if (denominator > 0) s = Math.max(0, Math.min(1, (b * f - c * e) / denominator));
      t = (b * s + f) / e;
      if (t < 0) {
        t = 0;
        s = Math.max(0, Math.min(1, -c / a));
      } else if (t > 1) {
        t = 1;
        s = Math.max(0, Math.min(1, (b - c) / a));
      }
    }
  }
  return lengthSquared(sub(addScaled(p1, d1, s), addScaled(p2, d2, t)));
}
function segmentPiercesTriangle(from: SurfaceVector3, to: SurfaceVector3, [a, b, c]: Triangle): boolean {
  const direction = sub(to, from),
    e1 = sub(b, a),
    e2 = sub(c, a);
  const h = cross(direction, e2),
    determinant = dot(e1, h);
  if (
    Math.abs(determinant) <=
    Math.hypot(direction.x, direction.y, direction.z) * Math.sqrt(lengthSquared(cross(e1, e2))) * 1e-14
  )
    return false;
  const s = sub(from, a),
    q = cross(s, e1);
  const u = dot(s, h) / determinant,
    v = dot(direction, q) / determinant,
    t = dot(e2, q) / determinant;
  return u >= 0 && v >= 0 && u + v <= 1 && t >= 0 && t <= 1;
}

/** Reference O(F) finite-segment query, including touching/coplanar and zero-length cases.
 * This includes a numerical boundary tolerance, not a new Flight clearance policy.
 */
export function intersectExclusionSolidSegment(
  mesh: ExclusionSolidMesh,
  from: SurfaceVector3,
  to: SurfaceVector3,
  toleranceM = 1e-7,
): SolidSegmentResult {
  if (!finite(from) || !finite(to) || !Number.isFinite(toleranceM) || toleranceM < 0)
    return invalid("INVALID_QUERY", "Segment endpoints and nonnegative tolerance must be finite.");
  const valid = validateExclusionSolidMesh(mesh);
  if (!valid.ok) return valid;
  if (
    Math.max(from.x, to.x) < valid.min.x - toleranceM ||
    Math.min(from.x, to.x) > valid.max.x + toleranceM ||
    Math.max(from.y, to.y) < valid.min.y - toleranceM ||
    Math.min(from.y, to.y) > valid.max.y + toleranceM ||
    Math.max(from.z, to.z) < valid.min.z - toleranceM ||
    Math.min(from.z, to.z) > valid.max.z + toleranceM
  )
    return { ok: true, intersects: false };
  const first = classifyValidated(mesh, from, toleranceM),
    last = classifyValidated(mesh, to, toleranceM);
  if (!first.ok) return first;
  if (!last.ok) return last;
  if (first.location !== "OUTSIDE" || last.location !== "OUTSIDE") return { ok: true, intersects: true };
  for (let offset = 0; offset < mesh.indices.length; offset += 3) {
    const tri = triangleAt(mesh, offset);
    if (!tri) return invalid("INVALID_MESH", "A triangle is missing.");
    if (segmentPiercesTriangle(from, to, tri)) return { ok: true, intersects: true };
    for (const [a, b] of [
      [tri[0], tri[1]],
      [tri[1], tri[2]],
      [tri[2], tri[0]],
    ] as const)
      if (segmentSegmentDistanceSquared(from, to, a, b) <= toleranceM * toleranceM)
        return { ok: true, intersects: true };
  }
  return { ok: true, intersects: false };
}
