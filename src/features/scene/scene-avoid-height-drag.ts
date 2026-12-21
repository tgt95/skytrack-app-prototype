/* scene-avoid-height-drag.ts — avoid extrusion height drag lifecycle
   (T-224 / W13a): press, preview, commit and camera-input restoration.

   The shared click-vs-drag record stays injected. This module owns no
   listeners and never adds, removes or re-layers entities; it only updates the
   owned avoid polygon/handle properties in place. */

import type { Cartesian2, Viewer } from "cesium";
import { missionOrigin, zoneKindOf, type StudioMission } from "@/domain/mission-model";
import { avoidHandleId, enuToLngLat } from "./mission-scene-helpers";
import { missionGroundElevation, missionRenderedHeight } from "./mission-ground-elevation";
import type { SceneDragPressRecord, ScenePickCallbacks } from "./scene-edit-gestures";
import type { DrillPickCandidate } from "./scene-point-drag";

type CesiumNS = typeof import("cesium");
type MutableRef<T> = { current: T };

export interface AvoidHeightDragDeps {
  viewer: Viewer;
  Cesium: CesiumNS;
  dragState: SceneDragPressRecord;
  missionRef: MutableRef<StudioMission>;
  pickRef: MutableRef<ScenePickCallbacks>;
  canvasPosition: (position: Cartesian2) => Cartesian2;
}

export interface AvoidHeightDrag {
  /* True when the press belongs to an avoid handle, including a handle whose
     zone/position is not resolvable (the original handler returned there). */
  begin(screenPosition: Cartesian2, picked: DrillPickCandidate[]): boolean;
  isActive(): boolean;
  preview(endPosition: Cartesian2): void;
  commit(): void;
  cancel(): void;
}

