import type { Color, Viewer } from "cesium";
import type { ExclusionSolidMesh } from "@/domain/mission-model";

type CesiumNS = typeof import("cesium");
export type EdgeRole = "exclusion-volume-committed" | "exclusion-volume-draft";

/** Extract sharp or boundary edges for fallback meshes without paired prism topology. */
export function extractExclusionCreaseEdges(mesh: ExclusionSolidMesh, omitVerticalEdges = false): number[] {
  const edgeFaces = new Map<string, Array<{ a: number; b: number; nx: number; ny: number; nz: number }>>();
  const add = (a: number, b: number, nx: number, ny: number, nz: number) => {
    const low = Math.min(a, b);
    const high = Math.max(a, b);
    const key = `${low}:${high}`;
    const faces = edgeFaces.get(key) ?? [];
    faces.push({ a: low, b: high, nx, ny, nz });
    edgeFaces.set(key, faces);
  };
  for (let i = 0; i + 2 < mesh.indices.length; i += 3) {
    const [ia = -1, ib = -1, ic = -1] = [mesh.indices[i], mesh.indices[i + 1], mesh.indices[i + 2]];
    const [a, b, c] = [mesh.vertices[ia], mesh.vertices[ib], mesh.vertices[ic]];
    if (!a || !b || !c) continue;
    const [abx, aby, abz] = [b.x - a.x, b.y - a.y, b.z - a.z];
    const [acx, acy, acz] = [c.x - a.x, c.y - a.y, c.z - a.z];
    const [nx, ny, nz] = [aby * acz - abz * acy, abz * acx - abx * acz, abx * acy - aby * acx];
    const length = Math.hypot(nx, ny, nz);
    if (length <= 1e-12) continue;
    const normal = [nx / length, ny / length, nz / length];
    add(ia, ib, normal[0]!, normal[1]!, normal[2]!);
    add(ib, ic, normal[0]!, normal[1]!, normal[2]!);
    add(ic, ia, normal[0]!, normal[1]!, normal[2]!);
  }
  const result: number[] = [];
  for (const faces of edgeFaces.values()) {
    const first = faces[0];
    const second = faces[1];
    if (!first) continue;
    const a = mesh.vertices[first.a];
    const b = mesh.vertices[first.b];
    const edgeLength = a && b ? Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) : 0;
    const horizontalLength = a && b ? Math.hypot(b.x - a.x, b.y - a.y) : 0;
    const vertical = edgeLength > 0 && horizontalLength / edgeLength <= 0.01;
    if (
      (!omitVerticalEdges || !vertical) &&
      (!second || faces.length !== 2 || first.nx * second.nx + first.ny * second.ny + first.nz * second.nz < 0.99985)
    )
      result.push(first.a, first.b);
  }
  return result;
}

/** Render paired prism corners and rims in an immediate-mode collection; use crease LINES otherwise. */
export function addExclusionVolumeEdges({
  viewer,
  Cesium,
  mesh,
  positions,
  outlineColor,
  role,
  surfaceId,
  key,
  omitVerticalEdges = false,
}: {
  viewer: Viewer;
  Cesium: CesiumNS;
  mesh: ExclusionSolidMesh;
  positions: Float64Array;
  outlineColor: Color;
  role: EdgeRole;
  surfaceId: string;
  key: string;
  omitVerticalEdges?: boolean;
}) {
  const half = mesh.vertices.length / 2;
  const paired = mesh.vertices.length >= 6 && mesh.vertices.length % 2 === 0;
  const canPolyline = Boolean(Cesium.PolylineCollection);
  const add = (geometry: import("cesium").Geometry, color: Color, translucent: boolean) => {
    const primitive = new Cesium.Primitive({
      geometryInstances: new Cesium.GeometryInstance({
        geometry,
        attributes: { color: Cesium.ColorGeometryInstanceAttribute.fromColor(color) },
      }),
      appearance: new Cesium.PerInstanceColorAppearance({ flat: true, translucent }),
      asynchronous: false,
      allowPicking: false,
      releaseGeometryInstances: true,
    });
    Object.assign(primitive, { _msSurfaceRole: role, _msSurfaceId: surfaceId, _msSurfaceKey: key });
    viewer.scene.primitives.add(primitive);
  };
  if (paired && canPolyline) {
    const collection = new Cesium.PolylineCollection();
    const addLine = (indices: number[], width: number, color: Color) => {
      const linePositions: import("cesium").Cartesian3[] = [];
      for (const index of indices) {
        const offset = index * 3;
        linePositions.push(new Cesium.Cartesian3(positions[offset]!, positions[offset + 1]!, positions[offset + 2]!));
      }
      collection.add({
        positions: linePositions,
        width,
        material: Cesium.Material.fromType("Color", { color }),
        arcType: Cesium.ArcType.NONE,
      });
    };
    if (!omitVerticalEdges) {
      for (let i = 0; i < half; i += 1) addLine([i, i + half], 1, outlineColor.withAlpha(1));
    }
    addLine([...Array.from({ length: half }, (_, i) => i + half), half], 1, outlineColor.withAlpha(0.95));
    addLine([...Array.from({ length: half }, (_, i) => i), 0], 1, outlineColor.withAlpha(0.95));
    Object.assign(collection, { _msSurfaceRole: role, _msSurfaceId: surfaceId, _msSurfaceKey: key });
    viewer.scene.primitives.add(collection);
    return;
  }
  const indices = extractExclusionCreaseEdges(mesh, omitVerticalEdges);
  if (!indices.length) return;
  const edgeIndices = mesh.vertices.length < 65_536 ? new Uint16Array(indices) : new Uint32Array(indices);
  add(
    new Cesium.Geometry({
      attributes: {
        position: new Cesium.GeometryAttribute({
          componentDatatype: Cesium.ComponentDatatype.DOUBLE,
          componentsPerAttribute: 3,
          values: new Float64Array(positions),
        }),
      } as import("cesium").GeometryAttributes,
      indices: edgeIndices,
      primitiveType: Cesium.PrimitiveType.LINES,
      boundingSphere: Cesium.BoundingSphere.fromVertices(Array.from(positions)),
    }),
    outlineColor,
    outlineColor.alpha < 1,
  );
}
