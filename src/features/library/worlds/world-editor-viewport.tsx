import { useEffect, useRef, useState } from "react";
import { CrosshairIcon, MagnifyingGlassMinusIcon, MagnifyingGlassPlusIcon } from "@phosphor-icons/react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import { Toolbar, ToolbarButton, ToolbarSeparator } from "skytrack-ui/toolbar";
import { applyUniformScaleToBbox } from "@/domain/world-management";
import type { WorldGroundCandidate, WorldRevisionParams, WorldVec3 } from "@/domain/world-management";
import type { WorkspaceWorldRecord } from "@/features/library/database/workspace-resources-store";
import { loadWorldGlbModel } from "@/features/library/database/world-glb-asset-access";
import {
  captureMaterials,
  disposeTree,
  syncView,
  type Mode,
  type Step,
  type ViewRuntime,
  type ViewState,
} from "./world-editor-viewport-scene";

const EMPTY_CANDIDATES: WorldGroundCandidate[] = [];

function raycastGround(raycaster: THREE.Raycaster) {
  const point = new THREE.Vector3();
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  return raycaster.ray.intersectPlane(plane, point) ? point : null;
}

function collisionAtLocalPoint(view: ViewRuntime, point: WorldVec3) {
  view.loaded.updateMatrixWorld(true);
  const from = view.loaded.localToWorld(new THREE.Vector3(point.x, point.y, point.z + 1000));
  const to = view.loaded.localToWorld(new THREE.Vector3(point.x, point.y, point.z - 1000));
  const direction = to.sub(from).normalize();
  const raycaster = new THREE.Raycaster(from, direction);
  const hits = raycaster.intersectObject(view.loaded, true);
  const clearance = hits.reduce((nearest, hit) => {
    const localHit = view.loaded.worldToLocal(hit.point.clone());
    const distance = point.z - localHit.z;
    return distance >= -0.02 ? Math.min(nearest, distance) : nearest;
  }, Number.POSITIVE_INFINITY);
  return clearance <= 0.15;
}

