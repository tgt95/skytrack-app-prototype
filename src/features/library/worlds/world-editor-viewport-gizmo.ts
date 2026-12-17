/* world-editor-viewport-gizmo.ts — configures TransformControls to match DJI FlightHub 2 Move & Rotate behavior.
   - Local-space 0.55-size gizmo with DJI X/Y/Z axis palette (#d9263c, #7cc21a, #2fbdb7).
   - Hover/drag on any axis brightens that axis in its own bright glow color + shows a crisp 2.5px long axis line.
   - Rotate drag isolates the active ring, hides its arrow, and renders a start spoke + cursor-tracking guide line
     with true angular ring rotation. */

import * as THREE from "three";
import { Line2 } from "three/examples/jsm/lines/Line2.js";
import { LineGeometry } from "three/examples/jsm/lines/LineGeometry.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { TransformControls, TransformControlsGizmo } from "three/examples/jsm/controls/TransformControls.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const AXIS_NAMES = ["X", "Y", "Z"] as const;
type AxisName = (typeof AXIS_NAMES)[number];

const AXIS_BASE_HEX: Record<AxisName, number> = {
  X: 0xd9263c,
  Y: 0x7cc21a,
  Z: 0x2fbdb7,
};

const WHITE = new THREE.Color(0xffffff);
const AXIS_HOVER_COLOR: Record<AxisName, THREE.Color> = {
  X: new THREE.Color(AXIS_BASE_HEX.X).lerp(WHITE, 0.48),
  Y: new THREE.Color(AXIS_BASE_HEX.Y).lerp(WHITE, 0.48),
  Z: new THREE.Color(AXIS_BASE_HEX.Z).lerp(WHITE, 0.48),
};

const setAxisUnit = (axis: AxisName, out: THREE.Vector3) =>
  out.set(axis === "X" ? 1 : 0, axis === "Y" ? 1 : 0, axis === "Z" ? 1 : 0);

type RotationHandleEntry = {
  name: AxisName;
  handle: THREE.Mesh;
  arrow: THREE.Mesh;
  idleGeometry: THREE.BufferGeometry;
  hoverGeometry: THREE.BufferGeometry;
  ticks: THREE.Mesh;
  baseColor: THREE.Color;
  hoverColor: THREE.Color;
};

type TranslateHandleEntry = {
  name: AxisName;
  mesh: THREE.Mesh;
  baseColor: THREE.Color;
  hoverColor: THREE.Color;
};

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

function createLine(color: number, opacity = 1): THREE.Line {
  const geometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
  const material = new THREE.LineBasicMaterial({
    color,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    transparent: opacity < 1,
    opacity,
  });
  const line = new THREE.Line(geometry, material);
  line.visible = false;
  line.renderOrder = 999;
  line.frustumCulled = false;
  return line;
}

function updateLinePoints(line: THREE.Line, a: THREE.Vector3, b: THREE.Vector3) {
  const pos = line.geometry.getAttribute("position") as THREE.BufferAttribute;
  pos.setXYZ(0, a.x, a.y, a.z);
  pos.setXYZ(1, b.x, b.y, b.z);
  pos.needsUpdate = true;
}

