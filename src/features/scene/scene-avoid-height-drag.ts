/* scene-avoid-height-drag.ts — avoid extrusion height drag lifecycle
   (T-224 / W13a): press, preview, commit and camera-input restoration.

   The shared click-vs-drag record stays injected. This module owns no
   listeners and never adds, removes or re-layers entities; it only updates the
   owned avoid polygon/handle properties in place. */

import type { Cartesian2, Viewer } from "cesium";
import { missionOrigin, zoneKindOf, type StudioMission } from "@/domain/mission-model";
import { avoidBaseHandleId, avoidHandleId, enuToLngLat } from "./mission-scene-helpers";
import { missionGroundElevation, missionRenderedHeight } from "./mission-ground-elevation";
import type { SceneDragPressRecord, ScenePickCallbacks } from "./scene-edit-gestures";
import type { DrillPickCandidate } from "./scene-point-drag";
import { previewPlacedAvoidBase, previewPlacedAvoidHeight, restorePlacedAvoidHeight } from "./exclusion-avoid-handles";
import { readMissionDesignPreferences } from "@/shared/mission-design-preferences";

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
  commit(): Promise<void>;
  cancel(): void;
  bindWindowPointerUp(target: Window): () => void;
}

export function createAvoidHeightDrag(deps: AvoidHeightDragDeps): AvoidHeightDrag {
  const { viewer, Cesium, dragState, missionRef, pickRef, canvasPosition } = deps;
  type DragSnapshot = {
    id: string;
    zone: StudioMission["avoids"][number] | undefined;
    startHeight: number;
    baseWorldHeight: number | null;
    position: import("cesium").Cartesian3 | null;
  };
  const generationById = new Map<string, number>();
  const pendingCommitById = new Map<
    string,
    {
      gen: number;
      zone: StudioMission["avoids"][number] | undefined;
      snapshot: DragSnapshot;
      controller: AbortController;
    }
  >();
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
    const base = picked.map((item) => avoidBaseHandleId(item?.id?.id)).find((id): id is string => !!id);
    const handle = base ?? picked.map((item) => avoidHandleId(item?.id?.id)).find((id): id is string => !!id);
    if (!handle) return false;
    const pending = pendingCommitById.get(handle);
    pending?.controller.abort();
    pendingCommitById.delete(handle);
    generationById.set(handle, (generationById.get(handle) ?? 0) + 1);
    const zone = missionRef.current.avoids.find((item) => item.id === handle);
    const position = viewer.entities
      .getById(base ? `ms-avoid-base-${handle}` : `ms-avoid-height-${handle}`)
      ?.position?.getValue(viewer.clock.currentTime);
    if (!zone || !position) return true;
    if (
      base &&
      ((zoneKindOf(zone) !== "exclusion" && zoneKindOf(zone) !== "inclusion") ||
        zone.placement?.mode !== "offset" ||
        !zone.placement.resolved)
    )
      return true;
    dragState.avoidId = handle;
    dragState.avoidHandleKind = base ? "base" : "height";
    dragState.avoidStartY = screenPosition.y;
    dragState.avoidStartHeight = base ? zone.placement!.resolved!.bottomZ : (zone.heightM ?? 15);
    dragState.avoidPreviewHeight = dragState.avoidStartHeight;
    const capHeight = viewer.entities
      .getById(`ms-avoid-cap-${handle}`)
      ?.polygon?.height?.getValue(viewer.clock.currentTime);
    dragState.avoidBaseWorldHeight = zone.placement?.resolved
      ? zone.placement.resolved.topZ - dragState.avoidStartHeight
      : typeof capHeight === "number"
        ? capHeight - dragState.avoidStartHeight
        : null;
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
    const activeZone = missionRef.current.avoids.find((item) => item.id === dragState.avoidId);
    const deltaZ = (dragState.avoidStartY - canvasPosition(endPosition).y) * metersPerPixel;
    const nextHeight =
      dragState.avoidHandleKind === "base" && activeZone?.placement?.resolved
        ? Math.min(activeZone.placement.resolved.topZ - 1, dragState.avoidStartHeight + deltaZ)
        : Math.max(
            activeZone && (zoneKindOf(activeZone) === "exclusion" || zoneKindOf(activeZone) === "inclusion") ? 1 : 0,
            dragState.avoidStartHeight + deltaZ,
          );
    dragState.avoidPreviewHeight = nextHeight;
    // Height is measured upward from the zone's saved base altitude.
    const zone = missionRef.current.avoids.find((item) => item.id === dragState.avoidId);
    if (zone?.placement?.resolved && (zoneKindOf(zone) === "exclusion" || zoneKindOf(zone) === "inclusion")) {
      const origin = missionOrigin(missionRef.current);
      const red =
        Cesium.Color.fromCssColorString(zoneKindOf(zone) === "inclusion" ? "#22c55e" : "#ef4444") ?? Cesium.Color.RED;
      if (dragState.avoidHandleKind === "base") {
        previewPlacedAvoidBase({
          viewer,
          Cesium,
          origin,
          avoid: zone,
          bottomZ: nextHeight,
          color: red.withAlpha(0.3),
          outlineColor: red,
          unitSystem: readMissionDesignPreferences().unitSystem,
        });
        return;
      }
      previewPlacedAvoidHeight({
        viewer,
        Cesium,
        origin,
        avoid: zone,
        heightM: nextHeight,
        color: red.withAlpha(0.3),
        outlineColor: red,
        unitSystem: readMissionDesignPreferences().unitSystem,
      });
      return;
    }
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

  const restore = (snapshot: DragSnapshot) => {
    const { id, zone } = snapshot;
    if (zone?.placement?.resolved && (zoneKindOf(zone) === "exclusion" || zoneKindOf(zone) === "inclusion")) {
      const red =
        Cesium.Color.fromCssColorString(zoneKindOf(zone) === "inclusion" ? "#22c55e" : "#ef4444") ?? Cesium.Color.RED;
      restorePlacedAvoidHeight({
        viewer,
        Cesium,
        origin: missionOrigin(missionRef.current),
        avoid: zone,
        unitSystem: readMissionDesignPreferences().unitSystem,
        color: red.withAlpha(0.2),
        outlineColor: red,
      });
    } else {
      const base = zone ? Math.max(0, zone.baseAltM ?? 0) : 0;
      const zoneEntity = viewer.entities.getById(`ms-avoid-${id}`);
      const polygon = zoneEntity?.polygon;
      const originalExtrusion =
        (snapshot.baseWorldHeight ?? (zone ? terrainBaseAt(zone) : 0) + base) + snapshot.startHeight;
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
        if (cap) cap.show = snapshot.startHeight > 0;
      } else if (polygon?.extrudedHeight && "setValue" in polygon.extrudedHeight) {
        (polygon.extrudedHeight as unknown as { setValue: (value: number) => void }).setValue(originalExtrusion);
      } else if (polygon) {
        polygon.extrudedHeight = new Cesium.ConstantProperty(originalExtrusion);
      }
      const handle = viewer.entities.getById(`ms-avoid-height-${id}`);
      if (handle?.position && "setValue" in handle.position && snapshot.position) {
        (handle.position as unknown as { setValue: (value: import("cesium").Cartesian3) => void }).setValue(
          snapshot.position,
        );
      }
    }
    viewer.scene.requestRender();
  };

  const commit = async () => {
    const id = dragState.avoidId;
    if (!id) return;
    const zone = missionRef.current.avoids.find((item) => item.id === id);
    const handleKind = dragState.avoidHandleKind;
    const previewValue = dragState.avoidPreviewHeight;
    const gen = (generationById.get(id) ?? 0) + 1;
    generationById.set(id, gen);
    const controller = new AbortController();
    const snapshot: DragSnapshot = {
      id,
      zone,
      startHeight: dragState.avoidStartHeight,
      baseWorldHeight: dragState.avoidBaseWorldHeight,
      position: dragState.avoidPosition,
    };
    pendingCommitById.set(id, { gen, zone, snapshot, controller });
    viewer.scene.screenSpaceCameraController.enableInputs = dragState.cameraInputs;
    dragState.avoidId = null;
    dragState.avoidHandleKind = "height";
    dragState.avoidBaseWorldHeight = null;
    dragState.avoidPosition = null;
    dragState.dragged = true;
    try {
      const accepted =
        handleKind === "base"
          ? await pickRef.current.onAvoidBaseChange?.(id, previewValue, { signal: controller.signal })
          : await pickRef.current.onAvoidHeightChange(id, previewValue, { signal: controller.signal });
      if (
        !controller.signal.aborted &&
        accepted === false &&
        generationById.get(id) === gen &&
        dragState.avoidId !== id &&
        pendingCommitById.get(id)?.gen === gen
      ) {
        restore(pendingCommitById.get(id)!.snapshot);
      }
    } catch {
      if (
        !controller.signal.aborted &&
        generationById.get(id) === gen &&
        dragState.avoidId !== id &&
        pendingCommitById.get(id)?.gen === gen
      ) {
        restore(pendingCommitById.get(id)!.snapshot);
      }
    } finally {
      if (generationById.get(id) === gen) pendingCommitById.delete(id);
    }
    viewer.scene.requestRender();
  };

  const bindWindowPointerUp = (target: Window) => {
    const onPointerUp = () => {
      if (isActive()) void commit();
    };
    target.addEventListener("pointerup", onPointerUp);
    return () => target.removeEventListener("pointerup", onPointerUp);
  };

  const cancel = () => {
    const id = dragState.avoidId;
    for (const [pendingId, pending] of pendingCommitById) {
      pending.controller.abort();
      generationById.set(pendingId, (generationById.get(pendingId) ?? pending.gen) + 1);
      pendingCommitById.delete(pendingId);
      restore(pending.snapshot);
    }
    if (!id) return;
    const zone = missionRef.current.avoids.find((item) => item.id === id);
    pendingCommitById.get(id)?.controller.abort();
    generationById.set(id, (generationById.get(id) ?? 0) + 1);
    pendingCommitById.delete(id);
    restore({
      id,
      zone,
      startHeight: dragState.avoidStartHeight,
      baseWorldHeight: dragState.avoidBaseWorldHeight,
      position: dragState.avoidPosition,
    });
    viewer.scene.screenSpaceCameraController.enableInputs = dragState.cameraInputs;
    dragState.avoidId = null;
    dragState.avoidHandleKind = "height";
    dragState.avoidBaseWorldHeight = null;
    dragState.avoidPosition = null;
    dragState.dragged = true;
    viewer.scene.requestRender();
  };

  return { begin, isActive, preview, commit, cancel, bindWindowPointerUp };
}
