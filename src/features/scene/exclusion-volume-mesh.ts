import type { Cartesian3, Color, Primitive, Viewer } from "cesium";
import type { ExclusionSolidMesh, GeoOrigin, SurfaceMeshIdentity, SurfaceVector3 } from "@/domain/mission-model";
import { enuToLngLat } from "./mission-scene-helpers";
import { addExclusionVolumeEdges } from "./exclusion-volume-edges";
export { extractExclusionCreaseEdges } from "./exclusion-volume-edges";

type CesiumNS = typeof import("cesium");

export type ExclusionVolumeRole = "exclusion-volume-committed" | "exclusion-volume-draft";

export interface ExclusionDraftPreview {
  readonly key?: string;
  readonly mesh: ExclusionSolidMesh;
  readonly bottomZ?: number;
  readonly topZ?: number;
  readonly source?: SurfaceMeshIdentity;
}

/** True when a draft is a polygon Exclusion zone on a non-blank 3D World mission. */
export function isWorldExclusionPolygonDraft(
  mission: { worldType?: string; world?: string },
  draftTool: string,
  shape: "polygon" | "cylinder",
): boolean {
  return (
    (draftTool === "avoid" || draftTool === "inclusion") &&
    shape === "polygon" &&
    mission.worldType === "3D" &&
    mission.world !== "Blank space"
  );
}

/** Cache key for the draft Exclusion preview solid, including resolved recipe key. */
export function draftExclusionMeshKey(preview: ExclusionDraftPreview, worldModelSurfaceKey: string): string {
  return `${worldModelSurfaceKey}|${preview.key ?? ""}|${preview.bottomZ ?? ""}|${preview.topZ ?? ""}|${preview.mesh.vertices.length}:${preview.mesh.indices.length}`;
}

type WorldTransformLike = {
  groundOffsetX: number;
  groundOffsetY: number;
  groundOffsetZ: number;
  groundRollDeg: number;
  groundTiltDeg: number;
  groundYawDeg: number;
  scale: number;
  northDeg: number;
};

type VolumePrimitive = Primitive & {
  _msSurfaceRole?: ExclusionVolumeRole;
  _msSurfaceId?: string;
  _msSurfaceKey?: string;
};

/** Canonical transform key matching world-model-transform and surface cache keys. */
export function worldTransformKey(source?: { assetId?: string; worldTransform?: WorldTransformLike }): string {
  const t = source?.worldTransform;
  return [
    source?.assetId ?? "no-world-asset",
    t?.groundOffsetX ?? 0,
    t?.groundOffsetY ?? 0,
    t?.groundOffsetZ ?? 0,
    t?.groundRollDeg ?? 0,
    t?.groundTiltDeg ?? 0,
    t?.groundYawDeg ?? 0,
    t?.scale ?? 1,
    t?.northDeg ?? 0,
  ].join(":");
}

/** Exact ENU -> ECEF point conversion matching createWorldModelFrame & geodeticToSurfaceEnu. */
export function surfaceEnuToCartesian(Cesium: CesiumNS, origin: GeoOrigin, point: SurfaceVector3): Cartesian3 {
  const enuOrigin = Cesium.Cartesian3.fromDegrees(origin.lng, origin.lat, 0);
  const enuFrame = Cesium.Transforms.eastNorthUpToFixedFrame(enuOrigin);
  return Cesium.Matrix4.multiplyByPoint(
    enuFrame,
    new Cesium.Cartesian3(point.x, point.y, point.z),
    new Cesium.Cartesian3(),
  );
}

/** Shared exact 3D draft coordinate so Exclusion markers and outline lines never diverge. */
export function exclusionDraftPointEnu(
  point: { x: number; y: number; z?: number },
  defaultAltM: number,
): SurfaceVector3 {
  return {
    x: point.x,
    y: point.y,
    z: typeof point.z === "number" && Number.isFinite(point.z) ? point.z : defaultAltM,
  };
}

/** Pure equality guard confirming marker and line endpoints coincide in 3D ENU. */
export function exclusionDraftPointsMatch(markerPoint: SurfaceVector3, linePoint: SurfaceVector3): boolean {
  return markerPoint.x === linePoint.x && markerPoint.y === linePoint.y && markerPoint.z === linePoint.z;
}

/** Convert a draft point to Cesium Cartesian3 using the exact same path for marker and outline. */
export function exclusionDraftPointCartesian(
  Cesium: CesiumNS,
  origin: GeoOrigin,
  point: { x: number; y: number; z?: number },
  defaultAltM: number,
  useSurfaceEnu: boolean,
  renderedHeight: (point: { x: number; y: number; z: number }) => number,
): Cartesian3 {
  const enu = exclusionDraftPointEnu(point, defaultAltM);
  if (useSurfaceEnu && typeof point.z === "number" && Number.isFinite(point.z)) {
    return surfaceEnuToCartesian(Cesium, origin, enu);
  }
  const geo = enuToLngLat(enu.x, enu.y, origin);
  return Cesium.Cartesian3.fromDegrees(geo.lng, geo.lat, renderedHeight(enu));
}

