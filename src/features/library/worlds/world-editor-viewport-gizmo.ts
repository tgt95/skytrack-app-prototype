/* world-editor-viewport-gizmo.ts — unified DJI-style Move & Rotate gizmo with shaded 3D handles.
   - Arrows (X/Y/Z) translate along their axis; Rings (X/Y/Z) rotate around their axis in one unified gizmo.
   - Hovering an arrow highlights only that arrow + axis line; hovering a ring highlights only that ring + ticks + axis line.
   - Rotate drag isolates the active ring and renders start/cursor spokes with circular angle tracking. */

import * as THREE from "three";
import { TransformControls, TransformControlsGizmo } from "three/examples/jsm/controls/TransformControls.js";
import {
  AXIS_HOVER_COLOR,
  AXIS_NAMES,
  RING_ROTATIONS,
  applyShadedColorState,
  buildRingGeometry,
  configureDjiRingEntry,
  createArrowPickerMesh,
  createAxisGuideLine,
  createDjiArrowEntry,
  createOutlineMaterial,
  createSimpleLine,
  disposeHandleSet,
  type AxisName,
  type DjiHandleMeshSet,
  type DjiRingMeshSet,
} from "./world-editor-viewport-gizmo-meshes";

type GizmoRuntime = TransformControlsGizmo & { mode: "translate" | "rotate" | "scale"; axis: string | null };
type RotateDragState = {
  axis: AxisName;
  worldPos: THREE.Vector3;
  worldNormal: THREE.Vector3;
  localAxis: THREE.Vector3;
  startQuat: THREE.Quaternion;
  startDir: THREE.Vector3;
  curPoint: THREE.Vector3;
  ringRadius: number;
};

const tmpCross = new THREE.Vector3();
const setAxisUnit = (axis: AxisName, out: THREE.Vector3) =>
  out.set(axis === "X" ? 1 : 0, axis === "Y" ? 1 : 0, axis === "Z" ? 1 : 0);

function updateLinePoints(line: THREE.Line, a: THREE.Vector3, b: THREE.Vector3) {
  const pos = line.geometry.getAttribute("position") as THREE.BufferAttribute;
  pos.setXYZ(0, a.x, a.y, a.z);
  pos.setXYZ(1, b.x, b.y, b.z);
  pos.needsUpdate = true;
}

function applyDragRotationStep(
  state: RotateDragState,
  hit: THREE.Vector3,
  dot: number,
  controls: TransformControls,
  tmpVec: THREE.Vector3,
  tmpQuat: THREE.Quaternion,
) {
  if (dot <= 0.22 || !controls.object) return;
  tmpVec.copy(hit).sub(state.worldPos);
  if (tmpVec.lengthSq() <= 1e-6) return;
  tmpVec.normalize();
  const crossDot = tmpCross.crossVectors(state.startDir, tmpVec).dot(state.worldNormal);
  const angle = Math.atan2(crossDot, THREE.MathUtils.clamp(state.startDir.dot(tmpVec), -1, 1));
  const snapped = controls.rotationSnap ? Math.round(angle / controls.rotationSnap) * controls.rotationSnap : angle;
  controls.object.quaternion
    .copy(state.startQuat)
    .multiply(tmpQuat.setFromAxisAngle(state.localAxis, snapped))
    .normalize();
}

