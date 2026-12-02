import { createContext, useContext, useEffect, useRef } from "react";
import * as THREE from "three";
import type { DroneGeometry } from "@/domain/drone-geometry";
import { getDronePayloads } from "@/domain/drone-geometry";
import type { DroneSensorProfile } from "@/domain/drone-onboarding";
import type { QuadArchetypeShape } from "../quad-drone-archetypes";
import {
  createDroneGeometry,
  disposeGroup,
  setDroneGeometryTheme,
} from "./drone-geometry";
import {
  ductWallForDiameter,
  resolveArchetypeVisuals,
} from "./quad-archetype-visuals";
import { FPV_FIXED_GROUND_CLEARANCE_M } from "./fpvbuilder/build-blank-drone";
import * as preview from "./fpvbuilder/preview-environment";

/** Selected quad archetype shaping the 3D preview; null keeps the generic quad model. */
export const DroneArchetypeContext = createContext<QuadArchetypeShape | null>(
  null,
);

type ViewMode = "isometric" | "top" | "front";

type Props = {
  profile: DroneGeometry;
  sensors: readonly DroneSensorProfile[];
  viewMode: ViewMode;
  resetKey: number;
  compact?: boolean;
  interactive?: boolean;
};

type PointerState = {
  down: boolean;
  x: number;
  y: number;
  dragMode: "orbit" | "pan" | "pitch";
  theta: number;
  phi: number;
  radius: number;
  targetX: number;
  targetY: number;
  targetZ: number;
};

const DEFAULT_CAMERA_RADIUS = 1.5;
const EDITOR_FIT_PADDING = 1.4;
const THUMBNAIL_FIT_PADDING = 1.25;
export const THUMBNAIL_ISOMETRIC_THETA = 0.6;
export const THUMBNAIL_ISOMETRIC_PHI = 1.2;
/** Align imported GLB model forward axes with the generated drone preview. */
export const GLB_THUMBNAIL_THETA_OFFSET = Math.PI / 2;

function legacySkidGroundY(profile: DroneGeometry) {
  const gearDrop = Math.max(profile.bodyZ * 1.2, profile.gearZ * 3);
  return -profile.bodyZ / 2 - gearDrop - profile.gearZ;
}

function usesFpvBuilderModel(archetype: QuadArchetypeShape | null): boolean {
  return archetype === null;
}

function fitCameraRadius(
  profile: DroneGeometry,
  archetype: QuadArchetypeShape | null,
  sensors: readonly DroneSensorProfile[],
): number {
  const isFpvModel = usesFpvBuilderModel(archetype);
  const enabledSensors = isFpvModel
    ? sensors.filter((sensor) => sensor.enabled)
    : [];
  const payloads = getDronePayloads(profile);
  const visuals = resolveArchetypeVisuals(archetype);
  const ductMargin = visuals.ducts
    ? ductWallForDiameter(profile.propellerDiameter)
    : 0;
  const skidLen = profile.gearX;
  const skidWidth = profile.skidSpacing;
  const mastHeight =
    visuals.gpsMast === "top-deck"
      ? profile.bodyZ * 0.5 + Math.max(0.04, profile.bodyZ * 1.3) + 0.015
      : visuals.gpsMast === "rear-leaning"
        ? profile.bodyZ * 0.5 +
          Math.max(0.022, profile.bodyX * 0.18) * 0.75 +
          0.01
        : 0;
  // FPVBuilder RTK mast, puck, and patch extend 89.2 mm above half body height.
  const blankGpsHeight = isFpvModel ? profile.bodyZ / 2 + 0.0892 : 0;
  const fpvWorldTop = isFpvModel
    ? preview.FPVBUILDER_PREVIEW_GROUND_Y +
      FPV_FIXED_GROUND_CLEARANCE_M +
      0.0075 +
      profile.bodyZ / 2 +
      Math.max(profile.rotorZ + 0.025, profile.bodyZ / 2)
    : 0;

  const xExtent = Math.max(
    profile.hubX + profile.propellerDiameter / 2 + ductMargin,
    skidLen / 2,
    profile.bodyX / 2,
    ...payloads.map((p) => Math.abs(p.positionX) + p.boxX / 2),
    ...enabledSensors.map((s) => Math.abs(s.positionX) + 0.016),
  );
  const yExtent = Math.max(
    profile.hubY + profile.propellerDiameter / 2 + ductMargin,
    skidWidth / 2,
    profile.bodyY / 2,
    ...payloads.map((p) => Math.abs(p.positionY) + p.boxY / 2),
    ...enabledSensors.map((s) => Math.abs(s.positionY) + 0.016),
  );
  const zExtent = Math.max(
    profile.rotorZ + 0.025,
    profile.bodyZ * 0.5,
    mastHeight,
    blankGpsHeight,
    fpvWorldTop,
    ...payloads.map((p) => Math.abs(p.positionZ) + p.boxZ / 2),
    ...enabledSensors.map((s) => Math.abs(s.positionZ) + 0.016),
  );
  // Lower landing-gear extent, mirroring archetype landing geometry drops.
  let lowerGearExtent: number;
  if (isFpvModel) {
    lowerGearExtent = Math.abs(preview.FPVBUILDER_PREVIEW_GROUND_Y);
  } else {
    lowerGearExtent = Math.abs(legacySkidGroundY(profile));
  }
  return THREE.MathUtils.clamp(
    Math.max(xExtent, yExtent, zExtent, lowerGearExtent) * 3.4,
    0.12,
    3.2,
  );
}

