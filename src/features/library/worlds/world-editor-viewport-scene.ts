import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { WorldRevisionParams, WorldVec3 } from "@/domain/world-management";
import { worldTransformFromRevision } from "@/domain/world-management";
import { loadWorldGlbModel } from "@/features/library/database/world-glb-asset-access";
import { worldTransformToEnuEulerRad } from "@/shared/world-model-transform";
import { collectObjectRayHits, warmObjectPickingCache } from "./world-editor-viewport-bvh";
import {
  buildGroundAlignOverlay,
  buildGroundIntersectionOverlay,
  createGroundHoverMarker,
  computeWorldBoundingCenter,
} from "./world-editor-viewport-ground-overlay";
import { createOsmBasemapPlanes } from "./world-editor-viewport-basemap";
import type { GroundAlignMode } from "@/domain/world-ground-align";

export type Mode = "detail" | "edit";
export type Step = "overview" | "ground" | "scale" | "location" | "spawn" | "preview";
export type ViewState = {
  params: WorldRevisionParams;
  mode: Mode;
  step: Step;
  collision: boolean;
  scalePoints: WorldVec3[];
  onPickGroundPoint?: (pointLocal: WorldVec3, cameraWorldPos: WorldVec3) => void;
  onDragGroundPoint?: (index: number, pointLocal: WorldVec3) => void;
  groundAlignActive?: boolean;
  groundAlignMode?: GroundAlignMode;
  groundAlignPoints?: WorldVec3[];
  groundAlignFlip?: boolean;
  showGroundIntersection?: boolean;
  hideBasemap?: boolean;
  onSpawn?: (point: WorldVec3, hasCollision: boolean) => void;
  onPickPoint?: (point: WorldVec3) => void;
  onGroundTransform?: (
    transform: Pick<
      WorldRevisionParams,
      "groundOffsetX" | "groundOffsetY" | "groundOffsetZ" | "groundRollDeg" | "groundTiltDeg" | "groundYawDeg"
    >,
  ) => void;
  onLoadedModelChange?: (loaded: THREE.Object3D | null) => void;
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
  gizmoPivot: THREE.Group;
  groundHoverMarker: THREE.Mesh;
  gltfAxisFix: THREE.Group;
  grid: THREE.GridHelper;
  basemapGroup: THREE.Group;
  axesHelper: THREE.AxesHelper;
  overlays: THREE.Group;
  materials: Map<THREE.Material, boolean>;
  materialMaps: Map<THREE.Material, THREE.Texture | null>;
  materialColors: Map<THREE.Material, THREE.Color>;
};

export function createViewportSceneBase(scene: THREE.Scene) {
  scene.add(new THREE.HemisphereLight(0xe8f2ff, 0x303944, 2));
  const key = new THREE.DirectionalLight(0xffffff, 2.3);
  key.position.set(20, -12, 40);
  scene.add(key);
  const grid = new THREE.GridHelper(100, 20, 0x657b8b, 0x344653);
  grid.rotation.x = Math.PI / 2;
  grid.position.z = 0.01;
  scene.add(grid);
  const basemapGroup = new THREE.Group();
  scene.add(basemapGroup);
  const basemapMeshes = createOsmBasemapPlanes(basemapGroup);
  scene.add(createGridCardinalLabels());
  const axesHelper = new THREE.AxesHelper(12);
  scene.add(axesHelper);
  const worldNorthGroup = new THREE.Group();
  const gizmoPivot = new THREE.Group();
  const groundHoverMarker = createGroundHoverMarker();
  scene.add(gizmoPivot, groundHoverMarker);
  const gltfAxisFix = new THREE.Group();
  gltfAxisFix.rotation.set(Math.PI / 2, 0, 0);
  const fallback = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x718b9b }));
  gltfAxisFix.add(fallback);
  worldNorthGroup.add(gltfAxisFix);
  const overlays = new THREE.Group();
  scene.add(worldNorthGroup, overlays);
  return {
    grid,
    basemapGroup,
    basemapMeshes,
    axesHelper,
    worldNorthGroup,
    gizmoPivot,
    groundHoverMarker,
    gltfAxisFix,
    fallback,
    overlays,
  };
}

