import type { Cartesian3, Color, Viewer } from "cesium";
import { zoneKindOf, type AvoidZone, type GeoOrigin, type ExclusionSolidMesh } from "@/domain/mission-model";
import { distanceToDisplay, distanceUnit, type UnitSystem } from "@/shared/measurement-units";
import { enuToLngLat } from "./mission-scene-helpers";
import { ensureExclusionVolumePrimitive, surfaceEnuToCartesian } from "./exclusion-volume-mesh";

type CesiumNS = typeof import("cesium");

function avoidHandleEyeOffset(Cesium: CesiumNS): Cartesian3 {
  return typeof Cesium.Cartesian3 === "function"
    ? new Cesium.Cartesian3(0, 0, -50)
    : ({ x: 0, y: 0, z: -50 } as unknown as Cartesian3);
}

function centroid(points: readonly { x: number; y: number }[], polygon = true) {
  if (polygon && points.length >= 3) {
    let twiceArea = 0;
    let x = 0;
    let y = 0;
    for (let index = 0; index < points.length; index += 1) {
      const current = points[index];
      const next = points[(index + 1) % points.length];
      if (!current || !next) continue;
      const cross = current.x * next.y - next.x * current.y;
      twiceArea += cross;
      x += (current.x + next.x) * cross;
      y += (current.y + next.y) * cross;
    }
    if (Math.abs(twiceArea) > 1e-9) return { x: x / (3 * twiceArea), y: y / (3 * twiceArea) };
  }
  return points.reduce((acc, point) => ({ x: acc.x + point.x / points.length, y: acc.y + point.y / points.length }), {
    x: 0,
    y: 0,
  });
}

function placedAxisBottom(avoid: AvoidZone, center: { x: number; y: number }, topZ: number) {
  const resolved = avoid.placement?.resolved;
  const candidates = resolved?.mesh.vertices.filter(
    (vertex) => Math.hypot(vertex.x - center.x, vertex.y - center.y) < 1e-4,
  );
  const bottom = candidates?.length ? Math.min(...candidates.map((vertex) => vertex.z)) : (resolved?.bottomZ ?? 0);
  return Math.min(bottom, topZ - 0.2);
}

function cartesian(Cesium: CesiumNS, origin: GeoOrigin, point: { x: number; y: number; z: number }) {
  return surfaceEnuToCartesian(Cesium, origin, point);
}

function setProperty(target: { setValue?: (value: unknown) => void } | undefined, value: unknown) {
  target?.setValue?.(value);
}

function setPlacedHandle({
  viewer,
  Cesium,
  origin,
  avoid,
  heightM,
  unitSystem,
  previewTopZ,
  previewBottomZ,
}: {
  viewer: Viewer;
  Cesium: CesiumNS;
  origin: GeoOrigin;
  avoid: AvoidZone;
  heightM: number;
  unitSystem: UnitSystem;
  previewTopZ?: number;
  previewBottomZ?: number;
}) {
  const resolved = avoid.placement?.resolved;
  if (!resolved) return;
  const center = centroid(avoid.points);
  const topZ = previewTopZ ?? resolved.topZ + heightM - (avoid.heightM ?? heightM);
  const bottomZ = previewBottomZ ?? placedAxisBottom(avoid, center, topZ);
  const top = cartesian(Cesium, origin, { ...center, z: topZ });
  const bottom = cartesian(Cesium, origin, { ...center, z: bottomZ });
  const axis = viewer.entities.getById(`ms-avoid-z-${avoid.id}`);
  setProperty(axis?.polyline?.positions as { setValue?: (value: unknown) => void } | undefined, [bottom, top]);
  const handle = viewer.entities.getById(`ms-avoid-height-${avoid.id}`);
  setProperty(handle?.position as { setValue?: (value: unknown) => void } | undefined, top);
  const label = handle?.label?.text;
  setProperty(
    label as { setValue?: (value: unknown) => void } | undefined,
    `${distanceToDisplay(heightM, unitSystem).toFixed(1)} ${distanceUnit(unitSystem)}`,
  );
  const baseHandle = viewer.entities.getById(`ms-avoid-base-${avoid.id}`);
  const base = cartesian(Cesium, origin, { ...center, z: previewBottomZ ?? resolved.bottomZ });
  setProperty(baseHandle?.position as { setValue?: (value: unknown) => void } | undefined, base);
  setProperty(
    baseHandle?.label?.text as { setValue?: (value: unknown) => void } | undefined,
    `Base ${distanceToDisplay(previewBottomZ ?? resolved.bottomZ, unitSystem).toFixed(1)} ${distanceUnit(unitSystem)}`,
  );
}