/** Pure, non-mutating extraction of packed ECEF triangle buffers from a resolved solid mesh. */
export function extractExclusionMeshPositions<T extends { x: number; y: number; z: number }>(
  mesh: ExclusionSolidMesh,
  origin: GeoOrigin,
  toWorldPoint: (origin: GeoOrigin, point: SurfaceVector3) => T,
): { positions: Float64Array; indices: Uint16Array | Uint32Array; vertexCount: number; triangleCount: number } {
  const vertexCount = mesh.vertices.length;
  const positions = new Float64Array(vertexCount * 3);
  for (let i = 0; i < vertexCount; i += 1) {
    const vertex = mesh.vertices[i];
    if (!vertex) continue;
    const world = toWorldPoint(origin, vertex);
    positions[i * 3] = world.x;
    positions[i * 3 + 1] = world.y;
    positions[i * 3 + 2] = world.z;
  }
  const indexCount = mesh.indices.length;
  const indices = vertexCount < 65_536 ? new Uint16Array(indexCount) : new Uint32Array(indexCount);
  for (let i = 0; i < indexCount; i += 1) {
    indices[i] = mesh.indices[i] ?? 0;
  }
  return { positions, indices, vertexCount, triangleCount: Math.floor(indexCount / 3) };
}

function volumeKey(
  mesh: ExclusionSolidMesh,
  origin: GeoOrigin,
  fill: Color,
  outline: Color,
  meshKey?: string,
  omitVerticalEdges = false,
): string {
  const colorPart = [
    fill.red,
    fill.green,
    fill.blue,
    fill.alpha,
    outline.red,
    outline.green,
    outline.blue,
    outline.alpha,
  ]
    .map((n) => n.toFixed(4))
    .join(",");
  return `${origin.lat.toFixed(7)},${origin.lng.toFixed(7)}|${colorPart}|${meshKey ?? `${mesh.vertices.length}:${mesh.indices.length}`}|${omitVerticalEdges ? "2rim" : "full"}`;
}

function volumePrimitives(viewer: Viewer, role: ExclusionVolumeRole): VolumePrimitive[] {
  const primitives = viewer.scene.primitives;
  const result: VolumePrimitive[] = [];
  if (!primitives) return result;
  for (let i = 0; i < primitives.length; i += 1) {
    const primitive = primitives.get(i) as VolumePrimitive | undefined;
    if (primitive?._msSurfaceRole === role) result.push(primitive);
  }
  return result;
}

/** Add or update a closed resolved Exclusion solid mesh in Cesium using exact ENU-to-ECEF conversion. */
export function ensureExclusionVolumePrimitive({
  viewer,
  Cesium,
  role,
  surfaceId,
  mesh,
  origin,
  color,
  outlineColor,
  meshKey,
  pickId,
  allowPicking = false,
  omitVerticalEdges = false,
}: {
  viewer: Viewer;
  Cesium: CesiumNS;
  role: ExclusionVolumeRole;
  surfaceId: string;
  mesh: ExclusionSolidMesh;
  origin: GeoOrigin;
  color: Color;
  outlineColor: Color;
  meshKey?: string;
  pickId?: string;
  allowPicking?: boolean;
  omitVerticalEdges?: boolean;
}): boolean {
  if (mesh.vertices.length < 4 || mesh.indices.length < 12) return false;
  const key = volumeKey(mesh, origin, color, outlineColor, meshKey, omitVerticalEdges);
  const matching = volumePrimitives(viewer, role).filter((p) => p._msSurfaceId === surfaceId);
  if (matching.length >= 1 && matching.every((p) => p._msSurfaceKey === key)) return true;
  for (const prev of matching) viewer.scene.primitives.remove(prev);

  const buffers = extractExclusionMeshPositions(mesh, origin, (o, pt) => surfaceEnuToCartesian(Cesium, o, pt));
  const boundingSphere = Cesium.BoundingSphere.fromVertices(Array.from(buffers.positions));
  const makeGeom = (values: Float64Array, indices: Uint16Array | Uint32Array, primitiveType: number) =>
    new Cesium.Geometry({
      attributes: {
        position: new Cesium.GeometryAttribute({
          componentDatatype: Cesium.ComponentDatatype.DOUBLE,
          componentsPerAttribute: 3,
          values,
        }),
      } as import("cesium").GeometryAttributes,
      indices,
      primitiveType,
      boundingSphere,
    });
  const addPrim = (
    geometry: import("cesium").Geometry,
    c: Color,
    translucent: boolean,
    closed: boolean,
    pick: boolean,
    id?: unknown,
  ) => {
    const prim = new Cesium.Primitive({
      geometryInstances: new Cesium.GeometryInstance({
        id,
        geometry,
        attributes: { color: Cesium.ColorGeometryInstanceAttribute.fromColor(c) },
      }),
      appearance: new Cesium.PerInstanceColorAppearance({
        flat: true,
        ...(closed ? { faceForward: false, closed: true } : {}),
        translucent,
      }),
      asynchronous: false,
      allowPicking: pick,
      releaseGeometryInstances: true,
    });
    Object.assign(prim, { _msSurfaceRole: role, _msSurfaceId: surfaceId, _msSurfaceKey: key });
    viewer.scene.primitives.add(prim);
  };
  addPrim(
    makeGeom(buffers.positions, buffers.indices, Cesium.PrimitiveType.TRIANGLES),
    color,
    true,
    true,
    allowPicking,
    allowPicking && pickId ? { id: pickId } : undefined,
  );
  addExclusionVolumeEdges({
    viewer,
    Cesium,
    mesh,
    positions: buffers.positions,
    outlineColor,
    role,
    surfaceId,
    key,
    omitVerticalEdges,
  });
  return true;
}