export function syncView(view: ViewRuntime, current: ViewState) {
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
    const euler = worldTransformToEnuEulerRad(worldTransformFromRevision(params));
    view.worldNorthGroup.rotation.set(euler.x, euler.y, euler.z, euler.order);
    view.worldNorthGroup.position.set(params.groundOffsetX ?? 0, params.groundOffsetY ?? 0, params.groundOffsetZ);
    view.worldNorthGroup.scale.setScalar(Math.max(0.000001, params.scale));
  }
  view.gltfAxisFix.rotation.set(Math.PI / 2, 0, 0);
  view.basemapGroup.visible = step !== "ground" || !current.hideBasemap;
  applyBasemapMode(view, step === "ground" && Boolean(current.hideBasemap));
  view.worldNorthGroup.updateMatrixWorld(true);
  const showTransformGizmo = current.mode === "edit" && step === "ground" && !current.groundAlignActive;
  view.axesHelper.visible = !showTransformGizmo;
  if (showTransformGizmo) {
    view.transform.setSpace("world");
    if (!view.transform.dragging) {
      view.gizmoPivot.position.copy(computeWorldBoundingCenter(view.loaded));
      view.gizmoPivot.quaternion.copy(view.worldNorthGroup.quaternion);
      view.gizmoPivot.scale.set(1, 1, 1);
      view.gizmoPivot.updateMatrixWorld(true);
    }
    if (view.transform.object !== view.gizmoPivot) view.transform.attach(view.gizmoPivot);
  } else {
    view.transform.detach();
  }
  applyCollisionMode(view, collision);
  clearGroup(view.overlays);
  const localOverlays = new THREE.Group();
  view.loaded.matrixWorld.decompose(localOverlays.position, localOverlays.quaternion, localOverlays.scale);
  if (scalePoints.length && step === "scale") addScaleOverlay(localOverlays, scalePoints);
  view.overlays.add(localOverlays);
  if (step === "scale" || step === "overview" || step === "preview") {
    view.loaded.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(view.loaded);
    if (!bounds.isEmpty()) view.overlays.add(new THREE.Box3Helper(bounds, 0xf2c14e));
  }
  if (step === "ground" && current.showGroundIntersection)
    buildGroundIntersectionOverlay(view.loaded, view.overlays, Boolean(current.hideBasemap));
  if (step === "ground" && current.groundAlignActive && current.groundAlignPoints?.length)
    buildGroundAlignOverlay({
      loaded: view.loaded,
      overlays: view.overlays,
      mode: current.groundAlignMode ?? "plane",
      pointsLocal: current.groundAlignPoints,
      flip: Boolean(current.groundAlignFlip),
      cameraWorldPos: view.camera.position,
    });
}

export function captureMaterials(view: ViewRuntime) {
  view.loaded.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    for (const material of asMaterials(mesh.material)) {
      if ("map" in material && !view.materialMaps.has(material)) {
        const map = (material as THREE.Material & { map?: THREE.Texture | null }).map;
        view.materialMaps.set(material, map ?? null);
      }
      if ("color" in material && !view.materialColors.has(material)) {
        const color = (material as THREE.Material & { color?: THREE.Color }).color;
        if (color instanceof THREE.Color) view.materialColors.set(material, color.clone());
      }
      if (!isWireframeMaterial(material)) continue;
      if (!view.materials.has(material)) view.materials.set(material, material.wireframe);
    }
  });
}

