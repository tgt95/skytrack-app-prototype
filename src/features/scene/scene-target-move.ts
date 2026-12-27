import type { Viewer } from "cesium";
import { getMissionRouteWaypoints, missionOrigin, type StudioMission } from "@/domain/mission-model";
import type { MissionMoveTarget } from "@/domain/mission-move";
import type { SceneTargetMoveBridge } from "./mission-scene-types";
import { enuToLngLat } from "./mission-scene-helpers";
import { missionRenderedHeight } from "./mission-ground-elevation";
import { clearMoveTargetGroundGuides, syncMoveTargetGroundGuides } from "./scene-move-guides";

type CesiumNS = typeof import("cesium");
type EnuPoint = { x: number; y: number };
type ScreenPoint = { x: number; y: number };
type PickPlaneEnu = (clientX: number, clientY: number, altitudeM: number) => EnuPoint | null;

export interface TargetMoveHitContext {
  Cesium: CesiumNS;
  mission: StudioMission;
  bridge: SceneTargetMoveBridge;
}

export function createTargetMoveDragController(bridge: SceneTargetMoveBridge, pickPlaneEnu: PickPlaneEnu) {
  let start: EnuPoint | null = null;
  return {
    startDrag(button: number, clientX: number, clientY: number) {
      if (button !== 0) return false;
      start = pickPlaneEnu(clientX, clientY, bridge.referenceAltM);
      if (!start) return false;
      bridge.onDragStart?.();
      return true;
    },
    moveDrag(clientX: number, clientY: number) {
      if (!start) return;
      const current = pickPlaneEnu(clientX, clientY, bridge.referenceAltM);
      if (current) bridge.onDragDelta(current.x - start.x, current.y - start.y);
    },
    endDrag() {
      if (!start) return;
      start = null;
      bridge.onDragEnd?.();
    },
  };
}

const idOf = (pick: unknown): string | null => {
  const id = (pick as { id?: unknown } | null)?.id;
  const raw = typeof id === "string" ? id : (id as { id?: unknown } | null)?.id;
  return typeof raw === "string" ? raw : null;
};

export function isMoveTargetEntityId(id: string, mission: StudioMission, target: MissionMoveTarget): boolean {
  if (target.kind === "route") {
    return (
      id === `ms-route-${target.id}` ||
      id.startsWith(`ms-route-len-${target.id}-`) ||
      getMissionRouteWaypoints(mission, target.id).some((waypoint) => id === `ms-wp-${waypoint.id}`)
    );
  }
  if (target.kind === "area") {
    return (
      id === `ms-area-${target.id}` ||
      id === `ms-area-outline-${target.id}` ||
      id === `ms-area-scan-${target.id}` ||
      id.startsWith(`ms-area-len-${target.id}-`) ||
      mission.waypoints.some(
        (waypoint) =>
          id === `ms-wp-${waypoint.id}` &&
          ((waypoint as typeof waypoint & { areaId?: string }).areaId === target.id ||
            waypoint.generatedByArea === target.id),
      )
    );
  }
  return (
    [
      `ms-avoid-${target.id}`,
      `ms-avoid-cap-${target.id}`,
      `ms-avoid-outline-${target.id}`,
      `ms-avoid-top-outline-${target.id}`,
      `ms-avoid-z-${target.id}`,
      `ms-avoid-height-${target.id}`,
      `ms-avoid-base-${target.id}`,
    ].includes(id) ||
    mission.waypoints.some((waypoint) => id === `ms-wp-${waypoint.id}` && waypoint.generatedByAvoid === target.id)
  );
}

export function isPointInEnuPolygon(point: EnuPoint, polygon: readonly EnuPoint[]): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if (!a || !b) continue;
    const cross = (point.y - a.y) * (b.x - a.x) - (point.x - a.x) * (b.y - a.y);
    if (
      Math.abs(cross) < 1e-8 &&
      point.x >= Math.min(a.x, b.x) &&
      point.x <= Math.max(a.x, b.x) &&
      point.y >= Math.min(a.y, b.y) &&
      point.y <= Math.max(a.y, b.y)
    )
      return true;
    if (a.y > point.y !== b.y > point.y && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x)
      inside = !inside;
  }
  return inside;
}

