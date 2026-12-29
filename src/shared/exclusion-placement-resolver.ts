import type { ManifoldToplevel } from "manifold-3d";
import { buildRelativeExclusionVolume } from "@/domain/exclusion-relative-volume";
import { sameSurfaceIdentity } from "@/domain/exclusion-surface-patch";
import type { ExclusionSolidMesh } from "@/domain/exclusion-solid-query";
import type { SurfaceHit, SurfaceMeshIdentity } from "@/domain/exclusion-surface-types";
import type { ExclusionSourceFace } from "./exclusion-solid-kernel";
import type { PlacementPoint2, SurfaceColumnSampleResult, WorldSurfaceAsset } from "./world-surface-asset";
import type { Matrix4, Object3D } from "three";
import type { Mesh } from "three";

export function createWorldColumnSampler(
  transform: Matrix4,
  nodes: Iterable<Object3D>,
  triangleCount: number,
  disposed: () => boolean,
): (
  points: readonly PlacementPoint2[],
  boundsXY: { minX: number; minY: number; maxX: number; maxY: number },
) => SurfaceColumnSampleResult {
  const sourceTriangles = new Float64Array(triangleCount * 9);
  let sourceOffset = 0;
  for (const node of nodes) {
    const mesh = node as Mesh;
    if (!mesh.isMesh) continue;
    let visible = true;
    for (let parent: Object3D | null = mesh; parent; parent = parent.parent) if (!parent.visible) visible = false;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    if (!visible || materials.every((material) => !material.visible)) continue;
    const pos = mesh.geometry.getAttribute("position"),
      index = mesh.geometry.getIndex();
    if (!pos) continue;
    const matrix = transform.clone().multiply(mesh.matrixWorld),
      e = matrix.elements,
      count = index?.count ?? pos.count;
    const groups = mesh.geometry.groups;
    let groupIndex = 0;
    for (let i = 0; i < count; i += 3) {
      if (Array.isArray(mesh.material) && groups.length > 0) {
        while (groupIndex < groups.length && i >= groups[groupIndex]!.start + groups[groupIndex]!.count) groupIndex++;
        const group = groups[groupIndex];
        if (
          !group ||
          i < group.start ||
          i + 2 >= group.start + group.count ||
          materials[group.materialIndex ?? -1]?.visible === false
        )
          continue;
      }
      for (let vertex = 0; vertex < 3; vertex++) {
        const at = index ? index.getX(i + vertex) : i + vertex,
          x = pos.getX(at),
          y = pos.getY(at),
          z = pos.getZ(at);
        sourceTriangles[sourceOffset++] = e[0]! * x + e[4]! * y + e[8]! * z + e[12]!;
        sourceTriangles[sourceOffset++] = e[1]! * x + e[5]! * y + e[9]! * z + e[13]!;
        sourceTriangles[sourceOffset++] = e[2]! * x + e[6]! * y + e[10]! * z + e[14]!;
      }
    }
  }
  const cellSizeM = 10,
    cellIndex = new Map<string, number[]>();
  for (let offset = 0; offset < sourceOffset; offset += 9) {
    const minX = Math.floor(
      Math.min(sourceTriangles[offset] ?? 0, sourceTriangles[offset + 3] ?? 0, sourceTriangles[offset + 6] ?? 0) /
        cellSizeM,
    );
    const maxX = Math.floor(
      Math.max(sourceTriangles[offset] ?? 0, sourceTriangles[offset + 3] ?? 0, sourceTriangles[offset + 6] ?? 0) /
        cellSizeM,
    );
    const minY = Math.floor(
      Math.min(sourceTriangles[offset + 1] ?? 0, sourceTriangles[offset + 4] ?? 0, sourceTriangles[offset + 7] ?? 0) /
        cellSizeM,
    );
    const maxY = Math.floor(
      Math.max(sourceTriangles[offset + 1] ?? 0, sourceTriangles[offset + 4] ?? 0, sourceTriangles[offset + 7] ?? 0) /
        cellSizeM,
    );
    for (let y = minY; y <= maxY && y - minY < 16; y++)
      for (let x = minX; x <= maxX && x - minX < 16; x++) {
        const key = `${x},${y}`,
          cell = cellIndex.get(key);
        if (cell) cell.push(offset);
        else cellIndex.set(key, [offset]);
      }
  }
  return (points, boundsXY) => {
    if (disposed()) return { ok: false, error: "INVALID_MESH" };
    if (
      ![boundsXY.minX, boundsXY.minY, boundsXY.maxX, boundsXY.maxY].every(Number.isFinite) ||
      boundsXY.minX >= boundsXY.maxX ||
      boundsXY.minY >= boundsXY.maxY
    )
      return { ok: false, error: "INVALID_BOUNDS" };
    if (
      !points.every(
        (p) =>
          Number.isFinite(p.x) &&
          Number.isFinite(p.y) &&
          p.x >= boundsXY.minX &&
          p.x <= boundsXY.maxX &&
          p.y >= boundsXY.minY &&
          p.y <= boundsXY.maxY,
      )
    )
      return { ok: false, error: "INVALID_POINTS" };
    const side = 128,
      pointBuckets: number[][] = Array.from({ length: side * side }, () => []);
    const cellX = (boundsXY.maxX - boundsXY.minX) / side,
      cellY = (boundsXY.maxY - boundsXY.minY) / side;
    const columns: { z: number; nz: number }[][] = points.map(() => []);
    points.forEach((point, pointIndex) => {
      const x = Math.max(0, Math.min(side - 1, Math.floor((point.x - boundsXY.minX) / cellX)));
      const y = Math.max(0, Math.min(side - 1, Math.floor((point.y - boundsXY.minY) / cellY)));
      pointBuckets[y * side + x]?.push(pointIndex);
    });
    const flags = new Uint8Array(sourceOffset / 9),
      candidates: number[] = [];
    for (let y = Math.floor(boundsXY.minY / cellSizeM); y <= Math.floor(boundsXY.maxY / cellSizeM); y++)
      for (let x = Math.floor(boundsXY.minX / cellSizeM); x <= Math.floor(boundsXY.maxX / cellSizeM); x++)
        for (const offset of cellIndex.get(`${x},${y}`) ?? []) {
          const id = offset / 9;
          if (!flags[id]) {
            flags[id] = 1;
            candidates.push(offset);
          }
        }
    for (const offset of candidates) {
      const ax = sourceTriangles[offset] ?? 0,
        ay = sourceTriangles[offset + 1] ?? 0,
        az = sourceTriangles[offset + 2] ?? 0;
      const bx = sourceTriangles[offset + 3] ?? 0,
        by = sourceTriangles[offset + 4] ?? 0,
        bz = sourceTriangles[offset + 5] ?? 0;
      const cx = sourceTriangles[offset + 6] ?? 0,
        cy = sourceTriangles[offset + 7] ?? 0,
        cz = sourceTriangles[offset + 8] ?? 0;
      const loX = Math.min(ax, bx, cx),
        hiX = Math.max(ax, bx, cx),
        loY = Math.min(ay, by, cy),
        hiY = Math.max(ay, by, cy);
      if (loX > boundsXY.maxX || hiX < boundsXY.minX || loY > boundsXY.maxY || hiY < boundsXY.minY) continue;
      const x0 = Math.max(0, Math.min(side - 1, Math.floor((Math.max(loX, boundsXY.minX) - boundsXY.minX) / cellX)));
      const x1 = Math.max(0, Math.min(side - 1, Math.floor((Math.min(hiX, boundsXY.maxX) - boundsXY.minX) / cellX)));
      const y0 = Math.max(0, Math.min(side - 1, Math.floor((Math.max(loY, boundsXY.minY) - boundsXY.minY) / cellY)));
      const y1 = Math.max(0, Math.min(side - 1, Math.floor((Math.min(hiY, boundsXY.maxY) - boundsXY.minY) / cellY)));
      let hasSamplePoint = false;
      for (let y = y0; y <= y1 && !hasSamplePoint; y++)
        for (let x = x0; x <= x1; x++)
          if (pointBuckets[y * side + x]?.length) {
            hasSamplePoint = true;
            break;
          }
      if (!hasSamplePoint) continue;
      const ux = bx - ax,
        uy = by - ay,
        uz = bz - az,
        vx = cx - ax,
        vy = cy - ay,
        vz = cz - az;
      const length = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
      if (!length) continue;
      const nz = (ux * vy - uy * vx) / length;
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++)
          for (const pointIndex of pointBuckets[y * side + x] ?? []) {
            const point = points[pointIndex];
            if (!point) continue;
            const den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
            if (Math.abs(den) < 1e-12) continue;
            const u = ((by - cy) * (point.x - cx) + (cx - bx) * (point.y - cy)) / den;
            const v = ((cy - ay) * (point.x - cx) + (ax - cx) * (point.y - cy)) / den,
              w = 1 - u - v;
            if (u >= -1e-9 && v >= -1e-9 && w >= -1e-9) columns[pointIndex]?.push({ z: u * az + v * bz + w * cz, nz });
          }
    }
    for (const column of columns) column.sort((a, b) => a.z - b.z);
    return { ok: true, columns };
  };
}