function applyBasemapMode(view: ViewRuntime, hide: boolean) {
  const hiddenBaseColor = new THREE.Color(0x0b3b2f);
  view.loaded.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    for (const material of asMaterials(mesh.material)) {
      if (view.materialMaps.has(material)) {
        const sourceMap = view.materialMaps.get(material) ?? null;
        const nextMap = hide ? null : sourceMap;
        const texturedMaterial = material as THREE.Material & { map?: THREE.Texture | null };
        if (texturedMaterial.map !== nextMap) {
          texturedMaterial.map = nextMap;
          material.needsUpdate = true;
        }
      }
      const sourceColor = view.materialColors.get(material);
      const materialColor = (material as THREE.Material & { color?: THREE.Color }).color;
      if (sourceColor && materialColor && !materialColor.equals(hide ? hiddenBaseColor : sourceColor)) {
        materialColor.copy(hide ? hiddenBaseColor : sourceColor);
      }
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

function addScaleOverlay(group: THREE.Group, points: WorldVec3[]) {
  const material = new THREE.MeshStandardMaterial({ color: 0xf2c14e });
  for (const point of points) {
    const marker = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), material.clone());
    // glTF local space is Y-up; +0.35 on Y lifts markers above the surface.
    marker.position.set(point.x, point.y + 0.35, point.z);
    group.add(marker);
  }
  if (points.length > 1) {
    const geometry = new THREE.BufferGeometry().setFromPoints(
      points.slice(0, 2).map((point) => new THREE.Vector3(point.x, point.y + 0.35, point.z)),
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
    ctx.lineWidth = 13;
    ctx.strokeStyle = "rgba(8, 12, 16, 0.96)";
    ctx.strokeText(text, 64, 64);
    ctx.fillStyle = text === "N" ? "#f8fafc" : "#e2e8f0";
    ctx.fillText(text, 64, 64);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.renderOrder = 950;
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

export function computeGroundCenterOffset(view: ViewRuntime): { x: number; y: number } {
  view.worldNorthGroup.updateMatrixWorld(true);
  view.loaded.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(view.loaded);
  if (box.isEmpty()) return { x: 0, y: 0 };
  const center = box.getCenter(new THREE.Vector3());
  return {
    x: Number((view.worldNorthGroup.position.x - center.x).toFixed(2)),
    y: Number((view.worldNorthGroup.position.y - center.y).toFixed(2)),
  };
}

export function centerGroundView(view: ViewRuntime | null, requestRender: () => void) {
  if (!view) return null;
  const offset = computeGroundCenterOffset(view);
  view.controls.target.set(0, 0, 0);
  view.controls.update();
  requestRender();
  return { groundOffsetX: offset.x, groundOffsetY: offset.y };
}

export function collisionAtLocalPoint(view: ViewRuntime, point: WorldVec3) {
  view.loaded.updateMatrixWorld(true);
  const worldPoint = view.loaded.localToWorld(new THREE.Vector3(point.x, point.y, point.z));
  const from = new THREE.Vector3(worldPoint.x, worldPoint.y, worldPoint.z + 1000);
  const direction = new THREE.Vector3(0, 0, -1);
  const hits = collectObjectRayHits(view.loaded, new THREE.Ray(from, direction));
  const clearance = hits.reduce((nearest, hit) => {
    const distance = worldPoint.z - hit.z;
    return distance >= -0.02 ? Math.min(nearest, distance) : nearest;
  }, Number.POSITIVE_INFINITY);
  return clearance <= 0.15;
}

export function mountWorldAssetLoader({
  view,
  glbAssetId,
  getState,
  onReady,
  onError,
}: {
  view: ViewRuntime;
  glbAssetId?: string;
  getState: () => ViewState;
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
      view.gltfAxisFix.remove(view.loaded);
      disposeTree(view.loaded);
    }
    view.fallback.visible = next === view.fallback;
    view.loaded = next;
    if (next !== view.fallback) view.gltfAxisFix.add(next);
    warmObjectPickingCache(next);
    view.materials.clear();
    view.materialMaps.clear();
    view.materialColors.clear();
    captureMaterials(view);
    syncView(view, getState());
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
