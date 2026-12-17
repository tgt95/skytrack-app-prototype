import { useEffect, useRef, useState, type MutableRefObject } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import type { MissionBasemapStyle } from "@/features/scene/basemaps";
import type { WorldRevisionParams, WorldVec3 } from "@/domain/world-management";
import type { WorkspaceWorldRecord } from "@/features/library/database/workspace-resources-store";
import {
  collisionAtLocalPoint,
  computeGroundCenterOffset,
  createGridCardinalLabels,
  disposeTree,
  mountWorldAssetLoader,
  syncView,
  type Mode,
  type Step,
  type ViewRuntime,
  type ViewState,
} from "./world-editor-viewport-scene";
import { pickObjectSurface } from "./world-editor-viewport-bvh";
import {
  computeViewportScaleReading,
  MIN_ORBIT_DISTANCE_M,
  projectLocalPointToViewport,
  raycastGround,
  type ViewportScaleReading,
} from "./world-editor-viewport-camera";
import { installDjiGizmoBehavior } from "./world-editor-viewport-gizmo";
import { type BasemapTierMeshes, createOsmBasemapPlanes, mountOsmBasemapPlane } from "./world-editor-viewport-basemap";
import { installViewportNavigation, type ViewportNavigationController } from "./world-editor-viewport-navigation";
import { WorldEditorViewportOverlays } from "./world-editor-viewport-overlays";
import { useMeasurementSystem } from "@/shared/measurement-units";