export function installDjiGizmoBehavior(controls: TransformControls, onRenderNeeded?: () => void): () => void {
  controls.setSpace("local");
  controls.setSize(0.55);
  controls.showE = false;
  controls.showXYZE = false;

  const helperRoot = controls.getHelper();
  const gizmo = helperRoot.children.find(
    (child): child is TransformControlsGizmo => child instanceof TransformControlsGizmo,
  );
  if (!gizmo) return () => {};

  const outlineMaterial = createOutlineMaterial();
  const tickMaterial = new THREE.MeshBasicMaterial({
    color: 0xe6e6e6,
    depthTest: false,
    depthWrite: false,
    fog: false,
    toneMapped: false,
    transparent: true,
    opacity: 0.9,
  });

  const savedTranslateChildren = gizmo.gizmo.translate.children.slice();
  const savedTranslatePickers = gizmo.picker.translate.children.slice();
  const savedRotatePickers: { mesh: THREE.Mesh; geometry: THREE.BufferGeometry }[] = [];

  gizmo.gizmo.translate.clear();
  gizmo.picker.translate.clear();

  const arrowEntries: DjiHandleMeshSet[] = [];
  const translatePickerMeshes: THREE.Mesh[] = [];
  for (const axis of AXIS_NAMES) {
    const entry = createDjiArrowEntry(axis, outlineMaterial);
    if (!entry) continue;
    gizmo.gizmo.translate.add(entry.mesh);
    arrowEntries.push(entry);

    const picker = createArrowPickerMesh(axis);
    translatePickerMeshes.push(picker);
    gizmo.picker.translate.add(picker);
  }

  const ringEntries: DjiRingMeshSet[] = [];
  gizmo.gizmo.rotate.children.forEach((child) => {
    if (!(child instanceof THREE.Mesh) || !AXIS_NAMES.includes(child.name as AxisName)) return;
    const entry = configureDjiRingEntry(child, child.name as AxisName, outlineMaterial, tickMaterial);
    if (entry) ringEntries.push(entry);
  });

  const rotatePickerMeshes: THREE.Mesh[] = [];
  gizmo.picker.rotate.children.forEach((child) => {
    if (!(child instanceof THREE.Mesh) || !AXIS_NAMES.includes(child.name as AxisName)) return;
    savedRotatePickers.push({ mesh: child, geometry: child.geometry });
    child.geometry = buildRingGeometry(RING_ROTATIONS[child.name as AxisName], 0.058);
    rotatePickerMeshes.push(child);
  });

  const guideGroup = new THREE.Group();
  const startLine = createSimpleLine(0xf2e879, 0.9);
  const cursorLine = createSimpleLine(0xffffff, 0.95);
  const axisGuide = createAxisGuideLine();
  guideGroup.add(axisGuide.line, startLine, cursorLine);
  helperRoot.add(guideGroup);

  const hoverRaycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  const plane = new THREE.Plane();
  const hitPoint = new THREE.Vector3();
  const tmpVec = new THREE.Vector3();
  const tmpVecB = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const eyeDir = new THREE.Vector3();
  let dragState: RotateDragState | null = null;
  let applyingCircularAngle = false;

  const projectCursorToRingPlane = (worldPos: THREE.Vector3, worldNormal: THREE.Vector3, out: THREE.Vector3) => {
    hoverRaycaster.setFromCamera(pointerNdc, controls.camera);
    const dot = Math.abs(hoverRaycaster.ray.direction.dot(worldNormal));
    if (dot > 0.12) {
      plane.setFromNormalAndCoplanarPoint(worldNormal, worldPos);
      if (hoverRaycaster.ray.intersectPlane(plane, out)) return dot;
    }
    controls.camera.getWorldDirection(eyeDir);
    plane.setFromNormalAndCoplanarPoint(eyeDir, worldPos);
    hoverRaycaster.ray.intersectPlane(plane, out);
    return dot;
  };

  const updatePointerNdc = (event: PointerEvent) => {
    const domElement = controls.domElement;
    if (!domElement) return;
    const rect = domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    pointerNdc.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
  };

  const syncGuideLines = () => {
    const domElement = controls.domElement;
    if (domElement) axisGuide.material.resolution.set(domElement.clientWidth || 1, domElement.clientHeight || 1);

    axisGuide.line.visible = false;
    const activeAxis = AXIS_NAMES.includes(controls.axis as AxisName) ? (controls.axis as AxisName) : null;
    if (activeAxis && controls.object && (controls.mode === "rotate" || controls.mode === "translate")) {
      controls.object.getWorldPosition(tmpVec);
      controls.object.getWorldQuaternion(tmpQuat);
      setAxisUnit(activeAxis, tmpVecB);
      if (controls.space === "local") tmpVecB.applyQuaternion(tmpQuat);
      tmpVecB.normalize();
      controls.camera.getWorldPosition(eyeDir).sub(tmpVec).normalize();
      if (Math.abs(tmpVecB.dot(eyeDir)) <= 0.9) {
        const s = 600;
        axisGuide.geometry.setPositions([
          tmpVec.x - tmpVecB.x * s,
          tmpVec.y - tmpVecB.y * s,
          tmpVec.z - tmpVecB.z * s,
          tmpVec.x + tmpVecB.x * s,
          tmpVec.y + tmpVecB.y * s,
          tmpVec.z + tmpVecB.z * s,
        ]);
        axisGuide.material.color.copy(AXIS_HOVER_COLOR[activeAxis]);
        axisGuide.line.visible = true;
      }
    }

    if (!dragState) {
      startLine.visible = false;
      cursorLine.visible = false;
      return;
    }
    const entry = ringEntries.find((item) => item.name === dragState?.axis);
    const radius = entry ? Math.max(entry.mesh.scale.x * 0.5, 0.05) : dragState.ringRadius;
    tmpVec.copy(dragState.worldPos).addScaledVector(dragState.startDir, radius);
    updateLinePoints(startLine, dragState.worldPos, tmpVec);
    updateLinePoints(cursorLine, dragState.worldPos, dragState.curPoint);
    startLine.visible = true;
    cursorLine.visible = true;
  };

  const originalPointerHover = controls.pointerHover.bind(controls);
  controls.pointerHover = (pointer: Parameters<TransformControls["pointerHover"]>[0]) => {
    if (!controls.object || controls.dragging) return;
    if (pointer !== null) hoverRaycaster.setFromCamera(pointer as unknown as THREE.Vector2, controls.camera);
    const translateHit = hoverRaycaster.intersectObjects(translatePickerMeshes, false).find((h) => h.object.visible);
    const rotateHit = hoverRaycaster.intersectObjects(rotatePickerMeshes, false).find((h) => h.object.visible);

    let nextMode: "translate" | "rotate" = controls.mode === "rotate" ? "rotate" : "translate";
    let nextAxis: AxisName | null = null;
    if (translateHit && (!rotateHit || translateHit.distance <= rotateHit.distance + 0.02)) {
      nextMode = "translate";
      nextAxis = translateHit.object.name as AxisName;
    } else if (rotateHit) {
      nextMode = "rotate";
      nextAxis = rotateHit.object.name as AxisName;
    }

    const changed = controls.mode !== nextMode || controls.axis !== nextAxis;
    if (controls.mode !== nextMode) controls.mode = nextMode;
    if (controls.axis !== nextAxis) controls.axis = nextAxis;
    if (controls.domElement) controls.domElement.style.cursor = nextAxis ? "pointer" : "";
    if (changed) helperRoot.updateMatrixWorld(true);
  };

  const onPointerMove = (event: Event) => {
    updatePointerNdc(event as PointerEvent);
    if (!dragState || !controls.dragging || controls.mode !== "rotate") return;
    const dot = projectCursorToRingPlane(dragState.worldPos, dragState.worldNormal, hitPoint);
    dragState.curPoint.copy(hitPoint);
    syncGuideLines();
    applyingCircularAngle = true;
    applyDragRotationStep(dragState, hitPoint, dot, controls, tmpVec, tmpQuat);
    applyingCircularAngle = false;
    onRenderNeeded?.();
  };

  const onPointerDown = (event: Event) => updatePointerNdc(event as PointerEvent);
  controls.domElement?.addEventListener("pointerdown", onPointerDown);
  controls.domElement?.addEventListener("pointermove", onPointerMove);

  const onDraggingChanged = (event: { value: unknown }) => {
    const dragging = Boolean(event.value);
    if (
      !dragging ||
      controls.mode !== "rotate" ||
      !AXIS_NAMES.includes(controls.axis as AxisName) ||
      !controls.object
    ) {
      dragState = null;
      syncGuideLines();
      return;
    }
    const axis = controls.axis as AxisName;
    const localAxis = setAxisUnit(axis, new THREE.Vector3());
    const worldPos = controls.object.getWorldPosition(new THREE.Vector3());
    const worldQuat = controls.object.getWorldQuaternion(new THREE.Quaternion());
    const worldNormal = localAxis
      .clone()
      .applyQuaternion(controls.space === "local" ? worldQuat : new THREE.Quaternion())
      .normalize();
    const entry = ringEntries.find((item) => item.name === axis);
    const ringRadius = entry ? Math.max(entry.mesh.scale.x * 0.5, 0.05) : 1;
    projectCursorToRingPlane(worldPos, worldNormal, hitPoint);
    const startDir = hitPoint.clone().sub(worldPos);
    if (startDir.lengthSq() < 1e-6) startDir.set(axis === "X" ? 0 : 1, axis === "X" ? 1 : 0, 0);
    dragState = {
      axis,
      worldPos,
      worldNormal,
      localAxis,
      startQuat: controls.object.quaternion.clone(),
      startDir: startDir.normalize(),
      curPoint: hitPoint.clone(),
      ringRadius,
    };
    syncGuideLines();
  };

  const onObjectChange = () => {
    if (applyingCircularAngle || !dragState || !controls.dragging || controls.mode !== "rotate" || !controls.object)
      return;
    const dot = projectCursorToRingPlane(dragState.worldPos, dragState.worldNormal, hitPoint);
    dragState.curPoint.copy(hitPoint);
    syncGuideLines();
    applyDragRotationStep(dragState, hitPoint, dot, controls, tmpVec, tmpQuat);
  };

  controls.addEventListener("dragging-changed", onDraggingChanged);
  controls.addEventListener("objectChange", onObjectChange);

  const applyDjiStyle = () => {
    gizmo.helper.rotate.visible = false;
    gizmo.helper.translate.visible = false;
    const activeAxis = AXIS_NAMES.includes(controls.axis as AxisName) ? (controls.axis as AxisName) : null;
    const isMoveActive = controls.mode === "translate" && activeAxis !== null;
    const isRotateActive = controls.mode === "rotate" && activeAxis !== null;
    const isolatingRotate = controls.dragging && isRotateActive;

    gizmo.gizmo.translate.visible = !isolatingRotate;
    gizmo.gizmo.rotate.visible = true;

    for (const entry of arrowEntries) {
      applyShadedColorState(entry, isMoveActive && activeAxis === entry.name);
    }
    for (const entry of ringEntries) {
      const active = isRotateActive && activeAxis === entry.name;
      entry.mesh.visible = !isolatingRotate || active;
      entry.ticks.visible = active;
      applyShadedColorState(entry, active);
    }
    syncGuideLines();
  };

  const gizmoState = gizmo as unknown as GizmoRuntime;
  const originalUpdateMatrixWorld = gizmo.updateMatrixWorld.bind(gizmo);
  gizmo.updateMatrixWorld = (force?: boolean) => {
    const savedMode = gizmoState.mode;
    const savedAxis = gizmoState.axis;
    gizmoState.mode = "translate";
    gizmoState.axis = savedMode === "translate" ? savedAxis : null;
    originalUpdateMatrixWorld(force);
    gizmoState.mode = "rotate";
    gizmoState.axis = savedMode === "rotate" ? savedAxis : null;
    originalUpdateMatrixWorld(force);
    gizmoState.mode = savedMode;
    gizmoState.axis = savedAxis;
    applyDjiStyle();
  };

  return () => {
    controls.pointerHover = originalPointerHover;
    gizmo.updateMatrixWorld = originalUpdateMatrixWorld;
    if (controls.domElement) controls.domElement.style.cursor = "";
    controls.domElement?.removeEventListener("pointerdown", onPointerDown);
    controls.domElement?.removeEventListener("pointermove", onPointerMove);
    controls.removeEventListener("dragging-changed", onDraggingChanged);
    controls.removeEventListener("objectChange", onObjectChange);
    helperRoot.remove(guideGroup);
    axisGuide.geometry.dispose();
    axisGuide.material.dispose();
    startLine.geometry.dispose();
    (startLine.material as THREE.Material).dispose();
    cursorLine.geometry.dispose();
    (cursorLine.material as THREE.Material).dispose();
    gizmo.gizmo.translate.clear();
    savedTranslateChildren.forEach((child) => gizmo.gizmo.translate.add(child));
    gizmo.picker.translate.clear();
    savedTranslatePickers.forEach((child) => gizmo.picker.translate.add(child));
    translatePickerMeshes.forEach((m) => {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    });
    arrowEntries.forEach(disposeHandleSet);
    savedRotatePickers.forEach(({ mesh, geometry }) => {
      mesh.geometry.dispose();
      mesh.geometry = geometry;
    });
    ringEntries.forEach((entry) => {
      entry.mesh.visible = true;
      entry.mesh.material = entry.originalMaterial;
      entry.mesh.geometry = entry.originalGeometry;
      entry.mesh.remove(entry.outline, entry.ticks);
      entry.ticks.geometry.dispose();
      disposeHandleSet(entry);
    });
    outlineMaterial.dispose();
    tickMaterial.dispose();
  };
}
