import * as THREE from "three";
import type { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import { rotateQuaternionAroundWorldAxis } from "@/domain/world-ground-align";
import type { AxisName } from "./world-editor-viewport-gizmo-meshes";

export type TranslatePlaneName = "XY" | "XZ" | "YZ";
export type RotateDragState = {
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

export function createPlaneHandleGeometry(name: TranslatePlaneName, size: number, depth: number): THREE.BufferGeometry {
  const geometry = new THREE.BoxGeometry(size, size, depth);
  const rotation = new THREE.Matrix4();
  const offset = 0.79;
  let translation: THREE.Vector3;
  if (name === "XY") translation = new THREE.Vector3(offset, offset, 0);
  else if (name === "XZ") {
    rotation.makeRotationX(Math.PI / 2);
    translation = new THREE.Vector3(offset, 0, offset);
  } else {
    rotation.makeRotationY(Math.PI / 2);
    translation = new THREE.Vector3(0, offset, offset);
  }
  rotation.setPosition(translation);
  geometry.applyMatrix4(rotation);
  return geometry;
}

export function setAxisUnit(axis: AxisName, out: THREE.Vector3) {
  return out.set(axis === "X" ? 1 : 0, axis === "Y" ? 1 : 0, axis === "Z" ? 1 : 0);
}

export function updateLinePoints(line: THREE.Line, a: THREE.Vector3, b: THREE.Vector3) {
  const pos = line.geometry.getAttribute("position") as THREE.BufferAttribute;
  pos.setXYZ(0, a.x, a.y, a.z);
  pos.setXYZ(1, b.x, b.y, b.z);
  pos.needsUpdate = true;
}

export function applyDragRotationStep(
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
  if (controls.space === "world") {
    controls.object.quaternion.copy(
      rotateQuaternionAroundWorldAxis(
        state.startQuat,
        {
          x: state.worldNormal.x,
          y: state.worldNormal.y,
          z: state.worldNormal.z,
        },
        snapped,
      ),
    );
  } else {
    controls.object.quaternion
      .copy(state.startQuat)
      .multiply(tmpQuat.setFromAxisAngle(state.localAxis, snapped))
      .normalize();
  }
}