const pointSegmentDistance = (point: ScreenPoint, a: ScreenPoint, b: ScreenPoint): number => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  const t =
    lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSquared));
  return Math.hypot(point.x - (a.x + t * dx), point.y - (a.y + t * dy));
};

export function distanceToScreenSegments(
  point: ScreenPoint,
  segments: readonly (readonly [ScreenPoint, ScreenPoint])[],
): number {
  return segments.reduce((best, [a, b]) => Math.min(best, pointSegmentDistance(point, a, b)), Number.POSITIVE_INFINITY);
}

function projectEnu(
  viewer: Viewer,
  Cesium: CesiumNS,
  mission: StudioMission,
  point: EnuPoint,
  altitudeM: number,
): ScreenPoint | null {
  const origin = missionOrigin(mission);
  const geo = enuToLngLat(point.x, point.y, origin);
  const world = Cesium.Cartesian3.fromDegrees(
    geo.lng,
    geo.lat,
    missionRenderedHeight(viewer, Cesium, mission, origin, { ...point, z: altitudeM }),
  );
  const screen = viewer.scene.cartesianToCanvasCoordinates(world);
  return screen && Number.isFinite(screen.x) && Number.isFinite(screen.y) ? { x: screen.x, y: screen.y } : null;
}

function projectedRingHit(
  viewer: Viewer,
  Cesium: CesiumNS,
  mission: StudioMission,
  points: readonly EnuPoint[],
  altitudeM: number,
  pos: ScreenPoint,
): boolean {
  const projected = points.map((point) => projectEnu(viewer, Cesium, mission, point, altitudeM));
  const segments: [ScreenPoint, ScreenPoint][] = [];
  for (let i = 0; i < projected.length; i += 1) {
    const a = projected[i];
    const b = projected[(i + 1) % projected.length];
    if (a && b) segments.push([a, b]);
  }
  return distanceToScreenSegments(pos, segments) <= 18;
}

export function isMoveTargetScreenHit(
  viewer: Viewer,
  Cesium: CesiumNS,
  mission: StudioMission,
  target: MissionMoveTarget,
  referenceAltM: number,
  clientX: number,
  clientY: number,
  pickPlaneEnu: PickPlaneEnu,
): boolean {
  if (viewer.isDestroyed()) return false;
  const rect = viewer.canvas.getBoundingClientRect();
  const canvasPos = new Cesium.Cartesian2(clientX - rect.left, clientY - rect.top);
  try {
    if (
      (viewer.scene.drillPick(canvasPos, 16) ?? []).some((pick) => {
        const id = idOf(pick);
        return id !== null && isMoveTargetEntityId(id, mission, target);
      })
    )
      return true;
  } catch {
    // The projected geometry fallback still provides a useful hit region.
  }
  const screen = { x: canvasPos.x, y: canvasPos.y };
  if (target.kind === "route") {
    const points = getMissionRouteWaypoints(mission, target.id);
    const projected = points.map((point) => projectEnu(viewer, Cesium, mission, point, point.z));
    const segments: [ScreenPoint, ScreenPoint][] = [];
    for (let i = 0; i < projected.length; i += 1) {
      const a = projected[i];
      const b = projected[i + 1];
      if (a) segments.push([a, a]);
      if (a && b) segments.push([a, b]);
    }
    return distanceToScreenSegments(screen, segments) <= 18;
  }
  if (target.kind === "area") {
    const area = mission.areas.find((item) => item.id === target.id);
    if (!area) return false;
    if (projectedRingHit(viewer, Cesium, mission, area.points, area.baseAltM ?? 0, screen)) return true;
    const enu = pickPlaneEnu(clientX, clientY, referenceAltM);
    return enu !== null && isPointInEnuPolygon(enu, area.points);
  }
  const zone = mission.avoids.find((item) => item.id === target.id);
  if (!zone) return false;
  const enu = pickPlaneEnu(clientX, clientY, referenceAltM);
  if (zone.shape === "cylinder" && zone.center && typeof zone.radiusM === "number") {
    if (enu) return Math.hypot(enu.x - zone.center.x, enu.y - zone.center.y) <= zone.radiusM;
    const center = projectEnu(viewer, Cesium, mission, zone.center, referenceAltM);
    const edge = projectEnu(
      viewer,
      Cesium,
      mission,
      { x: zone.center.x + zone.radiusM, y: zone.center.y },
      referenceAltM,
    );
    return (
      !!center &&
      !!edge &&
      Math.hypot(screen.x - center.x, screen.y - center.y) <= Math.hypot(edge.x - center.x, edge.y - center.y)
    );
  }
  return (
    (!!enu && isPointInEnuPolygon(enu, zone.points)) ||
    projectedRingHit(viewer, Cesium, mission, zone.points, referenceAltM, screen)
  );
}

