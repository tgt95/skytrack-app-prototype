import * as THREE from "three";
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import type { MissionCubeSnap } from "@/ui/components/compass-cube-model";
import {
  MISSION_DESIGN_PREFERENCES_CHANGE_EVENT,
  readMissionDesignPreferences,
} from "@/shared/mission-design-preferences";
import {
  alignTargetAlongForward,
  applyZoomStep,
  MIN_ORBIT_DISTANCE_M,
  pickSurfaceAtNdc,
  resolveOrbitPivot,
  resolveZoomAnchor,
  stepCursorOrbit,
  WORLD_UP,
} from "./world-editor-viewport-camera";
import { DEFAULT_3D_CAMERA_OFFSET } from "@/shared/scene-camera";

const ORBIT_DRAG_DAMPING_RATE = 26;
const ORBIT_RELEASE_DAMPING_RATE = 14;
const ZOOM_DAMPING_RATE = 18;
const WHEEL_LOG_SCALE_PER_DELTA = 0.000513;
const DRAG_CLICK_THRESHOLD_PX = 4;

const _ndc = new THREE.Vector2();

function clientToNdc(domElement: HTMLElement, clientX: number, clientY: number, out: THREE.Vector2): boolean {
  const rect = domElement.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return false;
  out.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
  return true;
}

export interface ViewportNavigationController {
  step: (dtSec: number) => boolean;
  consumeDragSuppress: () => boolean;
  zoomByButton: (factor: number) => void;
  resetCamera: () => void;
  topDown: () => void;
  getOrientation: () => { heading: number; pitch: number };
  snapView: (snap: MissionCubeSnap) => void;
  orbitBy: (dx: number, dy: number) => void;
  dispose: () => void;
}