const tmpCross = new THREE.Vector3();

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
  controls.setColors(AXIS_BASE_HEX.X, AXIS_BASE_HEX.Y, AXIS_BASE_HEX.Z, 0xffff00);
  controls.showE = false;
  controls.showXYZE = false;

  const helperRoot = controls.getHelper();
  const gizmo = helperRoot.children.find(
    (child): child is TransformControlsGizmo => child instanceof TransformControlsGizmo,
  );
  if (!gizmo) return () => {};

  const removedTranslateObjects: { parent: THREE.Object3D; child: THREE.Object3D }[] = [];
  const stripNegativeCones = (group: THREE.Object3D | undefined) => {
    if (!group) return;
    for (const child of group.children.slice()) {
      if (child.position.x < -0.1 || child.position.y < -0.1 || child.position.z < -0.1) {
        group.remove(child);
        removedTranslateObjects.push({ parent: group, child });
      }
    }
  };
  stripNegativeCones(gizmo.gizmo.translate);
  stripNegativeCones(gizmo.picker.translate);

  const translateHandles: TranslateHandleEntry[] = [];
  gizmo.gizmo.translate.children.forEach((child) => {
    if (!(child instanceof THREE.Mesh) || !AXIS_NAMES.includes(child.name as AxisName)) return;
    const name = child.name as AxisName;
    translateHandles.push({
      name,
      mesh: child,
      baseColor: new THREE.Color(AXIS_BASE_HEX[name]),
      hoverColor: AXIS_HOVER_COLOR[name],
    });
  });

  const tickMaterial = new THREE.MeshBasicMaterial({
    color: 0xe6e6e6,
    depthTest: false,
    depthWrite: false,
    fog: false,
    toneMapped: false,
    transparent: true,
    opacity: 0.9,
  });

  const axisRotations: Record<AxisName, THREE.Matrix4> = {
    X: new THREE.Matrix4().makeRotationZ(-Math.PI / 2),
    Y: new THREE.Matrix4(),
    Z: new THREE.Matrix4().makeRotationX(Math.PI / 2),
  };
  const ringRotations: Record<AxisName, THREE.Matrix4> = {
    X: new THREE.Matrix4().makeRotationY(Math.PI / 2),
    Y: new THREE.Matrix4().makeRotationX(Math.PI / 2),
    Z: new THREE.Matrix4(),
  };

  const rotationHandles: RotationHandleEntry[] = [];
  gizmo.gizmo.rotate.children.forEach((child) => {
    if (!(child instanceof THREE.Mesh) || !AXIS_NAMES.includes(child.name as AxisName)) return;
    const axisName = child.name as AxisName;
    const axisRotation = axisRotations[axisName];
    const ringRotation = ringRotations[axisName];

    const buildRing = (tube: number) => new THREE.TorusGeometry(0.5, tube, 8, 96).applyMatrix4(ringRotation);
    const shaft = new THREE.CylinderGeometry(0.014, 0.014, 0.62, 8).translate(0, 0.31, 0);
    const head = new THREE.ConeGeometry(0.048, 0.13, 12).translate(0, 0.68, 0);
    const arrowGeometry = mergeGeometries([shaft.applyMatrix4(axisRotation), head.applyMatrix4(axisRotation)]);
    shaft.dispose();
    head.dispose();

    const tickGeometries = Array.from({ length: 24 }, (_, i) =>
      new THREE.BoxGeometry(0.01, 0.09, 0.01)
        .translate(0, 0.645, 0)
        .applyMatrix4(new THREE.Matrix4().makeRotationZ((i / 24) * Math.PI * 2))
        .applyMatrix4(ringRotation),
    );
    const ticksGeometry = mergeGeometries(tickGeometries);
    tickGeometries.forEach((g) => g.dispose());
    if (!arrowGeometry || !ticksGeometry) {
      arrowGeometry?.dispose();
      ticksGeometry?.dispose();
      return;
    }
    const idleGeometry = buildRing(0.012);
    const hoverGeometry = buildRing(0.024);

    const arrow = new THREE.Mesh(arrowGeometry, child.material as THREE.MeshBasicMaterial);
    const ticks = new THREE.Mesh(ticksGeometry, tickMaterial);
    ticks.visible = false;
    child.add(arrow, ticks);

    rotationHandles.push({
      name: axisName,
      handle: child,
      arrow,
      idleGeometry,
      hoverGeometry,
      ticks,
      baseColor: new THREE.Color(AXIS_BASE_HEX[axisName]),
      hoverColor: AXIS_HOVER_COLOR[axisName],
    });
  });

  const guideGroup = new THREE.Group();
  const startLine = createLine(0xf2e879, 0.9);
  const cursorLine = createLine(0xffffff, 0.95);
  const axisLineGeometry = new LineGeometry();
  axisLineGeometry.setPositions([0, 0, -600, 0, 0, 600]);
  const axisLineMaterial = new LineMaterial({
    color: AXIS_HOVER_COLOR.Z.getHex(),
    linewidth: 2.5,
    transparent: true,
    opacity: 0.92,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const axisGuideLine = new Line2(axisLineGeometry, axisLineMaterial);
  axisGuideLine.visible = false;
  axisGuideLine.renderOrder = 998;
  axisGuideLine.frustumCulled = false;

  guideGroup.add(axisGuideLine, startLine, cursorLine);
  helperRoot.add(guideGroup);

  const pointerNdc = new THREE.Vector2();
  const raycaster = new THREE.Raycaster();
  const plane = new THREE.Plane();
  const hitPoint = new THREE.Vector3();
  const tmpVec = new THREE.Vector3();
  const tmpVecB = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const eyeDir = new THREE.Vector3();
  let dragState: RotateDragState | null = null;
  let applyingCircularAngle = false;

  const projectCursorToRingPlane = (worldPos: THREE.Vector3, worldNormal: THREE.Vector3, out: THREE.Vector3) => {
    raycaster.setFromCamera(pointerNdc, controls.camera);
    const dot = Math.abs(raycaster.ray.direction.dot(worldNormal));
    if (dot > 0.12) {
      plane.setFromNormalAndCoplanarPoint(worldNormal, worldPos);
      if (raycaster.ray.intersectPlane(plane, out)) return dot;
    }
    controls.camera.getWorldDirection(eyeDir);
    plane.setFromNormalAndCoplanarPoint(eyeDir, worldPos);
    raycaster.ray.intersectPlane(plane, out);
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
    if (domElement) {
      axisLineMaterial.resolution.set(domElement.clientWidth || 1, domElement.clientHeight || 1);
    }
    axisGuideLine.visible = false;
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
        axisLineGeometry.setPositions([
          tmpVec.x - tmpVecB.x * s,
          tmpVec.y - tmpVecB.y * s,
          tmpVec.z - tmpVecB.z * s,
          tmpVec.x + tmpVecB.x * s,
          tmpVec.y + tmpVecB.y * s,
          tmpVec.z + tmpVecB.z * s,
        ]);
        axisLineMaterial.color.copy(AXIS_HOVER_COLOR[activeAxis]);
        axisGuideLine.visible = true;
      }
    }

    if (!dragState) {
      startLine.visible = false;
      cursorLine.visible = false;
      return;
    }
    const entry = rotationHandles.find((item) => item.name === dragState?.axis);
    const radius = entry ? Math.max(entry.handle.scale.x * 0.5, 0.05) : dragState.ringRadius;
    tmpVec.copy(dragState.worldPos).addScaledVector(dragState.startDir, radius);
    updateLinePoints(startLine, dragState.worldPos, tmpVec);
    updateLinePoints(cursorLine, dragState.worldPos, dragState.curPoint);
    startLine.visible = true;
    cursorLine.visible = true;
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

  const onPointerDown = (event: Event) => {
    updatePointerNdc(event as PointerEvent);
  };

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
    const entry = rotationHandles.find((item) => item.name === axis);
    const ringRadius = entry ? Math.max(entry.handle.scale.x * 0.5, 0.05) : 1;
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
    if (applyingCircularAngle || !dragState || !controls.dragging || controls.mode !== "rotate" || !controls.object) {
      return;
    }
    const dot = projectCursorToRingPlane(dragState.worldPos, dragState.worldNormal, hitPoint);
    dragState.curPoint.copy(hitPoint);
    syncGuideLines();
    applyDragRotationStep(dragState, hitPoint, dot, controls, tmpVec, tmpQuat);
  };

  controls.addEventListener("dragging-changed", onDraggingChanged);
  controls.addEventListener("objectChange", onObjectChange);

  const applyDjiStyle = () => {
    gizmo.helper.rotate.visible = false;
    for (const helperChild of gizmo.helper.translate.children) {
      if (helperChild.name === "X" || helperChild.name === "Y" || helperChild.name === "Z") {
        helperChild.visible = false;
      }
    }
    for (const { name, mesh, baseColor, hoverColor } of translateHandles) {
      const active =
        controls.mode === "translate" &&
        Boolean(controls.axis) &&
        controls.axis !== "XYZ" &&
        (controls.axis === name || controls.axis?.includes(name) === true);
      const material = mesh.material as THREE.MeshBasicMaterial;
      material.color.copy(active ? hoverColor : baseColor);
      material.opacity = 1;
      if (active) mesh.scale.multiplyScalar(1.16);
    }
    const isolatingRotate = controls.mode === "rotate" && controls.dragging && Boolean(controls.axis);
    for (const { name, handle, arrow, idleGeometry, hoverGeometry, ticks, baseColor, hoverColor } of rotationHandles) {
      const active = controls.mode === "rotate" && controls.axis === name;
      handle.visible = !isolatingRotate || active;
      handle.geometry = active ? hoverGeometry : idleGeometry;
      arrow.visible = !isolatingRotate;
      ticks.visible = active;
      const material = handle.material as THREE.MeshBasicMaterial;
      material.color.copy(active ? hoverColor : baseColor);
      material.opacity = 1;
    }
    syncGuideLines();
  };

  const originalUpdateMatrixWorld = gizmo.updateMatrixWorld.bind(gizmo);
  gizmo.updateMatrixWorld = (force?: boolean) => {
    originalUpdateMatrixWorld(force);
    applyDjiStyle();
  };

  return () => {
    gizmo.updateMatrixWorld = originalUpdateMatrixWorld;
    controls.domElement?.removeEventListener("pointerdown", onPointerDown);
    controls.domElement?.removeEventListener("pointermove", onPointerMove);
    controls.removeEventListener("dragging-changed", onDraggingChanged);
    controls.removeEventListener("objectChange", onObjectChange);
    helperRoot.remove(guideGroup);
    axisLineGeometry.dispose();
    axisLineMaterial.dispose();
    startLine.geometry.dispose();
    (startLine.material as THREE.Material).dispose();
    cursorLine.geometry.dispose();
    (cursorLine.material as THREE.Material).dispose();
    for (const { parent, child } of removedTranslateObjects) parent.add(child);
    for (const { handle, arrow, idleGeometry, hoverGeometry, ticks } of rotationHandles) {
      handle.geometry = idleGeometry;
      handle.visible = true;
      handle.remove(arrow, ticks);
      arrow.geometry.dispose();
      ticks.geometry.dispose();
      idleGeometry.dispose();
      hoverGeometry.dispose();
    }
    tickMaterial.dispose();
  };
}
