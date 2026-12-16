import * as THREE from "three";
import type { WorldGroundCandidate, WorldRevisionParams, WorldVec3 } from "@/domain/world-management";

export type Mode = "detail" | "edit";
export type Step = "overview" | "ground" | "scale" | "location" | "spawn" | "preview";
export type ViewState = {
  params: WorldRevisionParams;
  mode: Mode;
  step: Step;
  collision: boolean;
  scalePoints: WorldVec3[];
  transformMode: "translate" | "rotate";
  onSpawn?: (point: WorldVec3, hasCollision: boolean) => void;
  onPickPoint?: (point: WorldVec3) => void;
  onGroundTransform?: (transform: Pick<WorldRevisionParams, "groundOffsetX" | "groundOffsetY" | "groundOffsetZ" | "groundRollDeg" | "groundTiltDeg" | "groundYawDeg">) => void;
};
export type ViewRuntime = {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  controls: import("three/examples/jsm/controls/OrbitControls.js").OrbitControls;
  transform: import("three/examples/jsm/controls/TransformControls.js").TransformControls;
  loaded: THREE.Object3D;
  fallback: THREE.Object3D;
  overlays: THREE.Group;
  materials: Map<THREE.Material, boolean>;
};

export function syncView(view: ViewRuntime, current: ViewState, candidates: WorldGroundCandidate[]) {
  const { params, step, scalePoints, collision } = current;
  if (view.loaded === view.fallback) {
    const mesh = view.fallback as THREE.Mesh;
    mesh.geometry.dispose();
    mesh.geometry = new THREE.BoxGeometry(
      Math.max(1, params.bboxM.x),
      Math.max(1, params.bboxM.y),
      Math.max(1, params.bboxM.z),
    );
  }
  if (!view.transform.dragging) {
    view.loaded.rotation.set(
      THREE.MathUtils.degToRad(90 + params.groundTiltDeg),
      THREE.MathUtils.degToRad(params.groundRollDeg ?? 0),
      THREE.MathUtils.degToRad(params.groundYawDeg ?? 0),
    );
    view.loaded.position.set(params.groundOffsetX ?? 0, params.groundOffsetY ?? 0, params.groundOffsetZ);
    view.loaded.scale.setScalar(params.scale);
  }
  if (current.mode === "edit" && step === "ground") {
    view.transform.setMode(current.transformMode);
    view.transform.setSpace("world");
    if (view.transform.object !== view.loaded) view.transform.attach(view.loaded);
  } else {
    view.transform.detach();
  }
  applyCollisionMode(view, collision);
  clearGroup(view.overlays);
  const localOverlays = new THREE.Group();
  localOverlays.position.copy(view.loaded.position);
  localOverlays.rotation.copy(view.loaded.rotation);
  localOverlays.scale.copy(view.loaded.scale);
  if (candidates.length && step === "ground") addGroundBands(localOverlays, params, candidates);
  if (scalePoints.length && step === "scale") addScaleOverlay(localOverlays, scalePoints);
  if (step === "spawn" || step === "overview" || step === "preview") addDroneSilhouette(localOverlays, params.spawnM);
  view.overlays.add(localOverlays);
  if (step === "scale" || step === "overview" || step === "preview") {
    view.loaded.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(view.loaded);
    if (!bounds.isEmpty()) view.overlays.add(new THREE.Box3Helper(bounds, 0xf2c14e));
  }
  if (step === "location") addNorthArrow(view.overlays, params.geo?.northDeg ?? 0);
}

export function captureMaterials(view: ViewRuntime) {
  view.loaded.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    for (const material of asMaterials(mesh.material)) {
      if (!isWireframeMaterial(material)) continue;
      if (!view.materials.has(material)) view.materials.set(material, material.wireframe);
    }
  });
}

function applyCollisionMode(view: ViewRuntime, collision: boolean) {
  view.loaded.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    for (const material of asMaterials(mesh.material)) {
      if (!isWireframeMaterial(material)) continue;
      if (!view.materials.has(material)) view.materials.set(material, material.wireframe);
      material.wireframe = collision || view.materials.get(material) === true;
      material.needsUpdate = true;
    }
  });
}

function asMaterials(material: THREE.Material | THREE.Material[]) {
  return Array.isArray(material) ? material : [material];
}

