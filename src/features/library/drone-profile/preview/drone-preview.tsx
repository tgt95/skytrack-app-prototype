import { createContext, useContext, useEffect, useRef } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import miniproGlbUrl from "@/assets/minipro-v6-textured.glb?url";
import type { DroneGeometry } from "@/domain/drone-geometry";
import { getDronePayloads } from "@/domain/drone-geometry";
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

/** Selected quad archetype shaping the 3D preview; null keeps the generic quad model. */
export const DroneArchetypeContext = createContext<QuadArchetypeShape | null>(
  null,
);

type ViewMode = "isometric" | "top" | "front";

type Props = {
  profile: DroneGeometry;
  viewMode: ViewMode;
  resetKey: number;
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

function fitCameraRadius(
  profile: DroneGeometry,
  archetype: QuadArchetypeShape | null,
): number {
  const payloads = getDronePayloads(profile);
  const visuals = resolveArchetypeVisuals(archetype);
  const ductMargin = visuals.ducts
    ? ductWallForDiameter(profile.propellerDiameter)
    : 0;
  const skidLen =
    visuals.landingStyle === "tall-skids"
      ? Math.max(profile.gearX, profile.bodyX * 1.25)
      : visuals.landingStyle === "delivery-frame"
        ? Math.max(profile.gearX, profile.bodyX * 1.35)
        : profile.gearX;
  const skidWidth =
    visuals.landingStyle === "tall-skids"
      ? Math.max(profile.skidSpacing, profile.bodyY * 1.25)
      : visuals.landingStyle === "delivery-frame"
        ? Math.max(profile.skidSpacing, profile.bodyY * 1.35)
        : profile.skidSpacing;
  const mastHeight =
    visuals.gpsMast === "top-deck"
      ? profile.bodyZ * 0.5 + Math.max(0.04, profile.bodyZ * 1.3) + 0.015
      : visuals.gpsMast === "rear-leaning"
        ? profile.bodyZ * 0.5 +
          Math.max(0.022, profile.bodyX * 0.18) * 0.75 +
          0.01
        : 0;

  const xExtent = Math.max(
    profile.hubX + profile.propellerDiameter / 2 + ductMargin,
    skidLen / 2,
    profile.bodyX / 2,
    ...payloads.map(
      (payload) => Math.abs(payload.positionX) + payload.boxX / 2,
    ),
  );
  const yExtent = Math.max(
    profile.hubY + profile.propellerDiameter / 2 + ductMargin,
    skidWidth / 2,
    profile.bodyY / 2,
    ...payloads.map(
      (payload) => Math.abs(payload.positionY) + payload.boxY / 2,
    ),
  );
  const zExtent = Math.max(
    profile.rotorZ + 0.025,
    profile.bodyZ * 0.5,
    mastHeight,
    ...payloads.map(
      (payload) => Math.abs(payload.positionZ) + payload.boxZ / 2,
    ),
  );
  // Lower landing-gear extent, mirroring archetype landing geometry drops.
  let lowerGearExtent: number;
  if (visuals.landingStyle === "whoop-feet") {
    lowerGearExtent =
      profile.bodyZ / 2 +
      Math.max(0.003, profile.gearZ * 1.5, profile.bodyZ * 0.35);
  } else if (visuals.landingStyle === "cinewhoop-ducts") {
    lowerGearExtent =
      profile.bodyZ / 2 + Math.max(0.003, profile.gearZ, profile.bodyZ * 0.22);
  } else if (visuals.landingStyle === "fpv-skid-pads") {
    lowerGearExtent =
      profile.bodyZ / 2 +
      Math.max(0.0035, profile.gearZ * 1.2, profile.bodyZ * 0.22);
  } else if (visuals.landingStyle === "minipro-legs") {
    const gearDrop = Math.max(profile.bodyZ * 1.1, profile.gearZ);
    lowerGearExtent = profile.bodyZ / 2 + gearDrop;
  } else if (visuals.landingStyle === "tall-skids") {
    const gearDrop = Math.max(
      profile.bodyZ * 1.1,
      Math.min(
        0.18,
        profile.gearZ * (visuals.extendedLandingGear ? 1.25 : 1.0),
      ),
    );
    lowerGearExtent = profile.bodyZ / 2 + gearDrop;
  } else if (visuals.landingStyle === "delivery-frame") {
    const cargoHeight = payloads[0]
      ? payloads[0].boxZ
      : Math.max(0.02, profile.bodyZ * 0.5);
    const bellyY = -profile.bodyZ * 0.5;
    const cargoBottomY =
      payloads[0] &&
      payloads[0].positionZ !== undefined &&
      payloads[0].positionZ < bellyY
        ? payloads[0].positionZ - cargoHeight * 0.5
        : bellyY - 0.025 - cargoHeight;
    const groundClearance = Math.max(0.03, profile.bodyZ * 0.3);
    const skidVertical = Math.min(
      bellyY - profile.gearZ,
      cargoBottomY - groundClearance,
    );
    lowerGearExtent = Math.abs(skidVertical);
  } else {
    const gearDrop =
      Math.max(profile.bodyZ * 1.1, Math.min(0.2, profile.gearZ * 1.5)) *
      (visuals.extendedLandingGear ? 1.3 : 1);
    lowerGearExtent = profile.bodyZ / 2 + gearDrop;
  }
  return THREE.MathUtils.clamp(
    Math.max(xExtent, yExtent, zExtent, lowerGearExtent) * 3.4,
    0.12,
    3.2,
  );
}

function setViewAngles(controls: PointerState, viewMode: ViewMode) {
  if (viewMode === "isometric") {
    controls.theta = Math.PI * 0.23;
    controls.phi = 0.76;
  } else if (viewMode === "top") {
    controls.theta = 0;
    controls.phi = 0.12;
  } else {
    controls.theta = Math.PI / 2;
    controls.phi = Math.PI / 2.05;
  }
}

let cachedMiniProGroup: THREE.Group | null = null;
let miniProLoadingPromise: Promise<THREE.Group> | null = null;

function loadMiniProModel(): Promise<THREE.Group> {
  if (cachedMiniProGroup) {
    return Promise.resolve(cachedMiniProGroup.clone(true));
  }
  if (miniProLoadingPromise) {
    return miniProLoadingPromise.then((group) => group.clone(true));
  }

  miniProLoadingPromise = new Promise<THREE.Group>((resolve, reject) => {
    const loader = new GLTFLoader();
    loader.load(
      miniproGlbUrl,
      (gltf) => {
        const model = gltf.scene;
        // Center the CAD model directly over (0, 0, 0)
        const rawCenter = new THREE.Vector3(0.048999, 0.106485, 0.094252);
        model.position.set(-rawCenter.x, -rawCenter.y, -rawCenter.z);

        // Align glTF front to Three.js preview front (+X)
        const wrapper = new THREE.Group();
        wrapper.add(model);
        wrapper.rotation.y = Math.PI / 2;

        const group = new THREE.Group();
        group.add(wrapper);

        group.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            child.userData.isCachedGltf = true;
            child.castShadow = true;
            child.receiveShadow = true;
          }
        });

        // Center datum marker
        const datum = new THREE.Mesh(
          new THREE.SphereGeometry(0.003, 16, 12),
          new THREE.MeshBasicMaterial({ color: "#f4f4f5" }),
        );
        datum.position.set(0, 0, 0);
        group.add(datum);

        cachedMiniProGroup = group;
        resolve(group.clone(true));
      },
      undefined,
      (err) => {
        console.error("Failed to load MiniPro V6 CAD asset:", err);
        miniProLoadingPromise = null;
        reject(err);
      },
    );
  });
  return miniProLoadingPromise;
}