export function installTargetMoveCanvasController(
  viewer: Viewer,
  pickPlaneEnu: PickPlaneEnu,
  getHitContext: () => TargetMoveHitContext | null,
): () => void {
  const canvas = viewer.canvas;
  let active: { pointerId: number; drag: ReturnType<typeof createTargetMoveDragController> } | null = null;
  if (canvas.dataset) canvas.dataset.msTargetMove = "1";
  const end = (pointerId?: number) => {
    if (!active || (pointerId !== undefined && active.pointerId !== pointerId)) return;
    const current = active;
    active = null;
    current.drag.endDrag();
    try {
      if (canvas.hasPointerCapture(current.pointerId)) canvas.releasePointerCapture(current.pointerId);
    } catch {
      // The browser may already have released capture during cancellation.
    }
    if (canvas.style.cursor === "move") canvas.style.cursor = "";
  };
  const onDown = (event: PointerEvent) => {
    if (!event.isPrimary || event.button !== 0 || event.metaKey || event.shiftKey || event.ctrlKey || event.altKey)
      return;
    const context = getHitContext();
    if (
      !context ||
      !isMoveTargetScreenHit(
        viewer,
        context.Cesium,
        context.mission,
        context.bridge.target,
        context.bridge.referenceAltM,
        event.clientX,
        event.clientY,
        pickPlaneEnu,
      )
    )
      return;
    if (viewer.entities) syncMoveTargetGroundGuides(viewer, context.Cesium, context.mission, context.bridge.target);
    const drag = createTargetMoveDragController(context.bridge, pickPlaneEnu);
    if (!drag.startDrag(0, event.clientX, event.clientY)) return;
    active = { pointerId: event.pointerId, drag };
    event.stopImmediatePropagation();
    event.preventDefault();
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // Window listeners below still complete the drag if capture is unavailable.
    }
    canvas.style.cursor = "move";
  };
  const onMove = (event: PointerEvent) => {
    if (active?.pointerId === event.pointerId) {
      active.drag.moveDrag(event.clientX, event.clientY);
      const context = getHitContext();
      if (context && viewer.entities)
        syncMoveTargetGroundGuides(viewer, context.Cesium, context.mission, context.bridge.target);
      return;
    }
    if (event.buttons === 0) {
      const context = getHitContext();
      canvas.style.cursor =
        context &&
        isMoveTargetScreenHit(
          viewer,
          context.Cesium,
          context.mission,
          context.bridge.target,
          context.bridge.referenceAltM,
          event.clientX,
          event.clientY,
          pickPlaneEnu,
        )
          ? "move"
          : "";
    }
  };
  const onUp = (event: PointerEvent) => end(event.pointerId);
  const onBlur = () => end();
  canvas.addEventListener("pointerdown", onDown, true);
  canvas.addEventListener("pointermove", onMove, true);
  canvas.addEventListener("pointerup", onUp, true);
  canvas.addEventListener("pointercancel", onUp, true);
  canvas.addEventListener("lostpointercapture", onUp, true);
  window.addEventListener("blur", onBlur);
  return () => {
    end();
    canvas.removeEventListener("pointerdown", onDown, true);
    canvas.removeEventListener("pointermove", onMove, true);
    canvas.removeEventListener("pointerup", onUp, true);
    canvas.removeEventListener("pointercancel", onUp, true);
    canvas.removeEventListener("lostpointercapture", onUp, true);
    window.removeEventListener("blur", onBlur);
    if (viewer.entities) clearMoveTargetGroundGuides(viewer);
    if (canvas.dataset) delete canvas.dataset.msTargetMove;
    if (canvas.style.cursor === "move") canvas.style.cursor = "";
  };
}
