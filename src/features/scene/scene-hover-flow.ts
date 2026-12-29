/* scene-hover-flow.ts — the MOUSE_MOVE body of the edit gestures
   (T-224 / W13a): draft hover, avoid/Z drag previews, avoid-handle affordance,
   capture-frustum emphasis, segment insert affordances, ground guide and
   pointer cursor.

   Owns no listeners. Reads current tool/mission/selection state through the
   ref objects passed by the coordinator and preserves the original branch
   order, drill depth and hover thresholds. */

import type { Cartesian2, Cartesian3, Viewer } from "cesium";
import {
  isZoneTool,
  missionOrigin,
  type SceneSelection,
  type SceneTool,
  type StudioMission,
} from "@/domain/mission-model";
import {
  avoidHandleId,
  avoidBaseHandleId,
  enuToLngLat,
  isWaypointGroundGuideEntity,
  lngLatToEnu,
  pendingInsertIndex,
  pendingPointIndex,
  photoWaypointId,
  routeInsertIndex,
  waypointId,
  zoneId,
} from "./mission-scene-helpers";
import type { ScenePickCallbacks } from "./scene-edit-gestures";
import type { AvoidHeightDrag } from "./scene-avoid-height-drag";
import type { HoverGuide, SceneFrustumGeometry } from "./scene-hover-guide";
import type { PointDrag } from "./scene-point-drag";
import { closestSegmentToRay, type SurfacePick } from "./scene-surface-pick";
import { missionRenderedHeight } from "./mission-ground-elevation";
import { surfaceEnuToCartesian } from "./exclusion-volume-mesh";

type CesiumNS = typeof import("cesium");
type MutableRef<T> = { current: T };

export interface HoverFlowDeps {
  viewer: Viewer;
  Cesium: CesiumNS;
  state: {
    missionRef: MutableRef<StudioMission>;
    selectionRef: MutableRef<SceneSelection | null>;
    toolRef: MutableRef<SceneTool>;
    simActiveRef: MutableRef<boolean>;
    pickRef: MutableRef<ScenePickCallbacks>;
    drawAltRef: MutableRef<number>;
    pendingPointsRef: MutableRef<{ x: number; y: number; z?: number }[]>;
    pendingShapeRef: MutableRef<"polygon" | "cylinder">;
    hoverRef: MutableRef<{ insert: number | null; pendingInsert: number | null }>;
    hoveredWaypointRef: MutableRef<string | null>;
    hoveredPhotoRef: MutableRef<string | null>;
    showPhotoMarkersRef: MutableRef<boolean>;
    frustumGeomRef: MutableRef<Map<string, SceneFrustumGeometry>>;
  };
  canvasPosition: (position: Cartesian2) => Cartesian2;
  surface: Pick<SurfacePick, "pickAtDrawingAltitude">;
  hoverGuide: Pick<HoverGuide, "setPhotoEmphasis" | "updateWaypointGroundGuide"> &
    Partial<Pick<HoverGuide, "updatePositionGroundGuide">>;
  pointDrag: Pick<PointDrag, "isZdragActive" | "isPointDragActive" | "previewZdrag">;
  avoidHeightDrag: Pick<AvoidHeightDrag, "isActive" | "preview">;
}

export interface HoverFlow {
  (movement: { endPosition: Cartesian2 }): void;
  cancel(): void;
}