export interface ExclusionPlacementRequest {
  readonly mode: "surface" | "offset";
  readonly minimumGapM: number;
  readonly heightM: number;
  readonly anchors: readonly SurfaceHit[];
  readonly requestKey?: string;
  readonly generation?: number;
}
export type ExclusionPlacementResult =
  | {
      readonly ok: true;
      readonly source: SurfaceMeshIdentity;
      readonly mesh: ExclusionSolidMesh;
      readonly bottomZ: number;
      readonly topZ: number;
      readonly requestKey?: string;
      readonly generation?: number;
      readonly sourceFaces?: readonly ExclusionSourceFace[];
    }
  | {
      readonly ok: false;
      readonly diagnostic: { readonly code: string; readonly message: string };
      readonly requestKey?: string;
      readonly generation?: number;
    };
const fail = (code: string, message: string): ExclusionPlacementResult => ({
  ok: false,
  diagnostic: { code, message },
});

/** Shared numeric resolver; reads only the surface identity and picked boundary anchors. */
export async function resolveWorldExclusionPlacement(
  asset: Pick<WorldSurfaceAsset, "identity">,
  request: ExclusionPlacementRequest,
  _options: { kernel?: ManifoldToplevel } = {},
): Promise<ExclusionPlacementResult> {
  const identity = { requestKey: request.requestKey, generation: request.generation };
  try {
    if (!["surface", "offset"].includes(request.mode) || !Number.isFinite(request.heightM) || request.heightM <= 0)
      return { ...fail("INVALID_SETTINGS", "Zone height must be positive."), ...identity };
    if (request.anchors.length < 3 || request.anchors.length > 128)
      return { ...fail("INVALID_FOOTPRINT", "Place between 3 and 128 boundary points."), ...identity };
    if (request.anchors.some((hit) => !sameSurfaceIdentity(hit.identity, asset.identity)))
      return { ...fail("STALE_WORLD", "Boundary points belong to another World revision."), ...identity };
    if (
      request.anchors.some(
        (hit) =>
          hit.frame !== "MISSION_ENU_METERS" ||
          ![hit.position.x, hit.position.y, hit.position.z, hit.normal.x, hit.normal.y, hit.normal.z].every(
            Number.isFinite,
          ),
      )
    )
      return { ...fail("INVALID_SEED", "Boundary anchors must contain finite mission ENU hits."), ...identity };
    const seed = request.anchors[0];
    if (request.mode === "surface" && (!seed || (seed.side === "front" ? seed.normal.z : -seed.normal.z) <= 1e-6))
      return {
        ...fail(
          "UNSUPPORTED_SUPPORT",
          "Select a floor or upward-facing support surface, rather than an underside or vertical wall.",
        ),
        ...identity,
      };
    const boundary = request.anchors.map((hit) => ({ x: hit.position.x, y: hit.position.y }));
    const result = buildRelativeExclusionVolume({
      boundary,
      anchors: request.anchors,
      mode: request.mode,
      heightM: request.heightM,
    });
    return result.ok
      ? {
          ok: true,
          source: { ...asset.identity },
          mesh: result.mesh,
          bottomZ: result.bottomZ,
          topZ: result.topZ,
          ...identity,
        }
      : { ok: false, diagnostic: result.diagnostic, ...identity };
  } catch (error) {
    return {
      ...fail("RESOLUTION_FAILED", error instanceof Error ? error.message : "Surface geometry could not be resolved."),
      ...identity,
    };
  }
}