export function installViewportNavigation({
  domElement,
  camera,
  controls,
  transform,
  getLoaded,
  onRenderNeeded,
}: {
  domElement: HTMLElement;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  transform: TransformControls;
  getLoaded: () => THREE.Object3D;
  onRenderNeeded: () => void;
}): ViewportNavigationController {
  const cursorNdc = new THREE.Vector2(0, 0);
  let hasCursorNdc = false;
  let ctrlKeyActive = false;
  let lastPointerMoveEvent: PointerEvent | null = null;
  let downX = 0;
  let downY = 0;
  let draggedSinceDown = false;

  const orbitDrag = {
    active: false,
    pointerId: null as number | null,
    lastX: 0,
    lastY: 0,
    pivot: new THREE.Vector3(),
    velTheta: 0,
    velPhi: 0,
  };
  const zoomState = { pendingScaleLog: 0, anchor: null as THREE.Vector3 | null };

  const clearMotion = () => {
    orbitDrag.active = false;
    orbitDrag.pointerId = null;
    orbitDrag.velTheta = 0;
    orbitDrag.velPhi = 0;
    zoomState.pendingScaleLog = 0;
  };

  const syncZoomAnchor = () => {
    const cursorMode = readMissionDesignPreferences().zoomAnchor === "cursor";
    controls.zoomToCursor = cursorMode;
    if (!cursorMode) {
      clearMotion();
      alignTargetAlongForward(getLoaded(), camera, controls);
    }
    onRenderNeeded();
  };
  syncZoomAnchor();
  window.addEventListener(MISSION_DESIGN_PREFERENCES_CHANGE_EVENT, syncZoomAnchor);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Control") ctrlKeyActive = true;
  };
  const onKeyUp = (event: KeyboardEvent) => {
    if (event.key === "Control") ctrlKeyActive = false;
  };
  const onBlur = () => {
    ctrlKeyActive = false;
  };
  window.addEventListener("keydown", onKeyDown, { passive: true, capture: true });
  window.addEventListener("keyup", onKeyUp, { passive: true, capture: true });
  window.addEventListener("blur", onBlur);

  const onPointerMove = (event: PointerEvent) => {
    if (event === lastPointerMoveEvent) return;
    lastPointerMoveEvent = event;
    if (clientToNdc(domElement, event.clientX, event.clientY, _ndc)) {
      cursorNdc.copy(_ndc);
      hasCursorNdc = true;
    }
    if (event.buttons !== 0 && Math.hypot(event.clientX - downX, event.clientY - downY) > DRAG_CLICK_THRESHOLD_PX) {
      draggedSinceDown = true;
    }
    if (transform.dragging || transform.axis != null) onRenderNeeded();
    if (!orbitDrag.active || event.pointerId !== orbitDrag.pointerId) return;
    const height = Math.max(domElement.clientHeight, 1);
    const dx = event.clientX - orbitDrag.lastX;
    const dy = event.clientY - orbitDrag.lastY;
    orbitDrag.lastX = event.clientX;
    orbitDrag.lastY = event.clientY;
    orbitDrag.velTheta -= (2 * Math.PI * dx) / height;
    orbitDrag.velPhi -= (2 * Math.PI * dy) / height;
    onRenderNeeded();
  };

  const endOrbitDrag = (event: PointerEvent) => {
    if (!orbitDrag.active || event.pointerId !== orbitDrag.pointerId) return;
    orbitDrag.active = false;
    orbitDrag.pointerId = null;
    try {
      if (domElement.hasPointerCapture(event.pointerId)) domElement.releasePointerCapture(event.pointerId);
    } catch {
      /* ignore */
    }
    domElement.ownerDocument.removeEventListener("pointermove", onPointerMove);
    domElement.ownerDocument.removeEventListener("pointerup", endOrbitDrag);
    domElement.ownerDocument.removeEventListener("pointercancel", endOrbitDrag);
  };

  const onPointerDown = (event: PointerEvent) => {
    downX = event.clientX;
    downY = event.clientY;
    draggedSinceDown = false;
    if (transform.dragging || transform.axis != null || event.pointerType === "touch") return;
    const cursorMode = readMissionDesignPreferences().zoomAnchor === "cursor";
    const isPanOrDolly = event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey;
    if (isPanOrDolly) {
      if (cursorMode) alignTargetAlongForward(getLoaded(), camera, controls);
      return;
    }
    if (!cursorMode || !clientToNdc(domElement, event.clientX, event.clientY, _ndc)) return;
    cursorNdc.copy(_ndc);
    hasCursorNdc = true;

    // Claim left-drag before OrbitControls enters ROTATE so camera/target never jump on click.
    event.stopImmediatePropagation();
    zoomState.pendingScaleLog = 0;
    orbitDrag.pivot.copy(resolveOrbitPivot(getLoaded(), camera, _ndc, controls.target));
    orbitDrag.active = true;
    orbitDrag.pointerId = event.pointerId;
    orbitDrag.lastX = event.clientX;
    orbitDrag.lastY = event.clientY;
    orbitDrag.velTheta = 0;
    orbitDrag.velPhi = 0;

    try {
      domElement.setPointerCapture(event.pointerId);
    } catch {
      /* ignore */
    }
    domElement.ownerDocument.addEventListener("pointermove", onPointerMove);
    domElement.ownerDocument.addEventListener("pointerup", endOrbitDrag);
    domElement.ownerDocument.addEventListener("pointercancel", endOrbitDrag);
  };

  const onWheel = (event: WheelEvent) => {
    event.preventDefault();
    event.stopImmediatePropagation();
    if (transform.dragging) return;

    let deltaY = event.deltaY;
    if (event.deltaMode === 1) deltaY *= 16;
    else if (event.deltaMode === 2) deltaY *= 100;
    if (event.ctrlKey && !ctrlKeyActive) deltaY *= 10;

    const cursorMode = readMissionDesignPreferences().zoomAnchor === "cursor";
    const validCursor = clientToNdc(domElement, event.clientX, event.clientY, _ndc);
    if (validCursor) {
      cursorNdc.copy(_ndc);
      hasCursorNdc = true;
    }
    const anchorNdc = cursorMode && validCursor ? _ndc : _ndc.set(0, 0);
    zoomState.anchor = resolveZoomAnchor(getLoaded(), camera, anchorNdc, controls.target);

    const stepLog = THREE.MathUtils.clamp(deltaY * WHEEL_LOG_SCALE_PER_DELTA, -0.35, 0.35);
    zoomState.pendingScaleLog = THREE.MathUtils.clamp(zoomState.pendingScaleLog + stepLog, -1.5, 1.5);
    onRenderNeeded();
  };

  domElement.addEventListener("pointermove", onPointerMove);
  domElement.addEventListener("pointerdown", onPointerDown);
  domElement.addEventListener("wheel", onWheel, { passive: false });

  const step = (dtSec: number): boolean => {
    const dt = Math.min(Math.max(dtSec, 0.001), 0.05);
    let moved = false;

    if (Math.abs(orbitDrag.velTheta) > 1e-5 || Math.abs(orbitDrag.velPhi) > 1e-5) {
      const rate = orbitDrag.active ? ORBIT_DRAG_DAMPING_RATE : ORBIT_RELEASE_DAMPING_RATE;
      const alpha = 1 - Math.exp(-rate * dt);
      const stepTheta = orbitDrag.velTheta * alpha;
      const stepPhi = orbitDrag.velPhi * alpha;
      orbitDrag.velTheta -= stepTheta;
      orbitDrag.velPhi -= stepPhi;
      stepCursorOrbit(stepTheta, stepPhi, orbitDrag.pivot, camera, controls.target);
      moved = true;
    } else {
      orbitDrag.velTheta = 0;
      orbitDrag.velPhi = 0;
    }

    if (Math.abs(zoomState.pendingScaleLog) > 1e-5 && zoomState.anchor) {
      const alpha = 1 - Math.exp(-ZOOM_DAMPING_RATE * dt);
      const stepLog = zoomState.pendingScaleLog * alpha;
      zoomState.pendingScaleLog -= stepLog;
      if (applyZoomStep(Math.exp(stepLog), zoomState.anchor, camera, controls.target)) moved = true;
      else zoomState.pendingScaleLog = 0;
    } else {
      zoomState.pendingScaleLog = 0;
    }

    return moved;
  };

  const consumeDragSuppress = () => {
    const wasDragged = draggedSinceDown;
    draggedSinceDown = false;
    return wasDragged;
  };

  const zoomByButton = (factor: number) => {
    const cursorMode = readMissionDesignPreferences().zoomAnchor === "cursor";
    const ndc = cursorMode && hasCursorNdc ? cursorNdc : _ndc.set(0, 0);
    const anchor = cursorMode ? resolveZoomAnchor(getLoaded(), camera, ndc, controls.target) : controls.target.clone();
    zoomState.pendingScaleLog = 0;
    applyZoomStep(factor, anchor, camera, controls.target);
    controls.update();
    onRenderNeeded();
  };

  const resetCamera = () => {
    clearMotion();
    camera.up.copy(WORLD_UP);
    camera.position.set(DEFAULT_3D_CAMERA_OFFSET.x, DEFAULT_3D_CAMERA_OFFSET.y, DEFAULT_3D_CAMERA_OFFSET.z);
    controls.target.set(0, 0, 0);
    camera.lookAt(0, 0, 0);
    controls.update();
    onRenderNeeded();
  };

  const topDown = () => {
    clearMotion();
    _ndc.set(0, 0);
    const target = pickSurfaceAtNdc(getLoaded(), camera, _ndc) ?? controls.target.clone();
    const distance = Math.max(camera.position.distanceTo(target), MIN_ORBIT_DISTANCE_M);
    camera.up.copy(WORLD_UP);
    camera.position.set(target.x, target.y - Math.max(distance * 1e-4, 1e-4), target.z + distance);
    controls.target.copy(target);
    camera.lookAt(target);
    controls.update();
    onRenderNeeded();
  };

  const _offset = new THREE.Vector3();
  const getOrientation = (): { heading: number; pitch: number } => {
    _offset.copy(camera.position).sub(controls.target);
    const dist = Math.max(_offset.length(), 1e-6);
    const elev = Math.asin(THREE.MathUtils.clamp(_offset.z / dist, -1, 1));
    const heading = Math.hypot(_offset.x, _offset.y) > 1e-6 ? Math.atan2(-_offset.x, -_offset.y) : 0;
    return { heading, pitch: -elev };
  };

  const snapView = (snap: MissionCubeSnap) => {
    clearMotion();
    const target = controls.target.clone();
    const dist = Math.max(camera.position.distanceTo(target), MIN_ORBIT_DISTANCE_M);
    const current = getOrientation();
    const heading = snap.heading ?? current.heading;
    const pitch = snap.pitch ?? current.pitch;
    const elev = THREE.MathUtils.clamp(-pitch, 0.05, Math.PI / 2);
    camera.up.copy(WORLD_UP);
    if (elev >= Math.PI / 2 - 1e-3) {
      const eps = Math.max(dist * 1e-4, 1e-4);
      camera.position.set(target.x - Math.sin(heading) * eps, target.y - Math.cos(heading) * eps, target.z + dist);
    } else {
      const cosElev = Math.cos(elev);
      camera.position.set(
        target.x - Math.sin(heading) * cosElev * dist,
        target.y - Math.cos(heading) * cosElev * dist,
        target.z + Math.sin(elev) * dist,
      );
    }
    camera.lookAt(target);
    controls.update();
    onRenderNeeded();
  };

  const orbitBy = (dx: number, dy: number) => {
    clearMotion();
    const height = Math.max(domElement.clientHeight, 1);
    const stepTheta = (-2 * Math.PI * dx) / height;
    const stepPhi = (-2 * Math.PI * dy) / height;
    stepCursorOrbit(stepTheta, stepPhi, controls.target, camera, controls.target);
    controls.update();
    onRenderNeeded();
  };

  const dispose = () => {
    domElement.removeEventListener("pointermove", onPointerMove);
    domElement.removeEventListener("pointerdown", onPointerDown);
    domElement.removeEventListener("wheel", onWheel);
    domElement.ownerDocument.removeEventListener("pointermove", onPointerMove);
    domElement.ownerDocument.removeEventListener("pointerup", endOrbitDrag);
    domElement.ownerDocument.removeEventListener("pointercancel", endOrbitDrag);
    window.removeEventListener("keydown", onKeyDown, { capture: true });
    window.removeEventListener("keyup", onKeyUp, { capture: true });
    window.removeEventListener("blur", onBlur);
    window.removeEventListener(MISSION_DESIGN_PREFERENCES_CHANGE_EVENT, syncZoomAnchor);
  };

  return {
    step,
    consumeDragSuppress,
    zoomByButton,
    resetCamera,
    topDown,
    getOrientation,
    snapView,
    orbitBy,
    dispose,
  };
}
