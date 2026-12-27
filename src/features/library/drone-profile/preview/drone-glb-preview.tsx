import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsType } from "three/addons/controls/OrbitControls.js";
import { THUMBNAIL_ISOMETRIC_PHI, THUMBNAIL_ISOMETRIC_THETA } from "./drone-preview";

type ViewMode = "isometric" | "top" | "front";
type OrbitControlsInstance = OrbitControlsType;

function disposeModel(root: THREE.Object3D): void {
  const disposedTextures = new Set<THREE.Texture>();
  root.traverse((object) => {
    if (!(object as THREE.Mesh).isMesh) return;
    const mesh = object as THREE.Mesh;
    mesh.geometry?.dispose();
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      for (const value of Object.values(material)) {
        if (!value || typeof value !== "object" || !(value as THREE.Texture).isTexture) {
          continue;
        }
        const texture = value as THREE.Texture;
        if (disposedTextures.has(texture)) continue;
        disposedTextures.add(texture);
        texture.dispose();
      }
      material.dispose();
    }
  });
}

/**
 * Camera orbit angles for the Y-up GLB preview.
 *
 * Shared rotation convention with DroneAppearanceFields and Cesium MissionDroneModel:
 * `rotationDegrees` is the glTF azimuth (in degrees, measured from +X toward +Z) of the
 * model's intended nose/front:
 *   - 0°   = +X forward (Mission Studio bundled GLBs and Cesium `forwardAxis: Axis.X`)
 *   - 90°  = +Z forward (glTF +Z-forward exports; Cesium applies `-PI/2` heading offset)
 *   - 180° = -X forward (Cesium applies `-PI` heading offset)
 *   - 270° = -Z forward (Cesium applies `-3*PI/2` heading offset)
 */
function cameraAngles(view: ViewMode, rotationDegrees: number) {
  const frontTheta = (rotationDegrees * Math.PI) / 180;
  if (view === "top") return { theta: frontTheta + Math.PI, phi: 0.12 };
  if (view === "front") return { theta: frontTheta, phi: Math.PI / 2 };
  return { theta: THUMBNAIL_ISOMETRIC_THETA + frontTheta, phi: THUMBNAIL_ISOMETRIC_PHI };
}

