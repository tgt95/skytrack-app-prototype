import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { WorldGroundCandidate, WorldRevisionParams, WorldVec3 } from "@/domain/world-management";
import { loadWorldGlbModel } from "@/features/library/database/world-glb-asset-access";
import { collectObjectRayHits, warmObjectPickingCache } from "./world-editor-viewport-bvh";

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
  onGroundTransform?: (
    transform: Pick<
      WorldRevisionParams,
      "groundOffsetX" | "groundOffsetY" | "groundOffsetZ" | "groundRollDeg" | "groundTiltDeg" | "groundYawDeg"
    >,
  ) => void;
};
export type ViewRuntime = {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  controls: import("three/examples/jsm/controls/OrbitControls.js").OrbitControls;
  transform: import("three/examples/jsm/controls/TransformControls.js").TransformControls;
  loaded: THREE.Object3D;
  fallback: THREE.Object3D;
  worldNorthGroup: THREE.Group;
  axesHelper: THREE.AxesHelper;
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
  view.worldNorthGroup.rotation.z = THREE.MathUtils.degToRad(-(params.geo?.northDeg ?? 0));
  if (!view.transform.dragging) {
    view.loaded.rotation.set(
      THREE.MathUtils.degToRad(90 + params.groundTiltDeg),
      THREE.MathUtils.degToRad(params.groundRollDeg ?? 0),
      THREE.MathUtils.degToRad(params.groundYawDeg ?? 0),
    );
    view.loaded.position.set(params.groundOffsetX ?? 0, params.groundOffsetY ?? 0, params.groundOffsetZ);
    view.loaded.scale.setScalar(params.scale);
  }
  view.worldNorthGroup.updateMatrixWorld(true);
  view.axesHelper.visible = !(current.mode === "edit" && step === "ground");
  if (current.mode === "edit" && step === "ground") {
    view.transform.setMode(current.transformMode);
    view.transform.setSpace("local");
    if (view.transform.object !== view.loaded) view.transform.attach(view.loaded);
  } else {
    view.transform.detach();
  }
  applyCollisionMode(view, collision);
  clearGroup(view.overlays);
  const localOverlays = new THREE.Group();
  view.loaded.matrixWorld.decompose(localOverlays.position, localOverlays.quaternion, localOverlays.scale);
  if (candidates.length && step === "ground") addGroundBands(localOverlays, params, candidates);
  if (scalePoints.length && step === "scale") addScaleOverlay(localOverlays, scalePoints);
  view.overlays.add(localOverlays);
  if (step === "scale" || step === "overview" || step === "preview") {
    view.loaded.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(view.loaded);
    if (!bounds.isEmpty()) view.overlays.add(new THREE.Box3Helper(bounds, 0xf2c14e));
  }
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

function makeCardinalSprite(text: string): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, 128, 128);
    ctx.font = "600 54px -apple-system, BlinkMacSystemFont, 'Inter', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.lineWidth = 10;
    ctx.strokeStyle = "rgba(10, 14, 18, 0.9)";
    ctx.strokeText(text, 64, 64);
    ctx.fillStyle = text === "N" ? "#f8fafc" : "#cbd5e1";
    ctx.fillText(text, 64, 64);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(5.5, 5.5, 1);
  return sprite;
}

export function createGridCardinalLabels(): THREE.Group {
  const group = new THREE.Group();
  const entries: readonly [string, number, number][] = [
    ["N", 0, 54.5],
    ["E", 54.5, 0],
    ["S", 0, -54.5],
    ["W", -54.5, 0],
  ];
  for (const [label, x, y] of entries) {
    const sprite = makeCardinalSprite(label);
    sprite.position.set(x, y, 0.25);
    group.add(sprite);
  }
  return group;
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

export function collisionAtLocalPoint(view: ViewRuntime, point: WorldVec3) {
  view.loaded.updateMatrixWorld(true);
  const from = view.loaded.localToWorld(new THREE.Vector3(point.x, point.y, point.z + 1000));
  const to = view.loaded.localToWorld(new THREE.Vector3(point.x, point.y, point.z - 1000));
  const direction = to.sub(from).normalize();
  const hits = collectObjectRayHits(view.loaded, new THREE.Ray(from, direction));
  const clearance = hits.reduce((nearest, hit) => {
    const localHit = view.loaded.worldToLocal(hit.clone());
    const distance = point.z - localHit.z;
    return distance >= -0.02 ? Math.min(nearest, distance) : nearest;
  }, Number.POSITIVE_INFINITY);
  return clearance <= 0.15;
}

export function mountWorldAssetLoader({
  view,
  glbAssetId,
  getState,
  getCandidates,
  onReady,
  onError,
}: {
  view: ViewRuntime;
  glbAssetId?: string;
  getState: () => ViewState;
  getCandidates: () => WorldGroundCandidate[];
  onReady: () => void;
  onError: (message: string) => void;
}): () => void {
  let cancelled = false;
  let objectUrl: string | null = null;
  const replace = (next: THREE.Object3D) => {
    if (cancelled) {
      disposeTree(next);
      return;
    }
    if (view.loaded !== view.fallback) {
      view.worldNorthGroup.remove(view.loaded);
      disposeTree(view.loaded);
    }
    view.fallback.visible = next === view.fallback;
    view.loaded = next;
    if (next !== view.fallback) view.worldNorthGroup.add(next);
    warmObjectPickingCache(next);
    view.materials.clear();
    captureMaterials(view);
    syncView(view, getState(), getCandidates());
    onReady();
  };
  view.fallback.visible = !glbAssetId;
  if (!glbAssetId) {
    replace(view.fallback);
    onError("");
  } else {
    void loadWorldGlbModel(glbAssetId)
      .then((blob) => {
        if (!blob || cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        new GLTFLoader().load(
          objectUrl,
          (gltf) => {
            if (objectUrl) URL.revokeObjectURL(objectUrl);
            objectUrl = null;
            replace(gltf.scene);
            onError("");
          },
          undefined,
          () => {
            if (objectUrl) URL.revokeObjectURL(objectUrl);
            objectUrl = null;
            if (!cancelled) onError("World model preview could not be loaded.");
          },
        );
      })
      .catch(() => {
        if (!cancelled) onError("World model preview could not be loaded.");
      });
  }
  return () => {
    cancelled = true;
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  };
}
