import { Euler, Matrix4, Vector3 } from "three";
import type { Mesh, Object3D } from "three";
import type { SurfaceMeshError, SurfaceMeshIdentity, SurfaceMeshResult, SurfaceTriangle } from "@/domain/mission-model";
import { worldTransformToEnuEulerRad, type WorldModelTransform } from "./world-model-transform";

export interface WorldSurfaceMeshOptions {
  /** Conservative mission-ENU XY bounds; exact footprint clipping belongs to the patch resolver. */
  boundsXY?: { minX: number; minY: number; maxX: number; maxY: number };
  /** Bounds output allocation, not source traversal or a complete solid component. */
  maxTriangles?: number;
}

/** Extract a detached immutable static triangle snapshot from an already parsed glTF root.
 * Node transforms are read without calling updateMatrixWorld or touching caller resources.
 * The result is mission ENU at the same geographic anchor used by createWorldModelFrame.
 * It does not establish closed-solid topology or decode external/compressed assets.
 */
export function extractWorldSurfaceMesh(
  root: Object3D,
  identity: SurfaceMeshIdentity,
  calibration?: WorldModelTransform,
  options: WorldSurfaceMeshOptions = {},
): SurfaceMeshResult {
  const bounds = options.boundsXY;
  const maxTriangles = options.maxTriangles ?? Number.POSITIVE_INFINITY;
  if (
    (bounds &&
      (![bounds.minX, bounds.minY, bounds.maxX, bounds.maxY].every(Number.isFinite) ||
        bounds.minX > bounds.maxX ||
        bounds.minY > bounds.maxY)) ||
    (maxTriangles !== Number.POSITIVE_INFINITY && (!Number.isSafeInteger(maxTriangles) || maxTriangles < 1))
  )
    return {
      ok: false,
      error: { code: "INVALID_GEOMETRY", message: "Surface extraction bounds or budget are invalid." },
    };
  if (
    ![identity.worldId, identity.revisionId, identity.assetId, identity.transformKey].every(
      (value) => typeof value === "string" && value.length > 0,
    )
  )
    return { ok: false, error: { code: "INVALID_IDENTITY", message: "World source identity is incomplete." } };
  if (
    calibration &&
    ![
      calibration.groundOffsetX,
      calibration.groundOffsetY,
      calibration.groundOffsetZ,
      calibration.groundRollDeg,
      calibration.groundTiltDeg,
      calibration.groundYawDeg,
      calibration.scale,
      calibration.northDeg,
    ].every(Number.isFinite)
  )
    return { ok: false, error: { code: "INVALID_TRANSFORM", message: "World calibration must be finite." } };
  const calibrationMatrix = new Matrix4();
  if (calibration) {
    const euler = worldTransformToEnuEulerRad(calibration);
    calibrationMatrix.makeRotationFromEuler(new Euler(euler.x, euler.y, euler.z, euler.order));
    const scale = Math.max(0.000001, calibration.scale);
    calibrationMatrix.scale(new Vector3(scale, scale, scale));
    calibrationMatrix.setPosition(calibration.groundOffsetX, calibration.groundOffsetY, calibration.groundOffsetZ);
  }
  const axisMatrix = new Matrix4().makeRotationX(Math.PI / 2);
  const localMatrix = (object: Object3D) =>
    object.matrixAutoUpdate
      ? new Matrix4().compose(object.position, object.quaternion, object.scale)
      : object.matrix.clone();
  const ancestors: Object3D[] = [];
  for (let parent = root.parent; parent; parent = parent.parent) ancestors.unshift(parent);
  let parentWorld = new Matrix4();
  for (const ancestor of ancestors) {
    parentWorld = ancestor.matrixWorldAutoUpdate
      ? parentWorld.clone().multiply(localMatrix(ancestor))
      : ancestor.matrixWorld.clone();
  }
  const triangles: SurfaceTriangle[] = [];
  let error: SurfaceMeshError | undefined;
  const fail = (code: SurfaceMeshError["code"], primitiveId: string, message: string) => {
    error = { code, primitiveId, message };
  };
  const visit = (object: Object3D, parent: Matrix4, primitiveId: string) => {
    if (error || !object.visible) return;
    const world = object.matrixWorldAutoUpdate
      ? parent.clone().multiply(localMatrix(object))
      : object.matrixWorld.clone();
    if (!world.elements.every(Number.isFinite)) {
      fail("INVALID_TRANSFORM", primitiveId, "Node transform must be finite.");
      return;
    }
    const mesh = object as Mesh;
    if (mesh.isMesh) {
      if (
        (object as Mesh & { isSkinnedMesh?: boolean; isInstancedMesh?: boolean }).isSkinnedMesh ||
        (object as Mesh & { isInstancedMesh?: boolean }).isInstancedMesh ||
        Object.values(mesh.geometry.morphAttributes).some((attributes) => (attributes?.length ?? 0) > 0)
      ) {
        fail("UNSUPPORTED_GEOMETRY", primitiveId, "Skinned, instanced and morph geometry needs a pose adapter.");
        return;
      }
      const position = mesh.geometry.getAttribute("position");
      const index = mesh.geometry.getIndex();
      const available = index?.count ?? position?.count ?? 0;
      const { start, count } = mesh.geometry.drawRange;
      const end = count === Number.POSITIVE_INFINITY ? available : Math.min(available, start + count);
      if (
        !position ||
        position.itemSize < 3 ||
        !Number.isInteger(available) ||
        !Number.isInteger(start) ||
        !Number.isInteger(end) ||
        start < 0 ||
        end < start ||
        start % 3 !== 0 ||
        (end - start) % 3 !== 0
      ) {
        fail("INVALID_GEOMETRY", primitiveId, "Triangle positions, indices or draw range are invalid.");
        return;
      }
      const materials = Array.isArray(mesh.material) ? mesh.material : null;
      if (
        materials &&
        mesh.geometry.groups.some(
          (group) =>
            !Number.isInteger(group.start) ||
            group.start < 0 ||
            group.start % 3 !== 0 ||
            !Number.isInteger(group.count) ||
            group.count < 0 ||
            group.count % 3 !== 0 ||
            !Number.isInteger(group.materialIndex ?? 0) ||
            !materials[group.materialIndex ?? 0],
        )
      ) {
        fail("INVALID_GEOMETRY", primitiveId, "Material group range or index is invalid.");
        return;
      }
      const transform = calibrationMatrix.clone().multiply(axisMatrix).multiply(world);
      for (let offset = start; offset < end; offset += 3) {
        const rendered = materials
          ? mesh.geometry.groups.some(
              (group) =>
                offset >= group.start &&
                offset + 3 <= group.start + group.count &&
                materials[group.materialIndex ?? 0]?.visible,
            )
          : !Array.isArray(mesh.material) && mesh.material.visible;
        if (!rendered) continue;
        const vertices: Vector3[] = [];
        for (let corner = 0; corner < 3; corner += 1) {
          const vertexIndex = index ? index.getX(offset + corner) : offset + corner;
          if (!Number.isInteger(vertexIndex) || vertexIndex < 0 || vertexIndex >= position.count) {
            fail("INVALID_GEOMETRY", primitiveId, "Triangle index lies outside its position buffer.");
            return;
          }
          const vertex = new Vector3().fromBufferAttribute(position, vertexIndex).applyMatrix4(transform);
          if (![vertex.x, vertex.y, vertex.z].every(Number.isFinite)) {
            fail("INVALID_GEOMETRY", primitiveId, "Triangle positions must be finite.");
            return;
          }
          vertices.push(vertex);
        }
        const [a, b, c] = vertices;
        if (!a || !b || !c) return;
        if (
          bounds &&
          (Math.max(a.x, b.x, c.x) < bounds.minX ||
            Math.min(a.x, b.x, c.x) > bounds.maxX ||
            Math.max(a.y, b.y, c.y) < bounds.minY ||
            Math.min(a.y, b.y, c.y) > bounds.maxY)
        )
          continue;
        const area = b.clone().sub(a).cross(c.clone().sub(a)).length();
        if (!Number.isFinite(area) || area === 0) {
          fail("DEGENERATE_TRIANGLE", primitiveId, "Triangle has no finite surface area.");
          return;
        }
        if (triangles.length >= maxTriangles) {
          fail(
            "GEOMETRY_BUDGET",
            primitiveId,
            "Selected surface exceeds its triangle budget. Reduce the selected area.",
          );
          return;
        }
        const point = (v: Vector3) => Object.freeze({ x: v.x, y: v.y, z: v.z });
        triangles.push(
          Object.freeze({ a: point(a), b: point(b), c: point(c), primitiveId, triangleIndex: offset / 3 }),
        );
      }
    }
    object.children.forEach((child, childIndex) => visit(child, world, `${primitiveId}/${childIndex}`));
  };
  if (ancestors.every((ancestor) => ancestor.visible)) visit(root, parentWorld, "root");
  if (error) return { ok: false, error };
  if (triangles.length === 0)
    return { ok: false, error: { code: "EMPTY_MESH", message: "No visible static triangles were found." } };
  return {
    ok: true,
    mesh: Object.freeze({
      frame: "MISSION_ENU_METERS",
      identity: Object.freeze({ ...identity }),
      triangles: Object.freeze(triangles),
    }),
  };
}
