import type {
  SurfaceRay,
  SurfaceRayOptions,
  SurfaceRayResult,
  SurfaceVector3,
  WorldSurfaceMesh,
} from "./exclusion-surface-types";

const finiteVector = (v: SurfaceVector3) => [v.x, v.y, v.z].every(Number.isFinite);
const subtract = (a: SurfaceVector3, b: SurfaceVector3): SurfaceVector3 => ({
  x: a.x - b.x,
  y: a.y - b.y,
  z: a.z - b.z,
});
const cross = (a: SurfaceVector3, b: SurfaceVector3): SurfaceVector3 => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
const dot = (a: SurfaceVector3, b: SurfaceVector3) => a.x * b.x + a.y * b.y + a.z * b.z;

/** Reference O(triangle count) query. No BVH, layer selection, fallback surface or solid inference.
 * Direction is normalized internally, so bounds and returned distances are meters.
 * Equal hits (within 1e-9 m) retain the first triangle in source order.
 */
export function queryWorldSurfaceRay(
  mesh: WorldSurfaceMesh,
  ray: SurfaceRay,
  options: SurfaceRayOptions = {},
): SurfaceRayResult {
  const minDistance = options.minDistanceM ?? 1e-8;
  const maxDistance = options.maxDistanceM ?? Number.POSITIVE_INFINITY;
  const side = options.side ?? "both";
  if (
    !Number.isFinite(minDistance) ||
    minDistance < 0 ||
    Number.isNaN(maxDistance) ||
    maxDistance <= minDistance ||
    !["both", "front", "back"].includes(side)
  )
    return { ok: false, error: "INVALID_OPTIONS" };
  if (!finiteVector(ray.origin) || !finiteVector(ray.direction)) return { ok: false, error: "INVALID_RAY" };
  const length = Math.hypot(ray.direction.x, ray.direction.y, ray.direction.z);
  if (!Number.isFinite(length) || length === 0) return { ok: false, error: "INVALID_RAY" };
  const direction = { x: ray.direction.x / length, y: ray.direction.y / length, z: ray.direction.z / length };
  if (
    mesh.frame !== "MISSION_ENU_METERS" ||
    ![mesh.identity.worldId, mesh.identity.revisionId, mesh.identity.assetId, mesh.identity.transformKey].every(
      (value) => typeof value === "string" && value.length > 0,
    )
  )
    return { ok: false, error: "INVALID_MESH" };
  let nearest: Extract<SurfaceRayResult, { ok: true }>["hit"] = null;
  for (const triangle of mesh.triangles) {
    if (
      ![triangle.a, triangle.b, triangle.c].every(finiteVector) ||
      !Number.isInteger(triangle.triangleIndex) ||
      triangle.triangleIndex < 0 ||
      !triangle.primitiveId
    )
      return { ok: false, error: "INVALID_MESH" };
    const e1 = subtract(triangle.b, triangle.a);
    const e2 = subtract(triangle.c, triangle.a);
    const normal = cross(e1, e2);
    const area = Math.hypot(normal.x, normal.y, normal.z);
    if (!Number.isFinite(area) || area === 0) return { ok: false, error: "INVALID_MESH" };
    const h = cross(direction, e2);
    const determinant = dot(e1, h);
    if (!Number.isFinite(determinant)) return { ok: false, error: "INVALID_MESH" };
    if (Math.abs(determinant) <= area * 1e-12) continue;
    const hitSide = determinant > 0 ? "front" : "back";
    if (side !== "both" && side !== hitSide) continue;
    const s = subtract(ray.origin, triangle.a);
    const u = dot(s, h) / determinant;
    const q = cross(s, e1);
    const v = dot(direction, q) / determinant;
    const t = dot(e2, q) / determinant;
    if (![u, v, t].every(Number.isFinite)) return { ok: false, error: "INVALID_MESH" };
    if (u < -1e-10 || v < -1e-10 || u + v > 1 + 1e-10 || t <= minDistance || t > maxDistance) continue;
    if (nearest && t >= nearest.distanceM - 1e-9) continue;
    nearest = {
      frame: "MISSION_ENU_METERS",
      identity: mesh.identity,
      primitiveId: triangle.primitiveId,
      triangleIndex: triangle.triangleIndex,
      position: {
        x: ray.origin.x + direction.x * t,
        y: ray.origin.y + direction.y * t,
        z: ray.origin.z + direction.z * t,
      },
      normal: { x: normal.x / area, y: normal.y / area, z: normal.z / area },
      barycentric: [1 - u - v, u, v],
      distanceM: t,
      side: hitSide,
    };
  }
  return { ok: true, hit: nearest };
}
