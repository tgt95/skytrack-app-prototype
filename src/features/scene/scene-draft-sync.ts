/* scene-draft-sync.ts — draft overlay synchroniser (T-217 / W04).
   Extracted from mission-scene.tsx: updates only draft-owned entities
   (`ms-draw-plane`, `ms-pending-*`) so ruler ticks and draft hovers never
   rebuild committed geometry. Entity identities stay stable; obsolete draft
   entities are removed after each sync. Viewer lifecycle stays with
   MissionScene.

   Inputs are fully explicit — no closure over component state. `origin` is
   the mission's ENU anchor (missionOrigin(missionSnap)); at effect time it is
   identical to the origin the inline body resolved through missionRef. */

import type { Viewer } from "cesium";
import {
  circleFootprint,
  generateAreaScan,
  generateAreaTraversal,
  isValidRing,
  missionOrigin,
  type AvoidZone,
  type MissionArea,
  type SceneTool,
  type StudioMission,
} from "@/domain/mission-model";
import {
  checkMarkerImage,
  enuToLngLat,
  minusMarkerImage,
  plusMarkerImage,
  safeColor,
  themeColor,
  type SceneToken,
} from "./mission-scene-helpers";
import { missionGroundElevation, missionRenderedHeight } from "./mission-ground-elevation";
import { resolveDroneCameraProfile } from "@/shared/drone-camera";
import { clearZoneContactSurfaces } from "./zone-contact-surface";
import { beginDraftEntitySync, finishDraftEntitySync, syncDraftEntity } from "./scene-draft-entities";
import { clearDraftGroundCache } from "./scene-draft-ground-sampling";
import { areaDraftPreview } from "./scene-draft-area-preview";
import { clearDraftFloorCache, syncDraftFloor } from "./scene-draft-floor";
import {
  renderDraftExclusionVolume,
  resolveDraftMarkerPosition,
  type ExclusionDraftPreview,
} from "./exclusion-volume-mesh";
import { renderDraftZoneSurface } from "./zone-surface-render";
import { surfaceEnuToCartesian } from "./exclusion-volume-mesh";

type CesiumNS = typeof import("cesium");

const lastPendingPointCount = new WeakMap<Viewer, number>();

export function clearDraftOverlayCache(viewer: Viewer): void {
  clearDraftGroundCache(viewer);
  clearDraftFloorCache(viewer);
  lastPendingPointCount.delete(viewer);
}