export function pruneExclusionVolumePrimitives(
  viewer: Viewer,
  role: ExclusionVolumeRole,
  keepIds: ReadonlySet<string>,
): void {
  for (const primitive of volumePrimitives(viewer, role)) {
    if (!primitive._msSurfaceId || !keepIds.has(primitive._msSurfaceId)) viewer.scene.primitives.remove(primitive);
  }
}

export function clearExclusionVolumePrimitives(viewer: Viewer, role: ExclusionVolumeRole): void {
  for (const primitive of volumePrimitives(viewer, role)) viewer.scene.primitives.remove(primitive);
}

/** Resolve draft marker/line point conversion using exact shared coordinates for Exclusion. */
export function resolveDraftLinePositions(
  Cesium: CesiumNS,
  origin: GeoOrigin,
  draftPoints: readonly { x: number; y: number; z?: number }[],
  draftTool: string,
  defaultDraftAlt: number,
  draftOutlineAlt: number,
  worldModelActive: boolean,
  renderedHeight: (point: { x: number; y: number; z: number }) => number,
): Cartesian3[] {
  if (draftTool === "avoid" || draftTool === "inclusion") {
    return draftPoints.map((p) =>
      exclusionDraftPointCartesian(Cesium, origin, p, defaultDraftAlt, worldModelActive, renderedHeight),
    );
  }
  return draftPoints.map((p) => {
    const g = enuToLngLat(p.x, p.y, origin);
    const alt = typeof p.z === "number" ? p.z : draftOutlineAlt;
    if (draftTool === "noLanding" && worldModelActive && typeof p.z === "number" && Number.isFinite(p.z)) {
      return surfaceEnuToCartesian(Cesium, origin, { x: p.x, y: p.y, z: p.z + 0.04 });
    }
    return Cesium.Cartesian3.fromDegrees(g.lng, g.lat, renderedHeight({ ...p, z: alt }));
  });
}

/** Render a resolved placed Exclusion solid, or a subtle dashed footprint outline when unresolved.
 * Returns true whenever `avoid.placement` is present so callers never fall back to legacy scalar prisms. */
export function renderPlacedAvoidVolume(
  viewer: Viewer,
  Cesium: CesiumNS,
  origin: GeoOrigin,
  avoid: {
    id: string;
    shape?: "polygon" | "cylinder";
    points?: readonly { x: number; y: number }[];
    baseAltM?: number;
    placement?: { resolved?: { key: string; mesh: ExclusionSolidMesh } };
  },
  selected: boolean,
  fill: Color,
  outline: Color,
  activeIds: Set<string>,
): boolean {
  if (!avoid.placement) return false;
  const resolved = avoid.placement.resolved;
  if (resolved) {
    const ok = ensureExclusionVolumePrimitive({
      viewer,
      Cesium,
      role: "exclusion-volume-committed",
      surfaceId: avoid.id,
      mesh: resolved.mesh,
      origin,
      color: fill.withAlpha(selected ? 0.4 : 0.2),
      outlineColor: outline,
      meshKey: resolved.key,
      pickId: `ms-avoid-${avoid.id}`,
      allowPicking: true,
      omitVerticalEdges: avoid.shape === "cylinder",
    });
    if (ok) {
      activeIds.add(avoid.id);
      return true;
    }
  }
  const ring = avoid.points ?? [];
  if (ring.length >= 3) {
    const alt = Math.max(0, avoid.baseAltM ?? 0);
    const closed = ring[0] ? [...ring, ring[0]] : ring;
    const flat = closed.flatMap((p) => {
      const g = enuToLngLat(p.x, p.y, origin);
      return [g.lng, g.lat, alt];
    });
    const dash = new Cesium.PolylineDashMaterialProperty({ color: outline });
    viewer.entities.add({
      id: `ms-avoid-outline-${avoid.id}`,
      polyline: {
        positions: Cesium.Cartesian3.fromDegreesArrayHeights(flat),
        width: selected ? 3 : 1.5,
        material: dash,
        depthFailMaterial: dash,
        arcType: Cesium.ArcType.NONE,
      },
    });
  }
  return true;
}

