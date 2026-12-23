import * as THREE from "three";
import type { ViewRuntime, ViewState } from "./world-editor-viewport-scene";
import { pickObjectSurface } from "./world-editor-viewport-bvh";
import { hitTestGroundPointMarker, updateGroundHoverMarker } from "./world-editor-viewport-ground-overlay";
import { raycastGround } from "./world-editor-viewport-camera";
import type { ViewportNavigationController } from "./world-editor-viewport-navigation";
import { constrainWorldGizmoPosition } from "@/domain/world-ground-align";
import { enuEulerRadToWorldGroundRotationDeg } from "@/shared/world-model-transform";

export function installGizmoPivotSync(
  view: ViewRuntime,
  getState: () => ViewState,
  requestRender: () => void,
): () => void {
  let dragStart: {
    pivotPos: THREE.Vector3;
    pivotQuat: THREE.Quaternion;
    worldPos: THREE.Vector3;
    worldQuat: THREE.Quaternion;
  } | null = null;

  const onDraggingChanged = (event: { value: unknown }) => {
    view.controls.enabled = !event.value;
    const current = getState();
    if (Boolean(event.value) && current.mode === "edit" && current.step === "ground") {
      dragStart = {
        pivotPos: view.gizmoPivot.position.clone(),
        pivotQuat: view.gizmoPivot.quaternion.clone(),
        worldPos: view.worldNorthGroup.position.clone(),
        worldQuat: view.worldNorthGroup.quaternion.clone(),
      };
    }
    requestRender();
  };
  const onChange = () => requestRender();
  const onObjectChange = () => {
    if (dragStart && view.transform.dragging) {
      if (
        view.transform.mode === "translate" &&
        ["X", "Y", "Z", "XY", "XZ", "YZ"].includes(view.transform.axis ?? "")
      ) {
        const current = view.gizmoPivot.position;
        const constrained = constrainWorldGizmoPosition(
          { x: dragStart.pivotPos.x, y: dragStart.pivotPos.y, z: dragStart.pivotPos.z },
          { x: current.x, y: current.y, z: current.z },
          view.transform.axis as "X" | "Y" | "Z" | "XY" | "XZ" | "YZ",
        );
        view.gizmoPivot.position.set(constrained.x, constrained.y, constrained.z);
      }
      const dPos = view.gizmoPivot.position.clone().sub(dragStart.pivotPos);
      const dQuat = view.gizmoPivot.quaternion.clone().multiply(dragStart.pivotQuat.clone().invert());
      view.worldNorthGroup.quaternion.copy(dQuat).multiply(dragStart.worldQuat).normalize();
      view.worldNorthGroup.position
        .copy(dragStart.pivotPos)
        .add(dPos)
        .add(dragStart.worldPos.clone().sub(dragStart.pivotPos).applyQuaternion(dQuat));
      view.worldNorthGroup.updateMatrixWorld(true);
    }
    requestRender();
  };
  const onMouseUp = () => {
    dragStart = null;
    const current = getState();
    if (current.mode !== "edit" || current.step !== "ground") return;
    const euler = new THREE.Euler().setFromQuaternion(view.worldNorthGroup.quaternion, "ZYX");
    const groundRotation = enuEulerRadToWorldGroundRotationDeg(euler, current.params.geo?.northDeg ?? 0);
    current.onGroundTransform?.({
      groundOffsetX: view.worldNorthGroup.position.x,
      groundOffsetY: view.worldNorthGroup.position.y,
      groundOffsetZ: view.worldNorthGroup.position.z,
      ...groundRotation,
    });
  };
  view.transform.addEventListener("dragging-changed", onDraggingChanged);
  view.transform.addEventListener("change", onChange);
  view.transform.addEventListener("objectChange", onObjectChange);
  view.transform.addEventListener("mouseUp", onMouseUp);
  return () => {
    view.transform.removeEventListener("dragging-changed", onDraggingChanged);
    view.transform.removeEventListener("change", onChange);
    view.transform.removeEventListener("objectChange", onObjectChange);
    view.transform.removeEventListener("mouseUp", onMouseUp);
  };
}