export function createAvoidHeightDrag(deps: AvoidHeightDragDeps): AvoidHeightDrag {
  const { viewer, Cesium, dragState, missionRef, pickRef, canvasPosition } = deps;
  const centerOf = (zone: StudioMission["avoids"][number]) =>
    zone.points.reduce(
      (acc, point) => ({
        x: acc.x + point.x / zone.points.length,
        y: acc.y + point.y / zone.points.length,
      }),
      { x: 0, y: 0 },
    );
  const terrainBaseAt = (zone: StudioMission["avoids"][number]) => {
    const mission = missionRef.current;
    const origin = missionOrigin(mission);
    const center = centerOf(zone);
    return missionGroundElevation(viewer, Cesium, mission, origin, center);
  };

  const begin = (screenPosition: Cartesian2, picked: DrillPickCandidate[]): boolean => {
    const handle = picked.map((item) => avoidHandleId(item?.id?.id)).find((id): id is string => !!id);
    if (!handle) return false;
    const zone = missionRef.current.avoids.find((item) => item.id === handle);
    const position = viewer.entities.getById(`ms-avoid-height-${handle}`)?.position?.getValue(viewer.clock.currentTime);
    if (!zone || !position) return true;
    dragState.avoidId = handle;
    dragState.avoidStartY = screenPosition.y;
    dragState.avoidStartHeight = zone.heightM ?? (zoneKindOf(zone) === "inclusion" ? 120 : 15);
    dragState.avoidPreviewHeight = dragState.avoidStartHeight;
    const capHeight = viewer.entities
      .getById(`ms-avoid-cap-${handle}`)
      ?.polygon?.height?.getValue(viewer.clock.currentTime);
    dragState.avoidBaseWorldHeight = typeof capHeight === "number" ? capHeight - dragState.avoidStartHeight : null;
    dragState.avoidPosition = position;
    dragState.dragged = true;
    dragState.cameraInputs = viewer.scene.screenSpaceCameraController.enableInputs;
    viewer.scene.screenSpaceCameraController.enableInputs = false;
    return true;
  };

  const isActive = () => !!(dragState.avoidId && dragState.avoidPosition);

  const preview = (endPosition: Cartesian2) => {
    if (!dragState.avoidId || !dragState.avoidPosition) return;
    const metersPerPixel = Math.max(
      0.02,
      Math.min(8, (viewer.camera.positionCartographic?.height ?? 100) / Math.max(1, viewer.canvas.clientHeight)),
    );
    const nextHeight = Math.max(
      0,
      dragState.avoidStartHeight + (dragState.avoidStartY - canvasPosition(endPosition).y) * metersPerPixel,
    );
    // Height is measured upward from the zone's saved base altitude.
    const zone = missionRef.current.avoids.find((item) => item.id === dragState.avoidId);
    const base = zone ? Math.max(0, zone.baseAltM ?? 0) : 0;
    const groundBase = zone ? terrainBaseAt(zone) : 0;
    dragState.avoidPreviewHeight = nextHeight;
    const absoluteBase = dragState.avoidBaseWorldHeight ?? groundBase + base;
    const extruded = absoluteBase + nextHeight;
    const zoneEntity = viewer.entities.getById(`ms-avoid-${dragState.avoidId}`);
    const polygon = zoneEntity?.polygon;
    if (zoneEntity?.wall) {
      const positions = zoneEntity.wall.positions?.getValue(viewer.clock.currentTime) as
        import("cesium").Cartesian3[] | undefined;
      const heights = Array.from({ length: positions?.length ?? 0 }, () => extruded);
      const maximumHeights = zoneEntity.wall.maximumHeights;
      if (maximumHeights && "setValue" in maximumHeights) {
        (maximumHeights as unknown as { setValue: (value: number[]) => void }).setValue(heights);
      } else {
        zoneEntity.wall.maximumHeights = new Cesium.ConstantProperty(heights);
      }
      const cap = viewer.entities.getById(`ms-avoid-cap-${dragState.avoidId}`);
      const capHeight = cap?.polygon?.height;
      if (capHeight && "setValue" in capHeight) {
        (capHeight as unknown as { setValue: (value: number) => void }).setValue(extruded);
      } else if (cap?.polygon) {
        cap.polygon.height = new Cesium.ConstantProperty(extruded);
      }
      if (cap) cap.show = nextHeight > 0;
    } else if (polygon?.extrudedHeight && "setValue" in polygon.extrudedHeight) {
      (polygon.extrudedHeight as unknown as { setValue: (value: number) => void }).setValue(extruded);
    } else if (polygon) {
      polygon.extrudedHeight = new Cesium.ConstantProperty(extruded);
    }
    const handle = viewer.entities.getById(`ms-avoid-height-${dragState.avoidId}`);
    if (handle?.position && "setValue" in handle.position) {
      if (zone) {
        const center = centerOf(zone);
        const mission = missionRef.current;
        const origin = missionOrigin(mission);
        const g = enuToLngLat(center.x, center.y, origin);
        (handle.position as unknown as { setValue: (value: import("cesium").Cartesian3) => void }).setValue(
          Cesium.Cartesian3.fromDegrees(
            g.lng,
            g.lat,
            dragState.avoidBaseWorldHeight !== null
              ? dragState.avoidBaseWorldHeight + Math.max(nextHeight, 0.4)
              : missionRenderedHeight(viewer, Cesium, mission, origin, {
                  ...center,
                  z: base + Math.max(nextHeight, 0.4),
                }),
          ),
        );
      }
    }
    viewer.scene.requestRender();
  };

  const commit = () => {
    const id = dragState.avoidId;
    if (!id) return;
    pickRef.current.onAvoidHeightChange(id, dragState.avoidPreviewHeight);
    viewer.scene.screenSpaceCameraController.enableInputs = dragState.cameraInputs;
    dragState.avoidId = null;
    dragState.avoidBaseWorldHeight = null;
    dragState.avoidPosition = null;
    dragState.dragged = true;
    viewer.scene.requestRender();
  };

  const cancel = () => {
    const id = dragState.avoidId;
    if (!id) return;
    const zone = missionRef.current.avoids.find((item) => item.id === id);
    const base = zone ? Math.max(0, zone.baseAltM ?? 0) : 0;
    const zoneEntity = viewer.entities.getById(`ms-avoid-${id}`);
    const polygon = zoneEntity?.polygon;
    const originalExtrusion =
      (dragState.avoidBaseWorldHeight ?? (zone ? terrainBaseAt(zone) : 0) + base) + dragState.avoidStartHeight;
    if (zoneEntity?.wall) {
      const positions = zoneEntity.wall.positions?.getValue(viewer.clock.currentTime) as
        import("cesium").Cartesian3[] | undefined;
      const heights = Array.from({ length: positions?.length ?? 0 }, () => originalExtrusion);
      const maximumHeights = zoneEntity.wall.maximumHeights;
      if (maximumHeights && "setValue" in maximumHeights) {
        (maximumHeights as unknown as { setValue: (value: number[]) => void }).setValue(heights);
      } else {
        zoneEntity.wall.maximumHeights = new Cesium.ConstantProperty(heights);
      }
      const cap = viewer.entities.getById(`ms-avoid-cap-${id}`);
      const capHeight = cap?.polygon?.height;
      if (capHeight && "setValue" in capHeight) {
        (capHeight as unknown as { setValue: (value: number) => void }).setValue(originalExtrusion);
      } else if (cap?.polygon) {
        cap.polygon.height = new Cesium.ConstantProperty(originalExtrusion);
      }
      if (cap) cap.show = dragState.avoidStartHeight > 0;
    } else if (polygon?.extrudedHeight && "setValue" in polygon.extrudedHeight) {
      (polygon.extrudedHeight as unknown as { setValue: (value: number) => void }).setValue(originalExtrusion);
    } else if (polygon) {
      polygon.extrudedHeight = new Cesium.ConstantProperty(originalExtrusion);
    }
    const handle = viewer.entities.getById(`ms-avoid-height-${id}`);
    if (handle?.position && "setValue" in handle.position && dragState.avoidPosition) {
      (handle.position as unknown as { setValue: (value: import("cesium").Cartesian3) => void }).setValue(
        dragState.avoidPosition,
      );
    }
    viewer.scene.screenSpaceCameraController.enableInputs = dragState.cameraInputs;
    dragState.avoidId = null;
    dragState.avoidBaseWorldHeight = null;
    dragState.avoidPosition = null;
    dragState.dragged = true;
    viewer.scene.requestRender();
  };

  return { begin, isActive, preview, commit, cancel };
}