export function DroneGlbPreview({
  sourceBytes,
  rotationDegrees,
  viewMode,
  resetKey,
}: {
  sourceBytes: Uint8Array;
  rotationDegrees: number;
  viewMode: ViewMode;
  resetKey: number;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControlsInstance | null>(null);
  const radiusRef = useRef(0.1);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let cancelled = false;
    let renderer: THREE.WebGLRenderer | null = null;
    let controls: OrbitControlsInstance | null = null;
    let scene: THREE.Scene | null = null;
    let modelRoot: THREE.Object3D | null = null;
    let renderFrame = 0;
    let resizeObserver: ResizeObserver | null = null;
    let themeObserver: MutationObserver | null = null;
    let resizeListener: (() => void) | null = null;
    let renderListener: (() => void) | null = null;

    setStatus("loading");
    setErrorMessage("");

    const requestRender = () => {
      if (cancelled || renderFrame || !renderer || !scene || !cameraRef.current) return;
      renderFrame = requestAnimationFrame(() => {
        renderFrame = 0;
        if (!cancelled && renderer && scene && cameraRef.current) {
          renderer.render(scene, cameraRef.current);
        }
      });
    };

    const releaseResources = () => {
      if (renderFrame) cancelAnimationFrame(renderFrame);
      resizeObserver?.disconnect();
      themeObserver?.disconnect();
      if (resizeListener) window.removeEventListener("resize", resizeListener);
      if (controls && renderListener) {
        controls.removeEventListener("change", renderListener);
      }
      controls?.dispose();
      controlsRef.current = null;
      sceneRef.current = null;
      cameraRef.current = null;
      rendererRef.current = null;
      if (modelRoot) disposeModel(modelRoot);
      scene?.clear();
      renderer?.dispose();
      renderer?.forceContextLoss();
      renderer?.domElement.remove();
      controls = null;
      scene = null;
      renderer = null;
      modelRoot = null;
    };

    const start = async () => {
      try {
        const [THREE, { GLTFLoader }, { OrbitControls }, { MeshoptDecoder }] = await Promise.all([
          import("three"),
          import("three/addons/loaders/GLTFLoader.js"),
          import("three/addons/controls/OrbitControls.js"),
          import("three/addons/libs/meshopt_decoder.module.js"),
        ]);
        await MeshoptDecoder.ready;
        const buffer = new Uint8Array(sourceBytes.byteLength);
        buffer.set(sourceBytes);
        const loader = new GLTFLoader();
        loader.setMeshoptDecoder(MeshoptDecoder);
        const gltf = await loader.parseAsync(buffer.buffer, "");
        const root = gltf.scene ?? gltf.scenes[0];
        if (!root) throw new Error("This GLB has no 3D scene to display.");
        root.updateMatrixWorld(true);
        const bounds = new THREE.Box3().setFromObject(root);
        if (bounds.isEmpty()) {
          disposeModel(root);
          throw new Error("This GLB has no visible 3D geometry.");
        }
        if (cancelled) {
          disposeModel(root);
          return;
        }

        const center = bounds.getCenter(new THREE.Vector3());
        const radius = Math.max(bounds.getBoundingSphere(new THREE.Sphere()).radius, 0.1);
        radiusRef.current = radius;
        const modelGroup = new THREE.Group();
        modelGroup.add(root);
        modelGroup.position.copy(center).multiplyScalar(-1);
        modelGroup.updateMatrixWorld(true);

        const nextScene = new THREE.Scene();
        const applyTheme = () => {
          nextScene.background = new THREE.Color(
            document.documentElement.classList.contains("dark") ? "#33373a" : "#ffffff",
          );
          if (renderer) requestRender();
        };
        applyTheme();
        nextScene.add(modelGroup);
        nextScene.add(new THREE.HemisphereLight(0xffffff, 0x334155, 1.4));
        const keyLight = new THREE.DirectionalLight(0xffffff, 1.8);
        keyLight.position.set(radius, radius * 2, radius * 1.5);
        nextScene.add(keyLight);
        const fillLight = new THREE.DirectionalLight(0xb7c6dc, 0.8);
        fillLight.position.set(-radius, radius * 0.6, -radius);
        nextScene.add(fillLight);
        nextScene.add(new THREE.AmbientLight(0xffffff, 0.35));

        const width = Math.max(host.clientWidth, 1);
        const height = Math.max(host.clientHeight, 1);
        const camera = new THREE.PerspectiveCamera(32, width / height, 0.01, 100000);
        const halfFovY = THREE.MathUtils.degToRad(camera.fov) / 2;
        const halfFovX = Math.atan(Math.tan(halfFovY) * camera.aspect);
        const distance = (radius / Math.sin(Math.min(halfFovY, halfFovX))) * 1.15;
        const nextCamera = camera;
        const nextControls = new OrbitControls(nextCamera, host);
        nextControls.target.set(0, 0, 0);
        nextControls.enableDamping = false;
        nextControls.minDistance = radius * 0.15;
        nextControls.maxDistance = radius * 35;

        const nextRenderer = new THREE.WebGLRenderer({
          antialias: true,
          alpha: false,
          powerPreference: "low-power",
        });
        renderer = nextRenderer;
        controls = nextControls;
        scene = nextScene;
        modelRoot = root;
        nextRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        nextRenderer.setSize(width, height, false);
        nextRenderer.outputColorSpace = THREE.SRGBColorSpace;
        nextRenderer.domElement.setAttribute("aria-hidden", "true");
        host.appendChild(nextRenderer.domElement);
        cameraRef.current = nextCamera;
        controlsRef.current = nextControls;
        sceneRef.current = nextScene;
        rendererRef.current = nextRenderer;

        const angle = cameraAngles(viewMode, rotationDegrees);
        const direction = new THREE.Vector3(
          Math.sin(angle.phi) * Math.cos(angle.theta),
          Math.cos(angle.phi),
          Math.sin(angle.phi) * Math.sin(angle.theta),
        ).normalize();
        nextCamera.position.copy(direction.multiplyScalar(distance));
        nextCamera.up.set(0, 1, 0);
        nextCamera.lookAt(0, 0, 0);
        nextCamera.near = Math.max(0.01, distance - radius * 3);
        nextCamera.far = distance + radius * 5;
        nextCamera.updateProjectionMatrix();
        nextControls.update();

        renderListener = requestRender;
        nextControls.addEventListener("change", requestRender);
        themeObserver = new MutationObserver(applyTheme);
        themeObserver.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ["class"],
        });

        const resize = () => {
          if (cancelled || !renderer || !cameraRef.current) return;
          const nextWidth = Math.max(host.clientWidth, 1);
          const nextHeight = Math.max(host.clientHeight, 1);
          renderer.setSize(nextWidth, nextHeight, false);
          cameraRef.current.aspect = nextWidth / nextHeight;
          cameraRef.current.updateProjectionMatrix();
          requestRender();
        };
        if (typeof ResizeObserver !== "undefined") {
          resizeObserver = new ResizeObserver(resize);
          resizeObserver.observe(host);
        } else {
          resizeListener = resize;
          window.addEventListener("resize", resize);
        }
        requestRender();
        if (!cancelled) setStatus("ready");
      } catch (cause) {
        releaseResources();
        if (cancelled) return;
        setErrorMessage(cause instanceof Error ? cause.message : "Could not load the GLB model preview.");
        setStatus("error");
      }
    };

    void start();
    return () => {
      cancelled = true;
      releaseResources();
    };
  }, [sourceBytes]);

  useEffect(() => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    if (!camera || !controls || !renderer || !scene) return;
    const angle = cameraAngles(viewMode, rotationDegrees);
    const direction = new THREE.Vector3(
      Math.sin(angle.phi) * Math.cos(angle.theta),
      Math.cos(angle.phi),
      Math.sin(angle.phi) * Math.sin(angle.theta),
    ).normalize();
    const halfFovY = (camera.fov * Math.PI) / 360;
    const halfFovX = Math.atan(Math.tan(halfFovY) * camera.aspect);
    const distance = (radiusRef.current / Math.sin(Math.min(halfFovY, halfFovX))) * 1.15;
    controls.target.set(0, 0, 0);
    camera.position.copy(direction.multiplyScalar(distance));
    camera.up.set(0, 1, 0);
    camera.lookAt(0, 0, 0);
    controls.update();
    renderer.render(scene, camera);
  }, [resetKey, rotationDegrees, viewMode]);

  return (
    <div className="relative size-full overflow-hidden bg-[#33373a]">
      <div
        ref={hostRef}
        role="img"
        aria-label="Interactive three-dimensional GLB drone preview"
        className="size-full touch-none [&_canvas]:block [&_canvas]:size-full"
      />
      {status === "loading" && (
        <div
          className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-muted-foreground"
          role="status"
        >
          Loading GLB preview…
        </div>
      )}
      {status === "error" && (
        <div
          className="absolute inset-x-4 bottom-4 rounded-(--radius) border border-destructive bg-background/90 p-3 text-sm text-destructive"
          role="alert"
        >
          {errorMessage}
        </div>
      )}
    </div>
  );
}