export function installGroundViewportInteractions(
  view: ViewRuntime,
  getState: () => ViewState,
  navigation: ViewportNavigationController,
  requestRender: () => void,
): () => void {
  const domElement = view.renderer.domElement;
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let draggingPoint = -1;
  let suppressNextClick = false;
  const setHover = (hit: THREE.Vector3 | null, height: number) => {
    const marker = view.groundHoverMarker;
    const previousVisible = marker.visible;
    const previousPosition = marker.position.clone();
    updateGroundHoverMarker(marker, hit, view.camera, height);
    if (previousVisible !== marker.visible || (marker.visible && !previousPosition.equals(marker.position)))
      requestRender();
  };
  const click = (event: MouseEvent) => {
    if (suppressNextClick) {
      suppressNextClick = false;
      return;
    }
    if (navigation.consumeDragSuppress()) return;
    const current = getState();
    if (current.mode !== "edit") return;
    if (current.step === "ground" && current.groundAlignActive) {
      const rect = domElement.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      pointer.set(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(pointer, view.camera);
      const hit = pickObjectSurface(view.loaded, raycaster.ray);
      if (!hit) return;
      const local = view.loaded.worldToLocal(hit.clone());
      current.onPickGroundPoint?.(
        { x: local.x, y: local.y, z: local.z },
        { x: view.camera.position.x, y: view.camera.position.y, z: view.camera.position.z },
      );
      return;
    }
    if (current.step !== "spawn" && current.step !== "scale") return;
    const rect = domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    raycaster.setFromCamera(pointer, view.camera);
    const screenHit = pickObjectSurface(view.loaded, raycaster.ray);
    const clicked = screenHit ?? (current.step === "spawn" ? raycastGround(raycaster) : null);
    if (!clicked) return;
    const local = view.loaded.worldToLocal(clicked.clone());
    const point = { x: local.x, y: local.y, z: local.z };
    if (current.step === "scale") current.onPickPoint?.(point);
    else current.onSpawn?.(point, Boolean(screenHit));
  };
  const move = (event: PointerEvent) => {
    const current = getState();
    if (current.mode !== "edit" || current.step !== "ground" || !current.groundAlignActive) {
      setHover(null, domElement.clientHeight);
      domElement.style.cursor = "";
      return;
    }
    domElement.style.cursor = "crosshair";
    const rect = domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) {
      setHover(null, rect.height);
      return;
    }
    pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    raycaster.setFromCamera(pointer, view.camera);
    const hit = pickObjectSurface(view.loaded, raycaster.ray);
    if (!hit) {
      setHover(null, rect.height);
      return;
    }
    const local = view.loaded.worldToLocal(hit.clone());
    if (draggingPoint >= 0) current.onDragGroundPoint?.(draggingPoint, { x: local.x, y: local.y, z: local.z });
    else if (!event.buttons) setHover(hit, rect.height);
  };
  const down = (event: PointerEvent) => {
    const current = getState();
    if (event.button !== 0 || current.mode !== "edit" || current.step !== "ground" || !current.groundAlignActive)
      return;
    const index = hitTestGroundPointMarker(
      event.clientX,
      event.clientY,
      domElement,
      view.camera,
      view.loaded,
      current.groundAlignPoints ?? [],
    );
    if (index < 0) {
      suppressNextClick = false;
      return;
    }
    suppressNextClick = true;
    draggingPoint = index;
    domElement.setPointerCapture(event.pointerId);
    event.stopImmediatePropagation();
  };
  const up = (event: PointerEvent) => {
    if (draggingPoint < 0) return;
    draggingPoint = -1;
    if (domElement.hasPointerCapture(event.pointerId)) domElement.releasePointerCapture(event.pointerId);
  };
  const cancel = (event: PointerEvent) => {
    suppressNextClick = false;
    up(event);
  };
  domElement.addEventListener("click", click);
  domElement.addEventListener("pointermove", move);
  domElement.addEventListener("pointerdown", down, true);
  domElement.addEventListener("pointerup", up);
  domElement.addEventListener("pointercancel", cancel);
  return () => {
    domElement.removeEventListener("click", click);
    domElement.removeEventListener("pointermove", move);
    domElement.removeEventListener("pointerdown", down, true);
    domElement.removeEventListener("pointerup", up);
    domElement.removeEventListener("pointercancel", cancel);
    suppressNextClick = false;
    domElement.style.cursor = "";
  };
}