export function syncDraftOverlay(
  viewer: Viewer,
  Cesium: CesiumNS,
  missionSnap: StudioMission,
  draftPoints: { x: number; y: number; z?: number }[],
  draftTool: SceneTool,
  shape: "polygon" | "cylinder",
  cursor: { x: number; y: number } | null,
  closeAtStart: boolean,
  areaSettings: Pick<MissionArea, "lineSpacingM" | "orientationDeg" | "paddingM">,
  avoidSettings: Pick<AvoidZone, "type" | "heightM" | "clearanceM">,
  rulerAlt: number,
  showPlane: boolean,
  worldModelActive = false,
  worldModelSurfaceKey = "",
  exclusionDraftPreview: ExclusionDraftPreview | null = null,
  floorPreview: { points: { x: number; y: number }[]; altitudeM: number } | null = null,
  worldBoundsXY?: { minX: number; minY: number; maxX: number; maxY: number } | null,
) {
  let hasPendingContactSurface = false;
  const origin = missionOrigin(missionSnap);
  const renderedHeight = (point: { x: number; y: number; z: number }) =>
    missionRenderedHeight(viewer, Cesium, missionSnap, origin, point);
  const surfaceEnuActive =
    worldModelActive ||
    (missionSnap.worldType === "2D" &&
      (draftTool === "avoid" || draftTool === "inclusion") &&
      draftPoints.some((point) => typeof point.z === "number" && Number.isFinite(point.z)));
  const cssColor = (varName: SceneToken, alpha: number): import("cesium").Color =>
    safeColor(Cesium, themeColor(varName), varName, alpha);
  const entitySync = beginDraftEntitySync();
  const prevCount = lastPendingPointCount.get(viewer);
  const preserveInsertHover = prevCount === draftPoints.length;
  lastPendingPointCount.set(viewer, draftPoints.length);
  if (draftPoints.length === 0) clearDraftGroundCache(viewer);
  if (showPlane) {
    syncDraftFloor({
      viewer,
      Cesium,
      mission: missionSnap,
      cursor,
      floorPoints: floorPreview?.points ?? draftPoints,
      rulerAlt: floorPreview?.altitudeM ?? rulerAlt,
      origin,
      renderedHeight,
      color: cssColor,
      worldBoundsXY,
      entitySync,
      sync: (entity) => syncDraftEntity(entitySync, viewer, Cesium, entity),
    });
  }
  if (draftTool === "avoid" && draftPoints.length === 0 && exclusionDraftPreview) {
    renderDraftExclusionVolume(
      viewer,
      Cesium,
      origin,
      exclusionDraftPreview,
      worldModelSurfaceKey,
      cssColor("--destructive", 0.18),
      cssColor("--destructive", 1),
      shape,
    );
  }
  if (draftPoints.length > 0) {
    const defaultDraftAlt =
      draftTool === "route" ? Math.max(rulerAlt, missionSnap.takeoffAltM, 0.5) : Math.max(rulerAlt, 0.2);
    // The transparent drawing plane can depth-occlude preview strokes when
    // they share its height. Lift only temporary Area/Avoid outlines; saved
    // geometry and waypoint elevations keep their authored altitude.
    const draftOutlineAlt = draftTool === "route" ? defaultDraftAlt : defaultDraftAlt + 1;
    const zoneColor: SceneToken =
      draftTool === "inclusion"
        ? "--success"
        : draftTool === "noLanding"
          ? "--warning"
          : draftTool === "avoid"
            ? "--destructive"
            : "--primary";
    const zoneCss = safeColor(Cesium, themeColor(zoneColor), zoneColor, 1).toCssColorString();
    draftPoints.forEach((p, index) => {
      syncDraftEntity(entitySync, viewer, Cesium, {
        id: `ms-pending-${index}`,
        position: resolveDraftMarkerPosition(
          Cesium,
          origin,
          p,
          draftTool,
          defaultDraftAlt,
          surfaceEnuActive,
          renderedHeight,
        ),
        point:
          draftTool !== "route" && shape === "polygon" && closeAtStart && index === 0
            ? undefined
            : {
                pixelSize: 9,
                color: Cesium.Color.WHITE,
                outlineColor: cssColor(zoneColor, 1),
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
      });
    });
    if (
      draftPoints.length >= 1 &&
      !(draftTool !== "route" && shape === "polygon" && closeAtStart && draftPoints.length === 1)
    ) {
      const latestPoint = draftPoints[draftPoints.length - 1];
      const prevRemove = viewer.entities.getById("ms-pending-remove");
      if (latestPoint) {
        syncDraftEntity(entitySync, viewer, Cesium, {
          id: "ms-pending-remove",
          show: prevRemove ? Boolean(prevRemove.show) : false,
          position: resolveDraftMarkerPosition(
            Cesium,
            origin,
            latestPoint,
            draftTool,
            defaultDraftAlt,
            surfaceEnuActive,
            renderedHeight,
          ),
          billboard: {
            image: minusMarkerImage(zoneCss),
            width: 22,
            height: 22,
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
          },
        });
      }
    }
    if (draftPoints.length >= 2) {
      const draftPositions = draftPoints.map((point) =>
        resolveDraftMarkerPosition(Cesium, origin, point, draftTool, defaultDraftAlt, surfaceEnuActive, renderedHeight),
      );
      syncDraftEntity(entitySync, viewer, Cesium, {
        id: "ms-pending-line",
        polyline: {
          positions: draftPositions,
          width: 2,
          material: cssColor(zoneColor, 0.85),
          depthFailMaterial: new Cesium.PolylineDashMaterialProperty({ color: cssColor(zoneColor, 0.85) }),
          arcType: Cesium.ArcType.NONE,
        },
      });
      if (draftTool === "route" || shape === "polygon") {
        for (let j = 1; j < draftPoints.length; j += 1) {
          const a = draftPoints[j - 1];
          const b = draftPoints[j];
          if (!a || !b) continue;
          const aZ = typeof a.z === "number" ? a.z : defaultDraftAlt;
          const bZ = typeof b.z === "number" ? b.z : defaultDraftAlt;
          const mid = {
            x: (a.x + b.x) / 2,
            y: (a.y + b.y) / 2,
            z: (aZ + bZ) / 2,
          };
          const prevInsert = preserveInsertHover ? viewer.entities.getById(`ms-pending-insert-${j}`) : undefined;
          syncDraftEntity(entitySync, viewer, Cesium, {
            id: `ms-pending-insert-${j}`,
            show: prevInsert ? Boolean(prevInsert.show) : false,
            position: resolveDraftMarkerPosition(
              Cesium,
              origin,
              mid,
              draftTool,
              defaultDraftAlt,
              surfaceEnuActive,
              renderedHeight,
            ),
            billboard: {
              image: plusMarkerImage(zoneCss),
              width: 24,
              height: 24,
              disableDepthTestDistance: Number.POSITIVE_INFINITY,
            },
          });
        }
      }
    }

    const checkCss = safeColor(Cesium, themeColor(zoneColor), zoneColor, 1).toCssColorString();
    const firstDraftPoint = draftPoints[0];
    const checkPoint =
      closeAtStart && shape === "polygon"
        ? (firstDraftPoint ?? null)
        : shape === "cylinder" &&
            draftPoints.length === 1 &&
            firstDraftPoint &&
            cursor &&
            Math.hypot(cursor.x - firstDraftPoint.x, cursor.y - firstDraftPoint.y) >= 0.5
          ? cursor
          : null;
    if (checkPoint) {
      syncDraftEntity(entitySync, viewer, Cesium, {
        id: "ms-pending-check",
        position: resolveDraftMarkerPosition(
          Cesium,
          origin,
          checkPoint,
          draftTool,
          defaultDraftAlt,
          surfaceEnuActive,
          renderedHeight,
        ),
        billboard: {
          image: checkMarkerImage(checkCss),
          width: 28,
          height: 28,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
      });
    }

    if (draftTool === "area" && shape === "polygon") {
      const preview = areaDraftPreview(draftPoints, cursor, closeAtStart);
      if (preview) {
        const edgeEntity = (
          id: string,
          from: { x: number; y: number; z?: number },
          to: { x: number; y: number; z?: number },
        ) => {
          syncDraftEntity(entitySync, viewer, Cesium, {
            id,
            polyline: {
              positions: [from, to].map((point) =>
                resolveDraftMarkerPosition(
                  Cesium,
                  origin,
                  point,
                  draftTool,
                  defaultDraftAlt,
                  surfaceEnuActive,
                  renderedHeight,
                ),
              ),
              width: 2,
              material: cssColor("--primary", 0.95),
              depthFailMaterial: new Cesium.PolylineDashMaterialProperty({ color: cssColor("--primary", 0.95) }),
              arcType: Cesium.ArcType.NONE,
            },
          });
        };
        edgeEntity("ms-pending-preview-edge", preview.edge.from, preview.edge.to);
        if (preview.closingEdge) {
          edgeEntity("ms-pending-area-preview-close", preview.closingEdge.from, preview.closingEdge.to);
        }
        if (preview.candidateRing) {
          syncDraftEntity(entitySync, viewer, Cesium, {
            id: "ms-pending-area-candidate-fill",
            polygon: {
              hierarchy: Cesium.Cartesian3.fromDegreesArrayHeights(
                preview.candidateRing.flatMap((point) => {
                  const geo = enuToLngLat(point.x, point.y, origin);
                  const altitude = (typeof point.z === "number" ? point.z : draftOutlineAlt) + 0.15;
                  return [geo.lng, geo.lat, renderedHeight({ ...point, z: altitude })];
                }),
              ),
              perPositionHeight: true,
              material: cssColor("--primary", 0.12),
              outline: false,
            },
          });
        }
      }
    } else if (shape === "polygon" && draftPoints.length >= 3 && cursor) {
      const last = draftPoints[draftPoints.length - 1];
      if (last) {
        syncDraftEntity(entitySync, viewer, Cesium, {
          id: "ms-pending-preview-edge",
          polyline: {
            positions: [last, cursor].map((point) =>
              resolveDraftMarkerPosition(
                Cesium,
                origin,
                point,
                draftTool,
                defaultDraftAlt,
                surfaceEnuActive,
                renderedHeight,
              ),
            ),
            width: 2,
            material: cssColor("--primary", 0.95),
            depthFailMaterial: new Cesium.PolylineDashMaterialProperty({ color: cssColor("--primary", 0.95) }),
            arcType: Cesium.ArcType.NONE,
          },
        });
      }
    } else if (shape === "cylinder" && draftPoints.length === 1 && cursor) {
      const center = draftPoints[0];
      if (center) {
        const radius = Math.hypot(cursor.x - center.x, cursor.y - center.y);
        if (radius >= 0.5) {
          const ring = circleFootprint(center, radius);
          const flat = ring.flatMap((p) => {
            const g = enuToLngLat(p.x, p.y, origin);
            return [g.lng, g.lat, renderedHeight({ ...p, z: draftOutlineAlt })];
          });
          const first = ring[0];
          if (first) {
            const fg = enuToLngLat(first.x, first.y, origin);
            flat.push(fg.lng, fg.lat, renderedHeight({ ...first, z: draftOutlineAlt }));
            const centerPoint = draftPoints[0];
            const cylinderRing =
              surfaceEnuActive && centerPoint && typeof centerPoint.z === "number" && Number.isFinite(centerPoint.z)
                ? ring.map((point) => surfaceEnuToCartesian(Cesium, origin, { ...point, z: centerPoint.z! + 0.04 }))
                : null;
            if (cylinderRing?.[0]) cylinderRing.push(cylinderRing[0]);
            syncDraftEntity(entitySync, viewer, Cesium, {
              id: "ms-pending-circle-preview",
              polyline: {
                positions: cylinderRing ?? Cesium.Cartesian3.fromDegreesArrayHeights(flat),
                width: 2,
                material: cssColor("--primary", 0.95),
                depthFailMaterial: new Cesium.PolylineDashMaterialProperty({ color: cssColor("--primary", 0.95) }),
                arcType: Cesium.ArcType.NONE,
              },
            });
          }
        }
      }
    }

    let ring: { x: number; y: number }[] = [];
    if (
      (draftTool === "area" || draftTool === "avoid" || draftTool === "inclusion" || draftTool === "noLanding") &&
      shape === "polygon" &&
      draftPoints.length >= 3 &&
      isValidRing(draftPoints)
    ) {
      ring = draftPoints.map(({ x, y }) => ({ x, y }));
    } else if (
      (draftTool === "area" || draftTool === "avoid" || draftTool === "inclusion") &&
      shape === "cylinder" &&
      draftPoints.length === 1 &&
      cursor
    ) {
      const center = draftPoints[0];
      if (center) {
        const radius = Math.hypot(cursor.x - center.x, cursor.y - center.y);
        if (radius >= 0.5) ring = circleFootprint(center, radius);
      }
    }
    if (ring.length >= 3) {
      hasPendingContactSurface = renderDraftZoneSurface({
        viewer,
        Cesium,
        mission: missionSnap,
        origin,
        ring,
        draftPoints,
        draftTool,
        shape,
        avoidSettings,
        worldModelActive,
        worldModelSurfaceKey,
        surfaceEnuActive,
        renderedHeight,
        cssColor,
        sync: (entity) => syncDraftEntity(entitySync, viewer, Cesium, entity),
      });
      if (draftTool === "area") {
        const previewArea = { points: ring, ...areaSettings };
        const lanes = generateAreaScan(
          previewArea,
          resolveDroneCameraProfile(missionSnap.droneId, missionSnap.vehicle),
        );
        const traversal = generateAreaTraversal(previewArea, lanes);
        if (traversal.length >= 2) {
          const areaGround = Math.max(
            0,
            ...[...ring, ...traversal].map((point) =>
              missionGroundElevation(viewer, Cesium, missionSnap, origin, point),
            ),
          );
          const flat = traversal.flatMap((point) => {
            const g = enuToLngLat(point.x, point.y, origin);
            return [g.lng, g.lat, areaGround + draftOutlineAlt + 0.1];
          });
          syncDraftEntity(entitySync, viewer, Cesium, {
            id: "ms-pending-area-traversal",
            polyline: {
              positions: Cesium.Cartesian3.fromDegreesArrayHeights(flat),
              width: 2,
              material: cssColor("--primary", 0.8),
              depthFailMaterial: new Cesium.PolylineDashMaterialProperty({ color: cssColor("--primary", 0.8) }),
              arcType: Cesium.ArcType.NONE,
            },
          });
        }
      }
    }
  }
  finishDraftEntitySync(entitySync, viewer);
  if (!hasPendingContactSurface) clearZoneContactSurfaces(viewer, "zone-contact-draft");
}
