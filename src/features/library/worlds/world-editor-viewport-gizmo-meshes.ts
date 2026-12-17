/* world-editor-viewport-gizmo-meshes.ts — DJI-styled shaded 3D geometries, outlines, and guide lines for TransformControls. */

import * as THREE from "three";
import { Line2 } from "three/examples/jsm/lines/Line2.js";
import { LineGeometry } from "three/examples/jsm/lines/LineGeometry.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export const AXIS_NAMES = ["X", "Y", "Z"] as const;
export type AxisName = (typeof AXIS_NAMES)[number];

export const AXIS_BASE_HEX: Record<AxisName, number> = {
  X: 0xd9263c,
  Y: 0x7cc21a,
  Z: 0x2fbdb7,
};

const WHITE = new THREE.Color(0xffffff);
export const AXIS_HOVER_COLOR: Record<AxisName, THREE.Color> = {
  X: new THREE.Color(AXIS_BASE_HEX.X).lerp(WHITE, 0.48),
  Y: new THREE.Color(AXIS_BASE_HEX.Y).lerp(WHITE, 0.48),
  Z: new THREE.Color(AXIS_BASE_HEX.Z).lerp(WHITE, 0.48),
};

export const AXIS_ROTATIONS: Record<AxisName, THREE.Matrix4> = {
  X: new THREE.Matrix4().makeRotationZ(-Math.PI / 2),
  Y: new THREE.Matrix4(),
  Z: new THREE.Matrix4().makeRotationX(Math.PI / 2),
};

export const RING_ROTATIONS: Record<AxisName, THREE.Matrix4> = {
  X: new THREE.Matrix4().makeRotationY(Math.PI / 2),
  Y: new THREE.Matrix4().makeRotationX(Math.PI / 2),
  Z: new THREE.Matrix4(),
};

export type DjiHandleMeshSet = {
  name: AxisName;
  mesh: THREE.Mesh;
  outline: THREE.Mesh;
  material: THREE.MeshPhongMaterial;
  idleGeometry: THREE.BufferGeometry;
  hoverGeometry: THREE.BufferGeometry;
  outlineIdleGeometry: THREE.BufferGeometry;
  outlineHoverGeometry: THREE.BufferGeometry;
  baseColor: THREE.Color;
  hoverColor: THREE.Color;
};

export function createShadedGizmoMaterial(colorHex: number): THREE.MeshPhongMaterial {
  return new THREE.MeshPhongMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.55,
    specular: 0xffffff,
    shininess: 50,
    depthTest: false,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
}

export function createOutlineMaterial(): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color: 0x090d12,
    depthTest: false,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
}

export function buildArrowGeometry(
  axisRotation: THREE.Matrix4,
  shaftRadius: number,
  headRadius: number,
  headHeight: number,
  shaftStart = 0,
): THREE.BufferGeometry | null {
  const shaftLength = 0.62 - shaftStart;
  const shaft = new THREE.CylinderGeometry(shaftRadius, shaftRadius, shaftLength, 16).translate(
    0,
    shaftStart + shaftLength / 2,
    0,
  );
  const head = new THREE.ConeGeometry(headRadius, headHeight, 20).translate(0, 0.62 + headHeight / 2 - 0.01, 0);
  const merged = mergeGeometries([shaft.applyMatrix4(axisRotation), head.applyMatrix4(axisRotation)]);
  shaft.dispose();
  head.dispose();
  return merged;
}

export function buildRingGeometry(ringRotation: THREE.Matrix4, tube: number): THREE.BufferGeometry {
  return new THREE.TorusGeometry(0.5, tube, 14, 96).applyMatrix4(ringRotation);
}

export function buildTicksGeometry(ringRotation: THREE.Matrix4): THREE.BufferGeometry | null {
  const parts = Array.from({ length: 24 }, (_, i) =>
    new THREE.BoxGeometry(0.01, 0.09, 0.01)
      .translate(0, 0.645, 0)
      .applyMatrix4(new THREE.Matrix4().makeRotationZ((i / 24) * Math.PI * 2))
      .applyMatrix4(ringRotation),
  );
  const merged = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return merged;
}

export function createArrowPickerMesh(axis: AxisName): THREE.Mesh {
  const geometry = new THREE.CylinderGeometry(0.085, 0.085, 0.74, 8)
    .translate(0, 0.42, 0)
    .applyMatrix4(AXIS_ROTATIONS[axis]);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ visible: false }));
  mesh.name = axis;
  return mesh;
}

export function applyShadedColorState(entry: DjiHandleMeshSet, active: boolean) {
  const target = active ? entry.hoverColor : entry.baseColor;
  entry.material.color.copy(target);
  entry.material.emissive.copy(target);
  entry.material.emissiveIntensity = active ? 0.92 : 0.55;
  entry.mesh.geometry = active ? entry.hoverGeometry : entry.idleGeometry;
  entry.outline.geometry = active ? entry.outlineHoverGeometry : entry.outlineIdleGeometry;
}