export function WorldEditorViewport({
  world,
  params,
  mode = "edit",
  step = "preview",
  collision = false,
  scalePoints = [],
  appliedBasemapGeo = null,
  basemapStyle = "basic",
  onBasemapStyleChange,
  onSpawn,
  onPickPoint,
  onGroundTransform,
  centerGroundRef,
  fillViewport = false,
}: {
  world: WorkspaceWorldRecord;
  params: WorldRevisionParams;
  mode?: Mode;
  step?: Step;
  collision?: boolean;
  scalePoints?: WorldVec3[];
  appliedBasemapGeo?: { lat: number; lon: number } | null;
  basemapStyle?: MissionBasemapStyle;
  onBasemapStyleChange?: (style: MissionBasemapStyle) => void;
  onSpawn?: (point: WorldVec3, hasCollision: boolean) => void;
  onPickPoint?: (point: WorldVec3) => void;
  onGroundTransform?: (
    transform: Pick<
      WorldRevisionParams,
      "groundOffsetX" | "groundOffsetY" | "groundOffsetZ" | "groundRollDeg" | "groundTiltDeg" | "groundYawDeg"
    >,
  ) => void;
  centerGroundRef?: MutableRefObject<
    (() => Pick<WorldRevisionParams, "groundOffsetX" | "groundOffsetY"> | null) | null
  >;
  fillViewport?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const spawnPinRef = useRef<HTMLDivElement>(null);
  const runtime = useRef<ViewRuntime | null>(null);
  const basemapRefs = useRef<BasemapTierMeshes | null>(null);
  const navRef = useRef<ViewportNavigationController | null>(null);
  const renderRequestRef = useRef<() => void>(() => {});
  const lastOrientationRef = useRef({ heading: -0.65, pitch: -0.58 });
  const [orientation, setOrientation] = useState({ heading: -0.65, pitch: -0.58 });
  const unitSystem = useMeasurementSystem();
  const unitSystemRef = useRef(unitSystem);
  unitSystemRef.current = unitSystem;
  const lastScaleRef = useRef<ViewportScaleReading | null>(null);
  const [scaleReading, setScaleReading] = useState<ViewportScaleReading | null>(null);
  const state = useRef<ViewState>({
    params,
    mode,
    step,
    collision,
    scalePoints,
    onGroundTransform,
  });
  const [error, setError] = useState("");
  state.current = {
    params,
    mode,
    step,
    collision,
    scalePoints,
    onSpawn,
    onPickPoint,
    onGroundTransform,
  };

  // Renderer lifetime belongs to the viewport, not to editor input changes.
  useEffect(() => {
    const element = host.current;
    if (!element) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#000000");
    const camera = new THREE.PerspectiveCamera(42, 1, 0.5, 6000);
    camera.up.set(0, 0, 1);
    camera.position.set(32, -42, 34);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.domElement.className = "block size-full";
    element.appendChild(renderer.domElement);

    let needsRender = true;
    const requestRender = () => {
      needsRender = true;
    };
    renderRequestRef.current = requestRender;

    // Register TransformControls first, custom navigation second, and OrbitControls last
    // so gizmos keep priority and cursor-anchored orbit can suppress OrbitControls snap.
    const transform = new TransformControls(camera, renderer.domElement);
    const disposeGizmo = installDjiGizmoBehavior(transform, requestRender);
    scene.add(transform.getHelper());
    const controls = new OrbitControls(camera);
    controls.enableDamping = true;
    controls.minDistance = MIN_ORBIT_DISTANCE_M;
    controls.target.set(0, 0, 0);

    transform.addEventListener("dragging-changed", (event) => {
      controls.enabled = !event.value;
      requestRender();
    });
    transform.addEventListener("change", requestRender);
    transform.addEventListener("objectChange", requestRender);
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
    grid.position.z = 0.01;
    scene.add(grid);
    basemapRefs.current = createOsmBasemapPlanes(scene);
    scene.add(createGridCardinalLabels());
    const axesHelper = new THREE.AxesHelper(12);
    scene.add(axesHelper);

    const worldNorthGroup = new THREE.Group();
    const fallback = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ color: 0x718b9b }),
    );
    worldNorthGroup.add(fallback);
    const overlays = new THREE.Group();
    scene.add(worldNorthGroup, overlays);
    const view: ViewRuntime = {
      scene,
      camera,
      renderer,
      controls,
      transform,
      loaded: fallback,
      fallback,
      worldNorthGroup,
      axesHelper,
      overlays,
      materials: new Map(),
    };
    runtime.current = view;

    const navigation = installViewportNavigation({
      domElement: renderer.domElement,
      camera,
      controls,
      transform,
      getLoaded: () => view.loaded,
      onRenderNeeded: requestRender,
    });
    navRef.current = navigation;
    controls.connect(renderer.domElement);
    controls.addEventListener("change", requestRender);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const click = (event: MouseEvent) => {
      if (navigation.consumeDragSuppress()) return;
      const current = state.current;
      if (current.mode !== "edit" || (current.step !== "spawn" && current.step !== "scale")) return;
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      pointer.set(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(pointer, camera);
      const screenHit = pickObjectSurface(view.loaded, raycaster.ray);
      const clicked = screenHit ?? raycastGround(raycaster);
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
      requestRender();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    resize();

    const syncOverlays = () => {
      const next = navigation.getOrientation();
      const prev = lastOrientationRef.current;
      if (Math.abs(next.heading - prev.heading) > 1e-3 || Math.abs(next.pitch - prev.pitch) > 1e-3) {
        lastOrientationRef.current = next;
        setOrientation(next);
      }
      const nextScale = computeViewportScaleReading(
        camera,
        controls.target,
        element.clientHeight,
        unitSystemRef.current,
      );
      const prevScale = lastScaleRef.current;
      if (
        nextScale &&
        (!prevScale || prevScale.meters !== nextScale.meters || Math.abs(prevScale.width - nextScale.width) >= 0.5)
      ) {
        lastScaleRef.current = nextScale;
        setScaleReading(nextScale);
      } else if (!nextScale && prevScale) {
        lastScaleRef.current = null;
        setScaleReading(null);
      }
      const pinEl = spawnPinRef.current;
      if (!pinEl) return;
      const cur = state.current;
      const showPin = cur.step === "spawn" || cur.step === "overview" || cur.step === "preview";
      if (!showPin) {
        pinEl.style.opacity = "0";
        return;
      }
      const pos = projectLocalPointToViewport(
        view.loaded,
        cur.params.spawnM,
        camera,
        element.clientWidth,
        element.clientHeight,
      );
      if (!pos.visible) {
        pinEl.style.opacity = "0";
        return;
      }
      pinEl.style.opacity = "1";
      pinEl.style.transform = `translate3d(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
    };

    let frame = 0;
    let prevTime = 0;
    const render = (now: number) => {
      const dtSec = prevTime ? (now - prevTime) / 1000 : 1 / 60;
      prevTime = now;
      const navMoved = navigation.step(dtSec);
      const controlsMoved = controls.update();
      if (navMoved || controlsMoved || needsRender) {
        needsRender = false;
        renderer.render(scene, camera);
        syncOverlays();
      }
      frame = requestAnimationFrame(render);
    };
    frame = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      renderer.domElement.removeEventListener("click", click);
      controls.removeEventListener("change", requestRender);
      navigation.dispose();
      navRef.current = null;
      renderRequestRef.current = () => {};
      controls.dispose();
      disposeGizmo();
      transform.dispose();
      scene.remove(overlays);
      disposeTree(overlays);
      disposeTree(scene);
      renderer.dispose();
      renderer.domElement.remove();
      basemapRefs.current = null;
      runtime.current = null;
    };
  }, []);

  // Loading an asset only replaces the model subtree. It never recreates the renderer.
  useEffect(() => {
    const view = runtime.current;
    if (!view) return;
    return mountWorldAssetLoader({
      view,
      glbAssetId: world.glbAssetId,
      getState: () => state.current,
      onReady: () => renderRequestRef.current(),
      onError: setError,
    });
  }, [world.glbAssetId]);

  // Param edits and overlays update in place; no WebGL or GLB lifecycle work runs here.
  useEffect(() => {
    const view = runtime.current;
    if (!view) return;
    syncView(view, state.current);
    renderRequestRef.current();
    if (mode === "edit" && step === "spawn") {
      const current = state.current;
      const hit = collisionAtLocalPoint(view, params.spawnM);
      if (hit !== current.params.spawnHasCollision) current.onSpawn?.(params.spawnM, hit);
    }
  }, [params, mode, step, collision, scalePoints]);

  useEffect(() => {
    const meshes = basemapRefs.current;
    const view = runtime.current;
    const element = host.current;
    if (!meshes || !view || !element) return;
    return mountOsmBasemapPlane({
      meshes,
      camera: view.camera,
      controls: view.controls,
      viewportEl: element,
      geo: appliedBasemapGeo,
      basemapStyle,
      onLoaded: () => renderRequestRef.current(),
    });
  }, [appliedBasemapGeo, basemapStyle]);

  useEffect(() => {
    if (!centerGroundRef) return;
    centerGroundRef.current = () => {
      const view = runtime.current;
      if (!view) return null;
      const offset = computeGroundCenterOffset(view);
      view.controls.target.set(0, 0, 0);
      view.controls.update();
      renderRequestRef.current();
      return { groundOffsetX: offset.x, groundOffsetY: offset.y };
    };
    return () => {
      centerGroundRef.current = null;
    };
  }, [centerGroundRef]);

  return (
    <figure
      className={`relative m-0 flex min-h-0 flex-col overflow-hidden rounded-(--radius) border border-border bg-black ${fillViewport ? "h-full" : ""}`}
    >
      <WorldEditorViewportOverlays
        orientation={orientation}
        showCompassDial={true}
        showBasemapSwitcher={Boolean(appliedBasemapGeo)}
        basemapStyle={basemapStyle}
        onBasemapStyleChange={onBasemapStyleChange}
        scaleReading={scaleReading}
        unitSystem={unitSystem}
        spawnPinRef={spawnPinRef}
        onSnap={(snap) => navRef.current?.snapView(snap)}
        onOrbitBy={(dx, dy) => navRef.current?.orbitBy(dx, dy)}
        onOrbitEnd={() => renderRequestRef.current()}
        onResetNorth={() => navRef.current?.snapView({ heading: 0 })}
        onZoomIn={() => navRef.current?.zoomByButton(0.82)}
        onZoomOut={() => navRef.current?.zoomByButton(1.22)}
        onReset={() => navRef.current?.resetCamera()}
        onTopDown={() => navRef.current?.topDown()}
      />
      <div
        ref={host}
        className={`w-full min-h-0 overflow-hidden ${fillViewport ? "flex-1" : "h-[min(48vh,440px)] min-h-[300px]"}`}
        aria-label="Interactive world viewport"
      />
      {error ? <figcaption className="px-3 py-2 pr-14 text-sm text-destructive">{error}</figcaption> : null}
    </figure>
  );
}
