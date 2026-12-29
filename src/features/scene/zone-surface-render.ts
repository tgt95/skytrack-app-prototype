import type { Color, Viewer } from "cesium";
import type { AvoidZone, GeoOrigin, SceneTool, StudioMission } from "@/domain/mission-model";
import { enuToLngLat, type SceneToken } from "./mission-scene-helpers";
import { missionRenderedHeight } from "./mission-ground-elevation";
import { sampleDraftGroundHeights } from "./scene-draft-ground-sampling";
import { buildDrapedZoneWall, buildZoneRingPositions } from "./zone-contact-surface";
import { surfaceEnuToCartesian } from "./exclusion-volume-mesh";
import { syncDraftEntity } from "./scene-draft-entities";
type CesiumNS = typeof import("cesium");
type Point = { x: number; y: number };
type RenderDraftZoneOptions = {
  viewer: Viewer;
  Cesium: CesiumNS;
  mission: StudioMission;
  origin: GeoOrigin;
  ring: Point[];
  draftPoints: (Point & { z?: number })[];
  draftTool: SceneTool;
  shape: "polygon" | "cylinder";
  avoidSettings: Pick<AvoidZone, "heightM">;
  worldModelActive: boolean;
  surfaceEnuActive?: boolean;
  worldModelSurfaceKey: string;
  renderedHeight: (point: Point & { z: number }) => number;
  cssColor: (token: SceneToken, alpha: number) => Color;
  sync: (entity: Parameters<typeof syncDraftEntity>[3]) => void;
};
export function buildNoLandingCartesians(
  Cesium: CesiumNS,
  origin: GeoOrigin,
  points: readonly (Point & { z?: number })[],
  fallbackHeight: (point: Point & { z?: number }) => number,
  worldModelActive: boolean,
) {
  return points.map((point) => {
    if (worldModelActive && typeof point.z === "number" && Number.isFinite(point.z)) {
      return surfaceEnuToCartesian(Cesium, origin, { x: point.x, y: point.y, z: point.z + 0.04 });
    }
    const geo = enuToLngLat(point.x, point.y, origin);
    return Cesium.Cartesian3.fromDegrees(geo.lng, geo.lat, fallbackHeight(point) + 0.04);
  });
}
function subdivideRing(ring: readonly Point[]) {
  return ring.flatMap((point, index) => {
    const next = ring[(index + 1) % ring.length];
    if (!next) return [];
    const steps = Math.max(1, Math.min(24, Math.ceil(Math.hypot(next.x - point.x, next.y - point.y) / 3)));
    return Array.from({ length: steps }, (_, step) => {
      const t = step / steps;
      return { x: point.x + (next.x - point.x) * t, y: point.y + (next.y - point.y) * t };
    });
  });
}
export function renderDraftZoneSurface(options: RenderDraftZoneOptions): boolean {
  const {
    viewer,
    Cesium,
    mission,
    origin,
    ring,
    draftPoints,
    draftTool,
    shape,
    avoidSettings,
    worldModelActive,
    surfaceEnuActive = worldModelActive,
    worldModelSurfaceKey,
    renderedHeight,
    cssColor,
    sync,
  } = options;
  if (worldModelActive && draftTool === "avoid" && shape === "polygon") return false;
  const noLanding = draftTool === "noLanding";
  const noLandingCorners = noLanding
    ? buildNoLandingCartesians(
        Cesium,
        origin,
        draftPoints,
        (point) => renderedHeight({ ...point, z: point.z ?? 0 }),
        worldModelActive,
      )
    : [];
  const useSampledRing = draftTool === "area" && shape !== "cylinder" && ring.length > 0;
  const activeRing = useSampledRing && worldModelActive ? subdivideRing(ring) : ring;
  const draftVolume = draftTool === "avoid" || draftTool === "inclusion";
  const pickedPolygonDraft =
    shape === "polygon" &&
    surfaceEnuActive &&
    draftPoints.length === ring.length &&
    draftPoints.every((point) => typeof point.z === "number" && Number.isFinite(point.z));
  const surfaceCylinderDraft =
    shape === "cylinder" &&
    surfaceEnuActive &&
    draftVolume &&
    typeof draftPoints[0]?.z === "number" &&
    Number.isFinite(draftPoints[0].z);
  const center = ring.reduce((sum, point) => ({ x: sum.x + point.x / ring.length, y: sum.y + point.y / ring.length }), {
    x: 0,
    y: 0,
  });
  const samples = useSampledRing
    ? sampleDraftGroundHeights(viewer, Cesium, [center, ...activeRing], origin, worldModelActive, worldModelSurfaceKey)
    : [];
  const pickedGroundHeights = pickedPolygonDraft ? draftPoints.map((point) => point.z!) : [];
  const maxGround = pickedGroundHeights.length ? Math.max(...pickedGroundHeights) : null;
  const centerGround =
    (useSampledRing
      ? (samples[0] ?? missionRenderedHeight(viewer, Cesium, mission, origin, { ...center, z: 0 }))
      : pickedPolygonDraft
        ? pickedGroundHeights.reduce((sum, value) => sum + value / pickedGroundHeights.length, 0)
        : surfaceCylinderDraft
          ? draftPoints[0]?.z
          : renderedHeight({ ...center, z: 0 })) ?? 0;
  const groundHeights = pickedPolygonDraft
    ? pickedGroundHeights
    : activeRing.map((point, index) =>
        useSampledRing
          ? (samples[index + 1] ??
            missionRenderedHeight(viewer, Cesium, mission, origin, { ...point, z: 0 }) ??
            centerGround)
          : centerGround,
      );
  const surfaceOffset = surfaceEnuActive ? 0.04 : 0.15;
  const height = Math.max(1, avoidSettings.heightM ?? 15);
  const cylinderBaseHeight = surfaceCylinderDraft ? (draftPoints[0]?.z ?? 0) + surfaceOffset : null;
  const topHeight =
    maxGround !== null
      ? maxGround + surfaceOffset + height
      : (cylinderBaseHeight ?? centerGround + surfaceOffset) + height;
  const wall =
    surfaceEnuActive && draftVolume
      ? buildDrapedZoneWall(Cesium, origin, activeRing, groundHeights, centerGround, surfaceOffset, topHeight)
      : null;
  const alpha = wall ? 0.18 : 0.1;
  sync({
    id: "ms-pending-zone-fill",
    polygon: {
      hierarchy: noLanding
        ? new Cesium.PolygonHierarchy(noLandingCorners)
        : pickedPolygonDraft
          ? draftPoints.map((point) =>
              surfaceEnuToCartesian(Cesium, origin, { x: point.x, y: point.y, z: point.z! + surfaceOffset }),
            )
          : surfaceCylinderDraft
            ? activeRing.map((point) => surfaceEnuToCartesian(Cesium, origin, { ...point, z: cylinderBaseHeight! }))
            : buildZoneRingPositions(
                Cesium,
                origin,
                activeRing,
                activeRing.map(
                  (point, index) => (groundHeights[index] ?? renderedHeight({ ...point, z: 0 })) + surfaceOffset,
                ),
              ),
      perPositionHeight: true,
      extrudedHeight: draftVolume && !wall ? topHeight : undefined,
      material: cssColor(
        draftTool === "inclusion"
          ? "--success"
          : draftTool === "noLanding"
            ? "--warning"
            : draftTool === "avoid"
              ? "--destructive"
              : "--primary",
        alpha,
      ),
      outline: false,
    },
    ...(wall
      ? {
          wall: {
            ...wall,
            material: cssColor(draftTool === "inclusion" ? "--success" : "--destructive", alpha),
            outline: false,
          },
        }
      : {}),
  });
  if (noLanding) {
    const first = noLandingCorners[0];
    if (first)
      sync({
        id: "ms-pending-no-landing-outline",
        polyline: {
          positions: [...noLandingCorners, first],
          width: 2,
          material: cssColor("--warning", 1),
          arcType: Cesium.ArcType.NONE,
        },
      });
  }
  if (wall) {
    sync({
      id: "ms-pending-zone-cap",
      polygon: {
        hierarchy: pickedPolygonDraft
          ? draftPoints.map((point) => surfaceEnuToCartesian(Cesium, origin, { x: point.x, y: point.y, z: topHeight }))
          : Cesium.Cartesian3.fromDegreesArray(
              ring.flatMap((point) => {
                const geo = enuToLngLat(point.x, point.y, origin);
                return [geo.lng, geo.lat];
              }),
            ),
        ...(pickedPolygonDraft ? { perPositionHeight: true } : { height: topHeight }),
        material: cssColor(draftTool === "inclusion" ? "--success" : "--destructive", alpha),
        outline: false,
      },
    });
  }
  return false;
}