/** Convenience wrapper rendering the transient draft Exclusion preview solid. */
export function renderDraftExclusionVolume(
  viewer: Viewer,
  Cesium: CesiumNS,
  origin: GeoOrigin,
  preview: ExclusionDraftPreview | null,
  worldModelSurfaceKey: string,
  fill: Color,
  outline: Color,
  shape?: "polygon" | "cylinder",
): boolean {
  if (!preview) return false;
  return ensureExclusionVolumePrimitive({
    viewer,
    Cesium,
    role: "exclusion-volume-draft",
    surfaceId: "pending-exclusion-volume",
    mesh: preview.mesh,
    origin,
    color: fill,
    outlineColor: outline,
    meshKey: draftExclusionMeshKey(preview, worldModelSurfaceKey),
    allowPicking: false,
    omitVerticalEdges: shape === "cylinder",
  });
}

/** Shared marker position matching resolveDraftLinePositions for Exclusion drafts. */
export function resolveDraftMarkerPosition(
  Cesium: CesiumNS,
  origin: GeoOrigin,
  point: { x: number; y: number; z?: number },
  draftTool: string,
  defaultDraftAlt: number,
  worldModelActive: boolean,
  renderedHeight: (point: { x: number; y: number; z: number }) => number,
): Cartesian3 {
  if (draftTool === "avoid" || draftTool === "inclusion") {
    return exclusionDraftPointCartesian(Cesium, origin, point, defaultDraftAlt, worldModelActive, renderedHeight);
  }
  if (draftTool === "noLanding" && worldModelActive && typeof point.z === "number" && Number.isFinite(point.z)) {
    return surfaceEnuToCartesian(Cesium, origin, { x: point.x, y: point.y, z: point.z + 0.04 });
  }
  const g = enuToLngLat(point.x, point.y, origin);
  return Cesium.Cartesian3.fromDegrees(
    g.lng,
    g.lat,
    renderedHeight({ ...point, z: typeof point.z === "number" ? point.z : defaultDraftAlt }),
  );
}

/** Shared draped wall geometry builder for legacy draft previews on 3D World meshes. */
export function buildDrapedDraftWall(
  Cesium: CesiumNS,
  origin: GeoOrigin,
  ring: readonly { x: number; y: number }[],
  groundHeights: readonly number[],
  centerGround: number,
  surfaceOffset: number,
  topHeight: number,
): { positions: Cartesian3[]; minimumHeights: number[]; maximumHeights: number[] } {
  const positions: number[] = [];
  const minimumHeights: number[] = [];
  const maximumHeights: number[] = [];
  for (let index = 0; index <= ring.length; index += 1) {
    const ringIndex = index % ring.length;
    const point = ring[ringIndex];
    if (!point) continue;
    const geo = enuToLngLat(point.x, point.y, origin);
    positions.push(geo.lng, geo.lat);
    minimumHeights.push((groundHeights[ringIndex] ?? centerGround) + surfaceOffset - 0.25);
    maximumHeights.push(topHeight);
  }
  return { positions: Cesium.Cartesian3.fromDegreesArray(positions), minimumHeights, maximumHeights };
}

/** Shared draft close-checkmark billboard payload helper. */
export function buildDraftCheckConfig(position: Cartesian3, image: string) {
  return {
    id: "ms-pending-check",
    position,
    billboard: { image, width: 28, height: 28, disableDepthTestDistance: Number.POSITIVE_INFINITY },
  };
}

/** Shared Exclusion/draft marker and polyline sync payload helper (keeps scene-draft-sync compact). */
export function buildDraftMarkerConfig(
  Cesium: CesiumNS,
  index: number,
  position: Cartesian3,
  hidePoint: boolean,
  outlineColor: Color,
) {
  return {
    id: `ms-pending-${index}`,
    position,
    point: hidePoint
      ? undefined
      : {
          pixelSize: 9,
          color: Cesium.Color.WHITE,
          outlineColor,
          outlineWidth: 2,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
    label: {
      text: String(index + 1),
      font: "600 10px sans-serif",
      fillColor: Cesium.Color.WHITE,
      pixelOffset: new Cesium.Cartesian2(0, 15),
      disableDepthTestDistance: Number.POSITIVE_INFINITY,
    },
  };
}