function clearGroup(group: THREE.Group) {
  for (const child of group.children.slice()) {
    group.remove(child);
    disposeTree(child);
  }
}

function addGroundBands(group: THREE.Group, params: WorldRevisionParams, candidates: WorldGroundCandidate[]) {
  for (const candidate of candidates) {
    const material = new THREE.MeshBasicMaterial({
      color: candidate.id === params.selectedCandidateId ? 0x42d9ae : 0x6c94a7,
      transparent: true,
      opacity: candidate.id === params.selectedCandidateId ? 0.3 : 0.12,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(Math.max(params.bboxM.x, 2), Math.max(params.bboxM.y, 2)),
      material,
    );
    plane.position.set(0, 0, candidate.offsetZ);
    group.add(plane);
  }
}

function addScaleOverlay(group: THREE.Group, points: WorldVec3[]) {
  const material = new THREE.MeshStandardMaterial({ color: 0xf2c14e });
  for (const point of points) {
    const marker = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), material.clone());
    marker.position.set(point.x, point.y, point.z + 0.35);
    group.add(marker);
  }
  if (points.length > 1) {
    const geometry = new THREE.BufferGeometry().setFromPoints(
      points.slice(0, 2).map((point) => new THREE.Vector3(point.x, point.y, point.z + 0.35)),
    );
    group.add(new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: 0xf2c14e, linewidth: 2 })));
  }
  material.dispose();
}

function addNorthArrow(group: THREE.Group, northDeg: number) {
  const radius = 10;
  const sector = new THREE.Shape();
  sector.moveTo(0, 0);
  sector.lineTo(0, radius);
  const steps = Math.max(4, Math.ceil(Math.abs(northDeg) / 4));
  for (let index = 1; index <= steps; index += 1) {
    const angle = THREE.MathUtils.degToRad((northDeg * index) / steps);
    sector.lineTo(Math.sin(angle) * radius, Math.cos(angle) * radius);
  }
  sector.closePath();
  const wedge = new THREE.Mesh(
    new THREE.ShapeGeometry(sector),
    new THREE.MeshBasicMaterial({ color: 0xef6461, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false }),
  );
  wedge.position.z = 0.08;
  group.add(wedge);
  const arrow = new THREE.ArrowHelper(
    new THREE.Vector3(Math.sin(THREE.MathUtils.degToRad(northDeg)), Math.cos(THREE.MathUtils.degToRad(northDeg)), 0),
    new THREE.Vector3(0, 0, 0.15),
    12,
    0xef6461,
    2,
    1,
  );
  group.add(arrow);
}

function addDroneSilhouette(group: THREE.Group, spawn: WorldVec3) {
  const drone = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: 0xe6e2ff });
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.1, 0.35), dark);
  drone.add(body);
  for (const [x, y] of [
    [-2, -1.5],
    [2, -1.5],
    [-2, 1.5],
    [2, 1.5],
  ] satisfies [number, number][]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.7, 8), dark);
    arm.position.set(x * 0.45, y * 0.45, 0);
    arm.rotation.z = -Math.atan2(y, x);
    drone.add(arm);
    const rotor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.72, 0.72, 0.08, 18),
      new THREE.MeshBasicMaterial({ color: 0x7c5cff, wireframe: true }),
    );
    rotor.position.set(x, y, 0.16);
    drone.add(rotor);
  }
  drone.position.set(spawn.x, spawn.y, spawn.z + 2);
  group.add(drone);
}

export function disposeTree(root: THREE.Object3D) {
  root.traverse((node) => {
    const renderable = node as THREE.Object3D & {
      geometry?: { dispose?: () => void };
      material?: THREE.Material | THREE.Material[];
    };
    renderable.geometry?.dispose?.();
    if (!renderable.material) return;
    for (const material of asMaterials(renderable.material)) {
      for (const value of Object.values(material)) {
        const texture = value as THREE.Texture;
        if (texture?.isTexture) texture.dispose();
      }
      material.dispose();
    }
  });
}

function isWireframeMaterial(material: THREE.Material): material is THREE.Material & { wireframe: boolean } {
  return "wireframe" in material && typeof material.wireframe === "boolean";
}