export function DronePreview({ profile, viewMode, resetKey }: Props) {
  const archetype = useContext(DroneArchetypeContext);
  const fitRadiusRef = useRef(fitCameraRadius(profile, archetype));
  fitRadiusRef.current = fitCameraRadius(profile, archetype);
  const hostRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const modelRef = useRef<THREE.Group | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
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
    host.addEventListener("wheel", handleWheel, { passive: false });
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#33373a");
    const camera = new THREE.PerspectiveCamera(34, 1, 0.01, 100);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.96;
    renderer.domElement.setAttribute(
      "aria-label",
      "Interactive three-dimensional drone preview",
    );
    renderer.domElement.setAttribute("role", "img");
    host.appendChild(renderer.domElement);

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
    grid.position.y = -0.22;
    scene.add(grid);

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
    scene.add(axes);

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
      camera.aspect = width / height;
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
      host.removeEventListener("wheel", handleWheel);
      renderer.dispose();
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
  }, []);

  useEffect(() => {
    const parent = modelRef.current;
    if (!parent) return;
    let active = true;

    const previous = parent.children[0];
    if (previous) {
      parent.remove(previous);
      disposeGroup(previous as THREE.Group);
    }

    if (archetype === "minipro-v6") {
      loadMiniProModel()
        .then((group) => {
          if (!active || !modelRef.current) return;
          const current = modelRef.current.children[0];
          if (current) {
            modelRef.current.remove(current);
            disposeGroup(current as THREE.Group);
          }
          modelRef.current.add(group);
        })
        .catch(() => {
          if (!active || !modelRef.current) return;
          parent.add(createDroneGeometry(profile, archetype));
        });
    } else {
      parent.add(createDroneGeometry(profile, archetype));
    }

    return () => {
      active = false;
    };
  }, [profile, archetype]);

  useEffect(() => {
    setViewAngles(pointerRef.current, viewMode);
  }, [viewMode]);

  useEffect(() => {
    const controls = pointerRef.current;
    controls.radius = fitRadiusRef.current || DEFAULT_CAMERA_RADIUS;
    controls.targetX = 0;
    controls.targetY = 0;
    controls.targetZ = 0;
    setViewAngles(controls, viewMode);
  }, [resetKey, viewMode]);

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
      const fov = THREE.MathUtils.degToRad(camera?.fov ?? 34);
      const metersPerPixel =
        (2 * controls.radius * Math.tan(fov / 2)) /
        Math.max(host.clientWidth, 1);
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
      className="h-full min-h-72 w-full touch-none overscroll-contain cursor-grab active:cursor-grabbing [&_canvas]:block [&_canvas]:size-full"
      ref={hostRef}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      aria-label="Drone preview. Drag to orbit, Shift, Command, or Control-drag to pan, Alt-drag to adjust pitch, and scroll to zoom."
    />
  );
}