export function createSimpleLine(color: number, opacity = 1): THREE.Line {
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
  line.renderOrder = 989;
  line.frustumCulled = false;
  return line;
}

export function createAxisGuideLine(): {
  line: Line2;
  geometry: LineGeometry;
  material: LineMaterial;
} {
  const geometry = new LineGeometry();
  geometry.setPositions([0, 0, -600, 0, 0, 600]);
  const material = new LineMaterial({
    color: AXIS_HOVER_COLOR.Z.getHex(),
    linewidth: 2.5,
    transparent: true,
    opacity: 0.92,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const line = new Line2(geometry, material);
  line.visible = false;
  line.renderOrder = 988;
  line.frustumCulled = false;
  return { line, geometry, material };
}

export type DjiRingMeshSet = DjiHandleMeshSet & {
  ticks: THREE.Mesh;
  originalMaterial: THREE.Material;
  originalGeometry: THREE.BufferGeometry;
};

export function createDjiArrowEntry(axis: AxisName, outlineMaterial: THREE.Material): DjiHandleMeshSet | null {
  const rot = AXIS_ROTATIONS[axis];
  const idleGeometry = buildArrowGeometry(rot, 0.017, 0.052, 0.145);
  const hoverGeometry = buildArrowGeometry(rot, 0.025, 0.068, 0.165);
  const outlineIdleGeometry = buildArrowGeometry(rot, 0.021, 0.058, 0.153, -0.003);
  const outlineHoverGeometry = buildArrowGeometry(rot, 0.029, 0.074, 0.173, -0.004);
  if (!idleGeometry || !hoverGeometry || !outlineIdleGeometry || !outlineHoverGeometry) {
    idleGeometry?.dispose();
    hoverGeometry?.dispose();
    outlineIdleGeometry?.dispose();
    outlineHoverGeometry?.dispose();
    return null;
  }
  const material = createShadedGizmoMaterial(AXIS_BASE_HEX[axis]);
  const mesh = new THREE.Mesh(idleGeometry, material);
  mesh.name = axis;
  mesh.renderOrder = 992;
  const outline = new THREE.Mesh(outlineIdleGeometry, outlineMaterial);
  outline.renderOrder = 990;
  mesh.add(outline);
  return {
    name: axis,
    mesh,
    outline,
    material,
    idleGeometry,
    hoverGeometry,
    outlineIdleGeometry,
    outlineHoverGeometry,
    baseColor: new THREE.Color(AXIS_BASE_HEX[axis]),
    hoverColor: AXIS_HOVER_COLOR[axis],
  };
}

export function configureDjiRingEntry(
  child: THREE.Mesh,
  axisName: AxisName,
  outlineMaterial: THREE.Material,
  tickMaterial: THREE.Material,
): DjiRingMeshSet | null {
  const ringRot = RING_ROTATIONS[axisName];
  const ticksGeometry = buildTicksGeometry(ringRot);
  if (!ticksGeometry) return null;

  const idleGeometry = buildRingGeometry(ringRot, 0.013);
  const hoverGeometry = buildRingGeometry(ringRot, 0.024);
  const outlineIdleGeometry = buildRingGeometry(ringRot, 0.017);
  const outlineHoverGeometry = buildRingGeometry(ringRot, 0.028);

  const originalMaterial = child.material as THREE.Material;
  const originalGeometry = child.geometry;
  const material = createShadedGizmoMaterial(AXIS_BASE_HEX[axisName]);
  child.material = material;
  child.geometry = idleGeometry;
  child.renderOrder = 991;

  const outline = new THREE.Mesh(outlineIdleGeometry, outlineMaterial);
  outline.renderOrder = 990;
  const ticks = new THREE.Mesh(ticksGeometry, tickMaterial);
  ticks.visible = false;
  ticks.renderOrder = 993;
  child.add(outline, ticks);

  return {
    name: axisName,
    mesh: child,
    outline,
    material,
    idleGeometry,
    hoverGeometry,
    outlineIdleGeometry,
    outlineHoverGeometry,
    ticks,
    originalMaterial,
    originalGeometry,
    baseColor: new THREE.Color(AXIS_BASE_HEX[axisName]),
    hoverColor: AXIS_HOVER_COLOR[axisName],
  };
}

export function disposeHandleSet(entry: DjiHandleMeshSet) {
  entry.idleGeometry.dispose();
  entry.hoverGeometry.dispose();
  entry.outlineIdleGeometry.dispose();
  entry.outlineHoverGeometry.dispose();
  entry.material.dispose();
}