function setViewAngles(
  controls: PointerState,
  viewMode: ViewMode,
  useFpvBuilderIsometric = false,
  compact = false,
) {
  if (viewMode === "isometric") {
    controls.theta = compact
      ? THUMBNAIL_ISOMETRIC_THETA
      : useFpvBuilderIsometric
        ? 0.9
        : Math.PI * 0.23;
    controls.phi = compact
      ? THUMBNAIL_ISOMETRIC_PHI
      : useFpvBuilderIsometric
        ? 1.078
        : 0.76;
  } else if (viewMode === "top") {
    controls.theta = 0;
    controls.phi = 0.12;
  } else {
    controls.theta = Math.PI / 2;
    controls.phi = Math.PI / 2;
  }
}

export function DronePreview({
  profile,
  sensors,
  viewMode,
  resetKey,
  compact = false,
  interactive = true,
}: Props) {
  const archetype = useContext(DroneArchetypeContext);
  const fitRadiusRef = useRef(
    fitCameraRadius(profile, archetype, sensors) *
      (compact ? THUMBNAIL_FIT_PADDING : EDITOR_FIT_PADDING),
  );
  fitRadiusRef.current =
    fitCameraRadius(profile, archetype, sensors) *
    (compact ? THUMBNAIL_FIT_PADDING : EDITOR_FIT_PADDING);
  const hostRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const modelRef = useRef<THREE.Group | null>(null);
  const cameraRef = useRef<THREE.OrthographicCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const pointerRef = useRef<PointerState>({
    down: false,
    x: 0,
    y: 0,
    dragMode: "orbit" as "orbit" | "pan" | "pitch",
    theta: Math.PI * 0.23,
    phi: 0.76,
    radius: DEFAULT_CAMERA_RADIUS,
    targetX: 0,
    targetY: 0,
    targetZ: 0,
  });

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      pointerRef.current.radius = THREE.MathUtils.clamp(
        pointerRef.current.radius + event.deltaY * 0.001,
        0.12,
        3.2,
      );
    };
    if (interactive) {
      host.addEventListener("wheel", handleWheel, { passive: false });
    }
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#33373a");
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 100);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.96;
    renderer.domElement.setAttribute(
      "aria-label",
      interactive
        ? "Interactive three-dimensional drone preview"
        : "Static three-dimensional drone thumbnail preview",
    );
    renderer.domElement.setAttribute("role", "img");
    host.appendChild(renderer.domElement);
    const fpvEnv = preview.createFpvBuilderPreviewEnvironment(renderer);
    scene.userData.fpvBuilderEnvironment = fpvEnv;

    const hemisphere = new THREE.HemisphereLight("#f7f7f7", "#444649", 1.8);
    scene.add(hemisphere);
    const key = new THREE.DirectionalLight("#f7f7f7", 2.6);
    key.position.set(-1.5, 2.7, 2.2);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    scene.add(key);
    const rim = new THREE.DirectionalLight("#eceeef", 0.42);
    rim.position.set(2.2, 1.4, -1.5);
    scene.add(rim);

    const grid = new THREE.GridHelper(2.2, 22, "#595c5f", "#494c50");
    grid.position.y = preview.FPVBUILDER_PREVIEW_GROUND_Y;
    grid.visible = !compact;
    scene.add(grid);
    scene.userData.previewGroundGrid = grid;

    const applyTheme = () => {
      const isDark = document.documentElement.classList.contains("dark");
      if (scene.background instanceof THREE.Color)
        scene.background.set(isDark ? "#33373a" : "#ffffff");
      hemisphere.color.set("#f7f7f7");
      hemisphere.groundColor.set(isDark ? "#3e4245" : "#969da1");
      hemisphere.intensity = isDark ? 1.8 : 1.65;
      key.intensity = isDark ? 2.6 : 2.05;
      renderer.toneMappingExposure = isDark ? 0.96 : 1.1;
      rim.intensity = isDark ? 0.42 : 0.22;
      rim.color.set(isDark ? "#eceeef" : "#f5f6f6");
      const gridColors = grid.geometry.getAttribute("color");
      const centerLineColor = new THREE.Color(isDark ? "#595c5f" : "#9e9e9e");
      const minorLineColor = new THREE.Color(isDark ? "#494c50" : "#9e9e9e");
      const centerDivision = 11;
      for (let vertex = 0; vertex < gridColors.count; vertex += 1) {
        const color =
          Math.floor(vertex / 4) === centerDivision
            ? centerLineColor
            : minorLineColor;
        gridColors.setXYZ(vertex, color.r, color.g, color.b);
      }
      gridColors.needsUpdate = true;
      grid.material.transparent = true;
      grid.material.opacity = isDark ? 0.22 : 0.14;
      grid.material.depthWrite = false;
      setDroneGeometryTheme(isDark);
    };
    applyTheme();
    const themeObserver = new MutationObserver(applyTheme);
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    const axes = new THREE.Group();
    const axisHeadMaterials: THREE.MeshBasicMaterial[] = [];
    const axisLength = 0.35;
    const arrowHeadLength = 0.012;
    const axisDefinitions = [
      { direction: new THREE.Vector3(1, 0, 0), color: "#ed2d4f" },
      { direction: new THREE.Vector3(0, 1, 0), color: "#1bc877" },
      { direction: new THREE.Vector3(0, 0, 1), color: "#3478ed" },
    ];
    if (!compact) {
      for (const axis of axisDefinitions) {
        const geometry = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(),
          axis.direction.clone().multiplyScalar(axisLength - arrowHeadLength),
        ]);
        const line = new THREE.Line(
          geometry,
          new THREE.LineBasicMaterial({
            color: axis.color,
            depthTest: true,
            depthWrite: false,
          }),
        );
        line.renderOrder = 10;
        const arrowMaterial = new THREE.MeshBasicMaterial({
          color: axis.color,
          depthTest: true,
          depthWrite: false,
        });
        axisHeadMaterials.push(arrowMaterial);
        const arrowHead = new THREE.Mesh(
          new THREE.ConeGeometry(0.008, arrowHeadLength, 12, 1),
          arrowMaterial,
        );
        arrowHead.position
          .copy(axis.direction)
          .multiplyScalar(axisLength - arrowHeadLength / 2);
        arrowHead.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          axis.direction,
        );
        arrowHead.renderOrder = 10;
        axes.add(line, arrowHead);
      }
    }
    if (!compact) scene.add(axes);

    const model = new THREE.Group();
    scene.add(model);
    sceneRef.current = scene;
    modelRef.current = model;
    cameraRef.current = camera;
    rendererRef.current = renderer;

    const resize = () => {
      const width = Math.max(1, host.clientWidth);
      const height = Math.max(1, host.clientHeight);
      renderer.setSize(width, height, false);
      const aspect = width / height;
      camera.left = -aspect;
      camera.right = aspect;
      camera.top = 1;
      camera.bottom = -1;
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();

    let frame = 0;
    const render = () => {
      const { theta, phi, radius } = pointerRef.current;
      const { targetX, targetY, targetZ } = pointerRef.current;
      const target = new THREE.Vector3(targetX, targetY, targetZ);
      camera.zoom = 1 / (radius * Math.tan(THREE.MathUtils.degToRad(17)));
      camera.updateProjectionMatrix();
      camera.position.set(
        target.x + radius * Math.sin(phi) * Math.cos(theta),
        target.y + radius * Math.cos(phi),
        target.z + radius * Math.sin(phi) * Math.sin(theta),
      );
      camera.lookAt(target);
      renderer.render(scene, camera);
      frame = requestAnimationFrame(render);
    };
    render();

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      themeObserver.disconnect();
      if (interactive) host.removeEventListener("wheel", handleWheel);
      renderer.dispose();
      fpvEnv.dispose();
      const generatedModel = modelRef.current?.children[0];
      if (generatedModel instanceof THREE.Group) disposeGroup(generatedModel);
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Line) {
          object.geometry.dispose();
          if (object instanceof THREE.Line) {
            const material = object.material;
            if (Array.isArray(material))
              material.forEach((entry) => entry.dispose());
            else material.dispose();
          }
        }
      });
      axisHeadMaterials.forEach((material) => material.dispose());
      renderer.domElement.remove();
      sceneRef.current = null;
      rendererRef.current = null;
      cameraRef.current = null;
      modelRef.current = null;
    };
  }, [compact, interactive]);

  useEffect(() => {
    const parent = modelRef.current;
    if (!parent) return;
    const previous = parent.children[0];
    if (previous) {
      parent.remove(previous);
      disposeGroup(previous as THREE.Group);
    }
    parent.add(
      createDroneGeometry(
        profile,
        archetype,
        sensors,
        sceneRef.current?.userData.fpvBuilderEnvironment,
      ),
    );
    const groundGrid = sceneRef.current?.userData.previewGroundGrid;
    if (groundGrid instanceof THREE.GridHelper) {
      groundGrid.position.y =
        archetype === "blank-legacy"
          ? legacySkidGroundY(profile)
          : preview.FPVBUILDER_PREVIEW_GROUND_Y;
    }
  }, [profile, archetype, sensors]);

  useEffect(() => {
    setViewAngles(
      pointerRef.current,
      viewMode,
      usesFpvBuilderModel(archetype),
      compact,
    );
  }, [archetype, compact, viewMode]);

  useEffect(() => {
    const controls = pointerRef.current;
    controls.radius = fitRadiusRef.current || DEFAULT_CAMERA_RADIUS;
    controls.targetX = 0;
    controls.targetY = 0;
    controls.targetZ = 0;
    setViewAngles(controls, viewMode, usesFpvBuilderModel(archetype), compact);
  }, [archetype, compact, resetKey, viewMode]);

  useEffect(() => {
    if (!compact) return;
    pointerRef.current.radius = fitRadiusRef.current || DEFAULT_CAMERA_RADIUS;
  }, [compact, profile]);

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!event.isPrimary || event.button !== 0) return;
    pointerRef.current.down = true;
    pointerRef.current.x = event.clientX;
    pointerRef.current.y = event.clientY;
    pointerRef.current.dragMode = event.altKey
      ? "pitch"
      : event.metaKey || event.shiftKey || event.ctrlKey
        ? "pan"
        : "orbit";
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const controls = pointerRef.current;
    if (!controls.down) return;
    const dx = event.clientX - controls.x;
    const dy = event.clientY - controls.y;
    const sensitivity =
      (2 * Math.PI) / Math.max(event.currentTarget.clientHeight, 1);
    if (controls.dragMode === "orbit") {
      controls.theta += dx * sensitivity;
      controls.phi = THREE.MathUtils.clamp(
        controls.phi - dy * sensitivity,
        0.12,
        Math.PI - 0.12,
      );
    } else if (controls.dragMode === "pitch") {
      controls.phi = THREE.MathUtils.clamp(
        controls.phi - dy * sensitivity,
        0.12,
        Math.PI - 0.12,
      );
    } else {
      const host = event.currentTarget;
      const camera = cameraRef.current;
      const metersPerPixel = camera
        ? 2 / (camera.zoom * Math.max(host.clientHeight, 1))
        : 0;
      const rightX = Math.sin(controls.theta);
      const rightZ = -Math.cos(controls.theta);
      const forwardX = -Math.cos(controls.theta);
      const forwardZ = -Math.sin(controls.theta);
      const sinPitch = Math.max(Math.abs(Math.cos(controls.phi)), 0.2);
      const panX = THREE.MathUtils.clamp(dx, -100, 100);
      const panY = THREE.MathUtils.clamp(dy, -100, 100);
      controls.targetX +=
        (-panX * rightX + (panY * forwardX) / sinPitch) * metersPerPixel;
      controls.targetZ +=
        (-panX * rightZ + (panY * forwardZ) / sinPitch) * metersPerPixel;
    }
    controls.x = event.clientX;
    controls.y = event.clientY;
  };
  const onPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    pointerRef.current.down = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
  };
  return (
    <div
      className={`${compact ? "h-full min-h-0" : "h-full min-h-72"} w-full [&_canvas]:block [&_canvas]:size-full ${interactive ? "touch-none overscroll-contain cursor-grab active:cursor-grabbing" : "pointer-events-none cursor-default"}`}
      ref={hostRef}
      onPointerDown={interactive ? onPointerDown : undefined}
      onPointerMove={interactive ? onPointerMove : undefined}
      onPointerUp={interactive ? onPointerUp : undefined}
      onPointerCancel={interactive ? onPointerUp : undefined}
      aria-label={
        interactive
          ? "Drone preview. Drag to orbit, Shift, Command, or Control-drag to pan, Alt-drag to adjust pitch, and scroll to zoom."
          : "Static drone profile thumbnail preview."
      }
    />
  );
}