export function WorldEditorViewport({
  world,
  params,
  mode = "edit",
  step = "preview",
  collision = false,
  scalePoints = [],
  groundCandidates = EMPTY_CANDIDATES,
  onSpawn,
  onPickPoint,
  onGroundTransform,
  transformMode = "translate",
  fillViewport = false,
}: {
  world: WorkspaceWorldRecord;
  params: WorldRevisionParams;
  mode?: Mode;
  step?: Step;
  collision?: boolean;
  scalePoints?: WorldVec3[];
  groundCandidates?: WorldGroundCandidate[];
  onSpawn?: (point: WorldVec3, hasCollision: boolean) => void;
  onPickPoint?: (point: WorldVec3) => void;
  onGroundTransform?: (transform: Pick<WorldRevisionParams, "groundOffsetX" | "groundOffsetY" | "groundOffsetZ" | "groundRollDeg" | "groundTiltDeg" | "groundYawDeg">) => void;
  transformMode?: "translate" | "rotate";
  fillViewport?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const runtime = useRef<ViewRuntime | null>(null);
  const state = useRef<ViewState>({
    params,
    mode,
    step,
    collision,
    scalePoints,
    transformMode,
    onGroundTransform,
  });
  const candidates = useRef(groundCandidates);
  const [error, setError] = useState("");
  const scaledBbox = applyUniformScaleToBbox(params.bboxM, params.scale);
  state.current = {
    params,
    mode,
    step,
    collision,
    scalePoints,
    transformMode,
    onSpawn,
    onPickPoint,
    onGroundTransform,
  };
  candidates.current = groundCandidates;

  // Renderer lifetime belongs to the viewport, not to editor input changes.
  useEffect(() => {
    const element = host.current;
    if (!element) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#101820");
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 2000);
    camera.up.set(0, 0, 1);
    camera.position.set(32, -42, 34);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    element.appendChild(renderer.domElement);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.target.set(0, 0, 0);
    const transform = new TransformControls(camera, renderer.domElement);
    scene.add(transform.getHelper());
    transform.addEventListener("dragging-changed", (event) => {
      controls.enabled = !event.value;
    });
    transform.addEventListener("mouseUp", () => {
      const current = state.current;
      if (current.mode !== "edit" || current.step !== "ground") return;
      const rotation = view.loaded.rotation;
      current.onGroundTransform?.({
        groundOffsetX: view.loaded.position.x,
        groundOffsetY: view.loaded.position.y,
        groundOffsetZ: view.loaded.position.z,
        groundRollDeg: THREE.MathUtils.radToDeg(rotation.y),
        groundTiltDeg: THREE.MathUtils.radToDeg(rotation.x - Math.PI / 2),
        groundYawDeg: THREE.MathUtils.radToDeg(rotation.z),
      });
    });

    scene.add(new THREE.HemisphereLight(0xe8f2ff, 0x303944, 2));
    const key = new THREE.DirectionalLight(0xffffff, 2.3);
    key.position.set(20, -12, 40);
    scene.add(key);
    const grid = new THREE.GridHelper(100, 20, 0x657b8b, 0x344653);
    grid.rotation.x = Math.PI / 2;
    scene.add(grid);
    scene.add(new THREE.AxesHelper(12));

    const fallback = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ color: 0x718b9b }),
    );
    const overlays = new THREE.Group();
    scene.add(fallback, overlays);
    const view: ViewRuntime = {
      scene,
      camera,
      renderer,
      controls,
      transform,
      loaded: fallback,
      fallback,
      overlays,
      materials: new Map(),
    };
    runtime.current = view;

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const click = (event: MouseEvent) => {
      const current = state.current;
      if (current.mode !== "edit" || (current.step !== "spawn" && current.step !== "scale")) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.set(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(pointer, camera);
      const screenHit = raycaster.intersectObject(view.loaded, true)[0];
      const clicked = screenHit?.point ?? raycastGround(raycaster);
      if (!clicked) return;
      const localPoint = view.loaded.worldToLocal(clicked.clone());
      const point = { x: localPoint.x, y: localPoint.y, z: localPoint.z };
      if (current.step === "scale") {
        if (!screenHit) return;
        current.onPickPoint?.(point);
        return;
      }
      current.onSpawn?.(point, Boolean(screenHit));
    };
    renderer.domElement.addEventListener("click", click);
    const resize = () => {
      const width = element.clientWidth || 640;
      const height = element.clientHeight || 390;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    resize();
    let frame = 0;
    const render = () => {
      controls.update();
      renderer.render(scene, camera);
      frame = requestAnimationFrame(render);
    };
    frame = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      renderer.domElement.removeEventListener("click", click);
      controls.dispose();
      transform.dispose();
      scene.remove(overlays);
      disposeTree(overlays);
      disposeTree(scene);
      renderer.dispose();
      renderer.domElement.remove();
      runtime.current = null;
    };
  }, []);

  // Loading an asset only replaces the model subtree. It never recreates the renderer.
  useEffect(() => {
    const view = runtime.current;
    if (!view) return;
    let cancelled = false;
    let objectUrl: string | null = null;
    const replace = (next: THREE.Object3D) => {
      if (cancelled) {
        disposeTree(next);
        return;
      }
      if (view.loaded !== view.fallback) {
        view.scene.remove(view.loaded);
        disposeTree(view.loaded);
      }
      view.fallback.visible = next === view.fallback;
      view.loaded = next;
      view.scene.add(next);
      view.materials.clear();
      captureMaterials(view);
      syncView(view, state.current, candidates.current);
    };
    view.fallback.visible = !world.glbAssetId;
    if (!world.glbAssetId) {
      replace(view.fallback);
      setError("");
    } else {
      void loadWorldGlbModel(world.glbAssetId)
        .then((blob) => {
          if (!blob || cancelled) return;
          objectUrl = URL.createObjectURL(blob);
          new GLTFLoader().load(
            objectUrl,
            (gltf) => {
              if (objectUrl) URL.revokeObjectURL(objectUrl);
              objectUrl = null;
              replace(gltf.scene);
              setError("");
            },
            undefined,
            () => {
              if (objectUrl) URL.revokeObjectURL(objectUrl);
              objectUrl = null;
              if (!cancelled) setError("World model preview could not be loaded.");
            },
          );
        })
        .catch(() => {
          if (!cancelled) setError("World model preview could not be loaded.");
        });
    }
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [world.glbAssetId]);

  // Param edits and overlays update in place; no WebGL or GLB lifecycle work runs here.
  useEffect(() => {
    const view = runtime.current;
    if (!view) return;
    syncView(view, state.current, groundCandidates);
    if (mode === "edit" && step === "spawn") {
      const current = state.current;
      const hit = collisionAtLocalPoint(view, params.spawnM);
      if (hit !== current.params.spawnHasCollision) current.onSpawn?.(params.spawnM, hit);
    }
  }, [params, mode, step, collision, scalePoints, groundCandidates, transformMode]);

  const zoom = (factor: number) => {
    const view = runtime.current;
    if (!view) return;
    view.camera.position.copy(view.controls.target.clone().add(view.camera.position.clone().sub(view.controls.target).multiplyScalar(factor)));
    view.controls.update();
  };
  const resetCamera = () => {
    const view = runtime.current;
    if (!view) return;
    view.camera.up.set(0, 0, 1);
    view.camera.position.set(32, -42, 34);
    view.controls.target.set(0, 0, 0);
    view.camera.lookAt(0, 0, 0);
    view.controls.update();
  };
  const topDown = () => {
    const view = runtime.current;
    if (!view) return;
    const target = view.controls.target.clone();
    const distance = view.camera.position.distanceTo(target);
    view.camera.up.set(0, 1, 0);
    view.camera.position.set(target.x, target.y, target.z + distance);
    view.camera.lookAt(target);
    view.controls.update();
  };

  return (
    <figure className={`relative m-0 flex min-h-0 flex-col overflow-hidden rounded-(--radius) border border-border bg-background ${fillViewport ? "h-full" : ""}`}>
      <Toolbar orientation="vertical" aria-label="World viewport controls" className="absolute right-3 top-3 z-10">
        <ToolbarButton type="button" size="icon" aria-label="Zoom in" title="Zoom in" onClick={() => zoom(0.82)}>
          <MagnifyingGlassPlusIcon aria-hidden="true" />
        </ToolbarButton>
        <ToolbarButton type="button" size="icon" aria-label="Zoom out" title="Zoom out" onClick={() => zoom(1.22)}>
          <MagnifyingGlassMinusIcon aria-hidden="true" />
        </ToolbarButton>
        <ToolbarSeparator />
        <ToolbarButton type="button" size="icon" aria-label="Reset view" title="Reset view" onClick={resetCamera}>
          <CrosshairIcon aria-hidden="true" />
        </ToolbarButton>
        <ToolbarButton type="button" size="sm" aria-label="Top-down view" title="Top-down view" onClick={topDown}>
          2D
        </ToolbarButton>
      </Toolbar>
      <div
        ref={host}
        className={`w-full ${fillViewport ? "min-h-[360px] flex-1" : "h-[min(48vh,440px)] min-h-[300px]"}`}
        aria-label="Interactive world viewport"
      />
      {error ? (
        <figcaption className="px-3 py-2 text-sm text-destructive">{error}</figcaption>
      ) : (
        <figcaption className="px-3 py-2 text-xs text-muted-foreground">
          Z = 0 grid · X/Y/Z axes · {scaledBbox.x} × {scaledBbox.y} × {scaledBbox.z} m ·{" "}
          {world.metrics?.triangles.toLocaleString() ?? "Procedural preview"} triangles
        </figcaption>
      )}
    </figure>
  );
}