export function createHoverFlow(deps: HoverFlowDeps): HoverFlow {
  const { viewer, Cesium, state, canvasPosition, surface, hoverGuide, pointDrag, avoidHeightDrag } = deps;
  const {
    missionRef,
    selectionRef,
    toolRef,
    simActiveRef,
    pickRef,
    drawAltRef,
    pendingPointsRef,
    pendingShapeRef,
    hoverRef,
    hoveredWaypointRef,
    hoveredPhotoRef,
    showPhotoMarkersRef,
    frustumGeomRef,
  } = state;

  let frame: number | null = null;
  let latestMovement: { endPosition: Cartesian2 } | null = null;
  const runHover = (movement: { endPosition: Cartesian2 }) => {
    if (viewer.isDestroyed()) return;
    if (viewer.canvas?.dataset?.msTargetMove === "1") return;
    const endPosition = canvasPosition(movement.endPosition);
    const drawTool = toolRef.current;
    let nearStart = false;
    if ((drawTool === "area" || isZoneTool(drawTool)) && !simActiveRef.current) {
      const cartesian = surface.pickAtDrawingAltitude(endPosition, drawTool);
      if (cartesian) {
        const carto = Cesium.Cartographic.fromCartesian(cartesian);
        const point = lngLatToEnu(
          (carto.longitude * 180) / Math.PI,
          (carto.latitude * 180) / Math.PI,
          missionOrigin(missionRef.current),
        );
        const points = pendingPointsRef.current;
        if (pendingShapeRef.current === "polygon" && points.length >= 3) {
          const first = points[0];
          if (first) {
            nearStart = Math.hypot(point.x - first.x, point.y - first.y) <= 2;
            if (!nearStart && typeof Cesium.SceneTransforms?.worldToWindowCoordinates === "function") {
              const firstPos = viewer.entities.getById("ms-pending-0")?.position?.getValue(viewer.clock?.currentTime);
              const firstWin = firstPos
                ? Cesium.SceneTransforms.worldToWindowCoordinates(viewer.scene, firstPos)
                : undefined;
              if (firstWin && Math.hypot(endPosition.x - firstWin.x, endPosition.y - firstWin.y) <= 14) {
                nearStart = true;
              }
            }
          }
        }
        pickRef.current.onDraftHover(point, nearStart);
      } else {
        pickRef.current.onDraftHover(null, false);
      }
    }
    if (avoidHeightDrag.isActive()) {
      avoidHeightDrag.preview(movement.endPosition);
      return;
    }
    /* Z altitude-drag: vertical pointer motion maps to waypoint z only,
       live-clamped at ground. The commit happens on LEFT_UP. */
    if (pointDrag.isZdragActive()) {
      pointDrag.previewZdrag(endPosition);
      return;
    }
    if (pointDrag.isPointDragActive?.()) return;
    const picked = viewer.scene.drillPick(endPosition, 16) ?? [];
    const isSelectTool = drawTool === "select" || drawTool === undefined;
    let hoveredId: string | null = null;
    if (isSelectTool) {
      for (const candidate of picked) {
        const raw = candidate?.id?.id;
        const handle = avoidHandleId(raw);
        const baseHandle = avoidBaseHandleId(raw);
        const zone = zoneId(raw);
        if (handle || baseHandle) {
          hoveredId = handle ?? baseHandle;
          break;
        }
        if (zone?.kind === "avoid") {
          hoveredId = zone.id;
          break;
        }
      }
    }
    const selection = selectionRef.current;
    const avoidVisibilityKey = `${hoveredId ?? ""}:${selection?.kind === "avoid" ? selection.id : ""}`;
    if (avoidVisibilityKey !== visibleAvoidKey) {
      visibleAvoidKey = avoidVisibilityKey;
      for (const zone of missionRef.current.avoids) {
        const visible = zone.id === hoveredId || (selection?.kind === "avoid" && selection.id === zone.id);
        for (const suffix of ["height", "base", "z"]) {
          const entity = viewer.entities.getById(`ms-avoid-${suffix}-${zone.id}`);
          if (entity && entity.show !== visible) entity.show = visible;
        }
      }
    }
    /* Capture-frustum hover emphasis (Planner setCaptureFrustumEmphasis
       pattern): the hovered frustum expands along its camera FOV and
       tints selected red. Picking priority and click flows are untouched. */
    let hoveredPhoto: string | null = null;
    if (showPhotoMarkersRef.current && isSelectTool) {
      for (const candidate of picked) {
        const raw = (candidate as { id?: { id?: unknown } })?.id?.id;
        if (typeof raw !== "string") continue;
        const pickedWaypointId = waypointId(raw) ?? photoWaypointId(raw);
        if (pickedWaypointId && frustumGeomRef.current.has(pickedWaypointId)) hoveredPhoto = pickedWaypointId;
        if (hoveredPhoto) break;
      }
    }
    if (hoveredPhoto !== hoveredPhotoRef.current) {
      hoverGuide.setPhotoEmphasis(hoveredPhotoRef.current, false);
      hoverGuide.setPhotoEmphasis(hoveredPhoto, true);
      hoveredPhotoRef.current = hoveredPhoto;
    }
    /* Hover-gated segment insert (Design only, authored points only).
       Entity hover wins; otherwise the pick ray is matched in 3D
       against authored segments (ground-plane matching fails for
       elevated segments: the screen-midpoint ray meets the ground
       metres away from the segment at typical pitches). (T-016: no
       remove badge; waypoint hover only drives the pointer cursor.) */
    let hoverInsert: number | null = null;
    let hoverPendingInsert: number | null = null;
    let hoveredAuthoredWp = false;
    let hoveredWaypointId: string | null = null;
    let hoveredPendingPoint = false;
    let hoveredLatestPending = false;
    if (!simActiveRef.current) {
      for (const candidate of picked) {
        const raw = candidate?.id?.id;
        const pendingInsertIdx = pendingInsertIndex(raw);
        if (pendingInsertIdx !== null) {
          hoverPendingInsert = pendingInsertIdx;
          break;
        }
        if (raw === "ms-pending-remove" && pendingPointsRef.current.length > 0) {
          hoveredLatestPending = true;
          hoveredPendingPoint = true;
          break;
        }
        const pendingPtIdx = pendingPointIndex(raw);
        if (pendingPtIdx !== null) {
          hoveredPendingPoint = true;
          hoveredLatestPending =
            pendingPtIdx === pendingPointsRef.current.length - 1 &&
            !(
              drawTool !== "route" &&
              pendingShapeRef.current === "polygon" &&
              pendingPointsRef.current.length >= 3 &&
              pendingPtIdx === 0
            );
          break;
        }
        if (isSelectTool) {
          const insertIdx = routeInsertIndex(raw);
          if (insertIdx !== null) {
            hoverInsert = insertIdx;
            break;
          }
          const wpId =
            waypointId(raw) ??
            (isWaypointGroundGuideEntity(raw) ? hoveredWaypointRef.current : null) ??
            photoWaypointId(raw);
          if (wpId) {
            hoveredWaypointId = wpId;
            const wp = missionRef.current.waypoints.find((w) => w.id === wpId);
            if (wp) hoveredAuthoredWp = true;
            break;
          }
        }
      }
      const pendingTool = toolRef.current;
      const supportsPendingInsert =
        pendingTool === "route" ||
        ((pendingTool === "area" || isZoneTool(pendingTool)) && pendingShapeRef.current === "polygon");
      if (
        supportsPendingInsert &&
        pendingPointsRef.current.length >= 2 &&
        hoverPendingInsert === null &&
        !hoveredPendingPoint &&
        !nearStart
      ) {
        const ray = viewer.camera.getPickRay(endPosition);
        if (ray) {
          const pts = pendingPointsRef.current;
          const mission = missionRef.current;
          const origin = missionOrigin(mission);
          const defAlt =
            pendingTool === "route"
              ? Math.max(drawAltRef.current, missionRef.current.takeoffAltM, 0.5)
              : Math.max(drawAltRef.current, 0.2);
          const segPoint = (p: { x: number; y: number; z?: number }): Cartesian3 => {
            if (
              (pendingTool === "avoid" || pendingTool === "inclusion" || pendingTool === "noLanding") &&
              ((mission.worldType === "2D" && (pendingTool === "avoid" || pendingTool === "inclusion")) ||
                (mission.worldType === "3D" && mission.world !== "Blank space")) &&
              typeof p.z === "number" &&
              Number.isFinite(p.z)
            ) {
              return surfaceEnuToCartesian(Cesium, origin, { x: p.x, y: p.y, z: p.z + 0.04 });
            }
            const g = enuToLngLat(p.x, p.y, origin);
            return Cesium.Cartesian3.fromDegrees(
              g.lng,
              g.lat,
              missionRenderedHeight(viewer, Cesium, mission, origin, {
                x: p.x,
                y: p.y,
                z: typeof p.z === "number" ? p.z : defAlt,
              }),
            );
          };
          // Hover threshold is 3 m, strict closest-approach comparison.
          hoverPendingInsert = closestSegmentToRay(
            Cesium,
            ray,
            pts.length,
            (index) => {
              const point = pts[index];
              return point ? segPoint(point) : null;
            },
            3,
            { scene: viewer.scene, cursor: endPosition },
          );
        }
      }
      if (isSelectTool && hoverInsert === null && !hoveredAuthoredWp && hoveredPhoto === null) {
        const ray = viewer.camera.getPickRay(endPosition);
        if (ray) {
          const wps = missionRef.current.waypoints;
          const mission = missionRef.current;
          const origin = missionOrigin(mission);
          // Closest approach between pick ray and each authored 3D
          // segment (Ericson 5.1.9, clamped to the segment).
          const segPoint = (w: { x: number; y: number; z: number }): Cartesian3 => {
            const g = enuToLngLat(w.x, w.y, origin);
            return Cesium.Cartesian3.fromDegrees(
              g.lng,
              g.lat,
              missionRenderedHeight(viewer, Cesium, mission, origin, w),
            );
          };
          hoverInsert = closestSegmentToRay(
            Cesium,
            ray,
            wps.length,
            (index) => {
              const w = wps[index];
              if (!w || w.generatedByArea || w.generatedByAvoid) return null;
              return segPoint(w);
            },
            3,
            { scene: viewer.scene, cursor: endPosition },
          );
        }
      }
    }
    if (hoveredWaypointId && hoveredWaypointId !== hoveredWaypointRef.current)
      hoverGuide.updateWaypointGroundGuide(hoveredWaypointId);
    else if (hoveredPendingPoint) {
      const pendingIndex =
        (picked ?? []).map((item) => pendingPointIndex(item?.id?.id)).find((index) => index !== null) ??
        (pendingPointsRef.current.length && hoveredLatestPending ? pendingPointsRef.current.length - 1 : null);
      const point =
        pendingIndex === undefined || pendingIndex === null
          ? null
          : (viewer.entities
              .getById(`ms-pending-${pendingIndex}`)
              ?.position?.getValue(viewer.clock.currentTime) as unknown as Cartesian3 | undefined);
      hoverGuide.updatePositionGroundGuide?.(point ?? null);
    } else hoverGuide.updateWaypointGroundGuide(null);
    const prevHover = hoverRef.current;
    if (prevHover.insert !== hoverInsert) {
      if (prevHover.insert !== null) {
        const entity = viewer.entities.getById(`ms-route-insert-${prevHover.insert}`);
        if (entity) entity.show = false;
      }
      if (hoverInsert !== null) {
        const entity = viewer.entities.getById(`ms-route-insert-${hoverInsert}`);
        if (entity) entity.show = true;
      }
    }
    if (prevHover.pendingInsert !== hoverPendingInsert) {
      if (prevHover.pendingInsert !== null && prevHover.pendingInsert !== undefined) {
        const entity = viewer.entities.getById(`ms-pending-insert-${prevHover.pendingInsert}`);
        if (entity) entity.show = false;
      }
    }
    if (hoverPendingInsert !== null) {
      const entity = viewer.entities.getById(`ms-pending-insert-${hoverPendingInsert}`);
      if (entity) entity.show = true;
    }
    const removeEntity = viewer.entities.getById("ms-pending-remove");
    if (removeEntity && removeEntity.show !== hoveredLatestPending) removeEntity.show = hoveredLatestPending;
    hoverRef.current = { insert: hoverInsert, pendingInsert: hoverPendingInsert };
    viewer.canvas.style.cursor =
      drawTool === "home" || drawTool === "land"
        ? "none"
        : hoveredId
          ? "ns-resize"
          : hoveredAuthoredWp ||
              hoveredPhoto !== null ||
              hoverInsert !== null ||
              hoveredPendingPoint ||
              hoverPendingInsert !== null
            ? "pointer"
            : "";
    viewer.scene.requestRender();
  };

  let visibleAvoidKey: string | null = null;
  const cancel = () => {
    if (frame !== null && typeof cancelAnimationFrame === "function") cancelAnimationFrame(frame);
    frame = null;
    latestMovement = null;
  };
  return Object.assign(
    (movement: { endPosition: Cartesian2 }) => {
      if (typeof window === "undefined" || typeof requestAnimationFrame !== "function") {
        runHover(movement);
        return;
      }
      latestMovement = movement;
      if (frame !== null) return;
      frame = requestAnimationFrame(() => {
        frame = null;
        const next = latestMovement;
        latestMovement = null;
        if (next) runHover(next);
      });
    },
    { cancel },
  );
}
