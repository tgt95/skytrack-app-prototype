import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { applyUniformScaleToBbox } from "@/domain/world-management";
import type {
  WorldGroundCandidate,
  WorldRevisionParams,
  WorldVec3,
} from "@/domain/world-management";
import type { WorkspaceWorldRecord } from "../database/workspace-resources-store";
import { loadWorldGlbModel } from "../database/world-glb-asset-access";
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
}) {
  const host = useRef<HTMLDivElement>(null);
  const runtime = useRef<ViewRuntime | null>(null);
  const state = useRef<ViewState>({
    params,
    mode,
    step,
    collision,
    scalePoints,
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
    onSpawn,
    onPickPoint,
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
      if (
        current.mode !== "edit" ||
        (current.step !== "spawn" && current.step !== "scale")
      )
        return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.set(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(pointer, camera);
      const screenHit = raycaster.intersectObject(view.loaded, true)[0];
      const clicked = screenHit?.point ?? raycastGround(raycaster);
      if (!clicked) return;
      const point = { x: clicked.x, y: clicked.y, z: clicked.z };
      if (current.step === "scale") {
        current.onPickPoint?.(point);
        return;
      }
      raycaster.set(
        new THREE.Vector3(point.x, point.y, 1000),
        new THREE.Vector3(0, 0, -1),
      );
      const surface = raycaster.intersectObject(view.loaded, true)[0];
      current.onSpawn?.(
        { x: point.x, y: point.y, z: surface?.point.z ?? point.z },
        Boolean(surface),
      );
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
              if (!cancelled)
                setError("World model preview could not be loaded.");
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
  }, [params, mode, step, collision, scalePoints, groundCandidates]);

  return (
    <figure className="m-0 overflow-hidden rounded-(--radius) border border-border bg-[#101820]">
      <div
        ref={host}
        className="h-[min(48vh,440px)] min-h-[300px] w-full"
        aria-label="Interactive world viewport"
      />
      {error ? (
        <figcaption className="px-3 py-2 text-sm text-destructive">
          {error}
        </figcaption>
      ) : (
        <figcaption className="px-3 py-2 text-xs text-muted-foreground">
          Z = 0 grid · X/Y/Z axes · {scaledBbox.x} × {scaledBbox.y} ×{" "}
          {scaledBbox.z} m ·{" "}
          {world.metrics?.triangles.toLocaleString() ?? "Procedural preview"}{" "}
          triangles
        </figcaption>
      )}
    </figure>
  );
}