export function syncAvoidHeightHandles({
  viewer,
  Cesium,
  mission,
  origin,
  selection,
  cssColor,
  preferences,
  renderedHeight,
}: {
  viewer: Viewer;
  Cesium: CesiumNS;
  mission: { avoids: readonly AvoidZone[] };
  origin: GeoOrigin;
  selection: { kind: string; id: string } | null;
  cssColor: (token: "--success" | "--destructive", alpha: number) => Color;
  preferences: { unitSystem: UnitSystem };
  renderedHeight: (point: { x: number; y: number; z: number }) => number;
}) {
  for (const avoid of mission.avoids) {
    if (zoneKindOf(avoid) === "noLanding" || avoid.points.length < 3 || (avoid.placement && !avoid.placement.resolved))
      continue;
    const isPlaced = Boolean(
      avoid.placement?.resolved && (zoneKindOf(avoid) === "exclusion" || zoneKindOf(avoid) === "inclusion"),
    );
    const center = centroid(avoid.points, isPlaced);
    const selected = selection?.kind === "avoid" && selection.id === avoid.id;
    const rawHeight = avoid.heightM ?? 15;
    const height = isPlaced ? Math.max(1, rawHeight) : Math.max(0, rawHeight);
    const heightColor = zoneKindOf(avoid) === "inclusion" ? "--success" : "--destructive";
    const color = cssColor(heightColor, 0.9);
    let bottom: Cartesian3;
    let top: Cartesian3;
    if (isPlaced && avoid.placement?.resolved) {
      const axisBottomZ = placedAxisBottom(avoid, center, avoid.placement.resolved.topZ);
      bottom = cartesian(Cesium, origin, { ...center, z: axisBottomZ });
      top = cartesian(Cesium, origin, { ...center, z: avoid.placement.resolved.topZ });
    } else {
      const g = enuToLngLat(center.x, center.y, origin);
      const base = Math.max(0, avoid.baseAltM ?? 0);
      const visualTop = Math.max(height, 2);
      bottom = Cesium.Cartesian3.fromDegrees(g.lng, g.lat, renderedHeight({ ...center, z: base + 0.2 }));
      top = Cesium.Cartesian3.fromDegrees(
        g.lng,
        g.lat,
        renderedHeight({ ...center, z: base + Math.max(visualTop, 0.4) }),
      );
    }
    viewer.entities.add({
      id: `ms-avoid-z-${avoid.id}`,
      show: selected,
      polyline: { positions: [bottom, top], width: 2, material: color, arcType: Cesium.ArcType.NONE },
    });
    if (isPlaced && avoid.placement?.mode === "offset" && avoid.placement.resolved) {
      const base = cartesian(Cesium, origin, { ...center, z: avoid.placement.resolved.bottomZ });
      viewer.entities.add({
        id: `ms-avoid-base-${avoid.id}`,
        show: selected,
        position: base,
        point: {
          pixelSize: 15,
          color: cssColor(heightColor, 1),
          outlineColor: Cesium.Color.WHITE,
          outlineWidth: 2,
          eyeOffset: avoidHandleEyeOffset(Cesium),
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        } as unknown as import("cesium").PointGraphics.ConstructorOptions,
        label: {
          text: `Base ${distanceToDisplay(avoid.placement.resolved.bottomZ, preferences.unitSystem).toFixed(1)} ${distanceUnit(preferences.unitSystem)}`,
          font: "600 11px sans-serif",
          fillColor: Cesium.Color.WHITE,
          pixelOffset: new Cesium.Cartesian2(0, 18),
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
      });
    }
    viewer.entities.add({
      id: `ms-avoid-height-${avoid.id}`,
      show: selected,
      position: top,
      point: {
        pixelSize: 15,
        color: cssColor(heightColor, 1),
        outlineColor: Cesium.Color.WHITE,
        outlineWidth: 2,
        eyeOffset: avoidHandleEyeOffset(Cesium),
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
      } as unknown as import("cesium").PointGraphics.ConstructorOptions,
      label: {
        text: `${distanceToDisplay(height, preferences.unitSystem).toFixed(1)} ${distanceUnit(preferences.unitSystem)}`,
        font: "600 11px sans-serif",
        fillColor: Cesium.Color.WHITE,
        pixelOffset: new Cesium.Cartesian2(0, -20),
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
      },
    });
  }
}

export function adjustMeshFlatBaseForPreview(
  mesh: ExclusionSolidMesh,
  bottomZ: number,
  topZ: number,
): ExclusionSolidMesh {
  const half = mesh.vertices.length / 2;
  if (mesh.vertices.length < 6 || mesh.vertices.length % 2 !== 0) return mesh;
  return {
    frame: mesh.frame,
    indices: [...mesh.indices],
    vertices: mesh.vertices.map((vertex, index) => ({ ...vertex, z: index < half ? bottomZ : topZ })),
  };
}

export function adjustMeshFlatTopForPreview(
  mesh: ExclusionSolidMesh,
  fromTopZ: number,
  toTopZ: number,
): ExclusionSolidMesh {
  const vertices = mesh.vertices;
  const paired = vertices.length >= 6 && vertices.length % 2 === 0;
  const half = paired ? vertices.length / 2 : 0;
  const lows = paired ? vertices.slice(0, half) : [];
  const floorZ = paired ? Math.min(...lows.map((vertex) => vertex.z)) : Math.min(...vertices.map((vertex) => vertex.z));
  return {
    frame: mesh.frame,
    indices: [...mesh.indices],
    vertices: vertices.map((vertex, index) => {
      if (paired && index < half) return { ...vertex };
      const isTop = paired || Math.abs(vertex.z - fromTopZ) <= 1e-4 || vertex.z >= fromTopZ - 1e-4;
      if (!isTop) return { ...vertex };
      const low = paired ? lows[index - half] : undefined;
      return { ...vertex, z: Math.max((low?.z ?? floorZ) + 0.05, toTopZ) };
    }),
  };
}

export function previewPlacedAvoidHeight({
  viewer,
  Cesium,
  origin,
  avoid,
  heightM,
  color,
  outlineColor,
  unitSystem,
}: {
  viewer: Viewer;
  Cesium: CesiumNS;
  origin: GeoOrigin;
  avoid: AvoidZone;
  heightM: number;
  color: Color;
  outlineColor: Color;
  unitSystem: UnitSystem;
}) {
  const resolved = avoid.placement?.resolved;
  if (!resolved) return;
  const nextTop = resolved.topZ + heightM - (avoid.heightM ?? heightM);
  const mesh = adjustMeshFlatTopForPreview(resolved.mesh, resolved.topZ, nextTop);
  ensureExclusionVolumePrimitive({
    viewer,
    Cesium,
    role: "exclusion-volume-committed",
    surfaceId: avoid.id,
    mesh,
    origin,
    color: color.withAlpha(0.28),
    outlineColor: outlineColor.withAlpha(1),
    meshKey: `${resolved.key}|height-preview:${heightM}`,
    pickId: `ms-avoid-${avoid.id}`,
    allowPicking: true,
    omitVerticalEdges: avoid.shape === "cylinder",
  });
  const previewTopZ = Math.max(...mesh.vertices.slice(mesh.vertices.length / 2).map((vertex) => vertex.z));
  setPlacedHandle({ viewer, Cesium, origin, avoid, heightM, unitSystem, previewTopZ });
  viewer.scene.requestRender();
}

export function previewPlacedAvoidBase({
  viewer,
  Cesium,
  origin,
  avoid,
  bottomZ,
  color,
  outlineColor,
  unitSystem,
}: {
  viewer: Viewer;
  Cesium: CesiumNS;
  origin: GeoOrigin;
  avoid: AvoidZone;
  bottomZ: number;
  color: Color;
  outlineColor: Color;
  unitSystem: UnitSystem;
}) {
  const resolved = avoid.placement?.resolved;
  if (!resolved) return;
  const nextBottomZ = Math.min(resolved.topZ - 1, bottomZ);
  const nextHeightM = Math.max(1, resolved.topZ - nextBottomZ);
  const mesh = adjustMeshFlatBaseForPreview(resolved.mesh, nextBottomZ, resolved.topZ);
  ensureExclusionVolumePrimitive({
    viewer,
    Cesium,
    role: "exclusion-volume-committed",
    surfaceId: avoid.id,
    mesh,
    origin,
    color: color.withAlpha(0.28),
    outlineColor: outlineColor.withAlpha(1),
    meshKey: `${resolved.key}|base-preview:${nextBottomZ}`,
    pickId: `ms-avoid-${avoid.id}`,
    allowPicking: true,
    omitVerticalEdges: avoid.shape === "cylinder",
  });
  setPlacedHandle({
    viewer,
    Cesium,
    origin,
    avoid,
    heightM: nextHeightM,
    unitSystem,
    previewTopZ: resolved.topZ,
    previewBottomZ: nextBottomZ,
  });
  viewer.scene.requestRender();
}

export function restorePlacedAvoidHeight({
  viewer,
  Cesium,
  origin,
  avoid,
  unitSystem,
  color,
  outlineColor,
}: {
  viewer: Viewer;
  Cesium: CesiumNS;
  origin: GeoOrigin;
  avoid: AvoidZone;
  unitSystem: UnitSystem;
  color: Color;
  outlineColor: Color;
}) {
  const resolved = avoid.placement?.resolved;
  if (!resolved) return;
  ensureExclusionVolumePrimitive({
    viewer,
    Cesium,
    role: "exclusion-volume-committed",
    surfaceId: avoid.id,
    mesh: resolved.mesh,
    origin,
    color,
    outlineColor,
    meshKey: resolved.key,
    pickId: `ms-avoid-${avoid.id}`,
    allowPicking: true,
    omitVerticalEdges: avoid.shape === "cylinder",
  });
  setPlacedHandle({ viewer, Cesium, origin, avoid, heightM: avoid.heightM ?? 15, unitSystem });
  viewer.scene.requestRender();
}
