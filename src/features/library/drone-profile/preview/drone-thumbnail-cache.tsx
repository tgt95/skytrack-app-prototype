import { useEffect, useState } from "react";
import { DroneIcon } from "@phosphor-icons/react";
import * as THREE from "three";
import { DEFAULT_DRONE_GEOMETRY, type DroneGeometry } from "@/domain/drone-geometry";
import type { DroneSensorProfile } from "@/domain/drone-onboarding";
import {
  resolveQuadArchetypeShape,
  type QuadArchetypeShape,
} from "@/features/library/drone-profile/quad-drone-archetypes";
import { createDroneGeometry, disposeGroup, setDroneGeometryTheme } from "./drone-geometry";
import {
  THUMBNAIL_FIT_PADDING,
  THUMBNAIL_ISOMETRIC_PHI,
  THUMBNAIL_ISOMETRIC_THETA,
  fitCameraRadius,
} from "./drone-preview";
import * as preview from "@/features/library/drone-profile/preview/fpvbuilder/preview-environment.ts";

const THUMBNAIL_SIZE_PX = 128;
const IDLE_RELEASE_MS = 1500;

interface SharedThumbnailStage {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.OrthographicCamera;
  hemisphere: THREE.HemisphereLight;
  key: THREE.DirectionalLight;
  rim: THREE.DirectionalLight;
  fpvEnv: ReturnType<typeof preview.createFpvBuilderPreviewEnvironment>;
  modelSlot: THREE.Group;
}

const thumbnailCache = new Map<string, string>();
let sharedStage: SharedThumbnailStage | null = null;
let releaseTimer: number | null = null;

function disposeSharedStage() {
  if (releaseTimer !== null) {
    window.clearTimeout(releaseTimer);
    releaseTimer = null;
  }
  const stage = sharedStage;
  sharedStage = null;
  if (!stage) return;
  try {
    stage.fpvEnv.dispose();
    stage.renderer.dispose();
    stage.renderer.forceContextLoss();
  } catch {
    /* ignore WebGL teardown failures */
  }
}

function scheduleStageRelease() {
  if (releaseTimer !== null) window.clearTimeout(releaseTimer);
  releaseTimer = window.setTimeout(() => {
    disposeSharedStage();
  }, IDLE_RELEASE_MS);
}

function getSharedStage(): SharedThumbnailStage | null {
  if (sharedStage) return sharedStage;
  try {
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
    });
    renderer.setPixelRatio(1);
    renderer.setSize(THUMBNAIL_SIZE_PX, THUMBNAIL_SIZE_PX, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.96;
    renderer.domElement.addEventListener("webglcontextlost", () => {
      sharedStage = null;
    });

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#33373a");
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 100);
    const fpvEnv = preview.createFpvBuilderPreviewEnvironment(renderer);
    const hemisphere = new THREE.HemisphereLight("#f7f7f7", "#444649", 1.8);
    scene.add(hemisphere);
    const key = new THREE.DirectionalLight("#f7f7f7", 2.6);
    key.position.set(-1.5, 2.7, 2.2);
    key.castShadow = true;
    key.shadow.mapSize.set(512, 512);
    scene.add(key);
    const rim = new THREE.DirectionalLight("#eceeef", 0.42);
    rim.position.set(2.2, 1.4, -1.5);
    scene.add(rim);

    const modelSlot = new THREE.Group();
    scene.add(modelSlot);

    sharedStage = { renderer, scene, camera, hemisphere, key, rim, fpvEnv, modelSlot };
    return sharedStage;
  } catch {
    return null;
  }
}

function applyStageTheme(stage: SharedThumbnailStage, isDark: boolean) {
  if (stage.scene.background instanceof THREE.Color) {
    stage.scene.background.set(isDark ? "#33373a" : "#ffffff");
  }
  stage.hemisphere.groundColor.set(isDark ? "#3e4245" : "#969da1");
  stage.hemisphere.intensity = isDark ? 1.8 : 1.65;
  stage.key.intensity = isDark ? 2.6 : 2.05;
  stage.renderer.toneMappingExposure = isDark ? 0.96 : 1.1;
  stage.rim.intensity = isDark ? 0.42 : 0.22;
  stage.rim.color.set(isDark ? "#eceeef" : "#f5f6f6");
  setDroneGeometryTheme(isDark);
}

function isDocumentDark(): boolean {
  return typeof document !== "undefined" && document.documentElement.classList.contains("dark");
}

export function computeDroneThumbnailCacheKey(
  profile: DroneGeometry,
  archetype: QuadArchetypeShape | null,
  sensors: readonly DroneSensorProfile[],
  isDark: boolean,
): string {
  return JSON.stringify({
    v: 1,
    d: isDark ? 1 : 0,
    a: archetype ?? "fpv",
    p: profile,
    s: sensors.filter((sensor) => sensor.enabled),
  });
}

/** Render a static PNG data URL using one shared offscreen WebGLRenderer that releases when idle. */
export function renderDroneThumbnailDataUrl(
  profile: DroneGeometry,
  archetype: QuadArchetypeShape | null,
  sensors: readonly DroneSensorProfile[],
  isDark = isDocumentDark(),
): string | null {
  const key = computeDroneThumbnailCacheKey(profile, archetype, sensors, isDark);
  const cached = thumbnailCache.get(key);
  if (cached) return cached;

  const stage = getSharedStage();
  if (!stage) return null;

  let group: THREE.Group | null = null;
  try {
    applyStageTheme(stage, isDark);
    group = createDroneGeometry(profile, archetype, sensors, stage.fpvEnv);
    stage.modelSlot.add(group);

    const radius = fitCameraRadius(profile, archetype, sensors) * THUMBNAIL_FIT_PADDING;
    const theta = THUMBNAIL_ISOMETRIC_THETA;
    const phi = THUMBNAIL_ISOMETRIC_PHI;
    stage.camera.left = -1;
    stage.camera.right = 1;
    stage.camera.top = 1;
    stage.camera.bottom = -1;
    stage.camera.zoom = 1 / (radius * Math.tan(THREE.MathUtils.degToRad(17)));
    stage.camera.position.set(
      radius * Math.sin(phi) * Math.cos(theta),
      radius * Math.cos(phi),
      radius * Math.sin(phi) * Math.sin(theta),
    );
    stage.camera.lookAt(0, 0, 0);
    stage.camera.updateProjectionMatrix();

    stage.renderer.render(stage.scene, stage.camera);
    const dataUrl = stage.renderer.domElement.toDataURL("image/png");
    thumbnailCache.set(key, dataUrl);
    scheduleStageRelease();
    return dataUrl;
  } catch {
    disposeSharedStage();
    return null;
  } finally {
    if (group) {
      stage.modelSlot.remove(group);
      disposeGroup(group);
    }
  }
}

/** Static <img> drone thumbnail backed by thumbnailDataUrl or the shared offscreen renderer cache. */
export function DroneThumbnailImage({
  thumbnailDataUrl,
  geometry,
  sensors,
  archetype,
  className = "size-full object-cover",
}: {
  thumbnailDataUrl?: string;
  geometry?: DroneGeometry;
  sensors?: readonly DroneSensorProfile[];
  archetype?: string;
  className?: string;
}) {
  const [isDark, setIsDark] = useState(isDocumentDark);

  useEffect(() => {
    if (thumbnailDataUrl || !geometry || typeof MutationObserver === "undefined") return;
    const observer = new MutationObserver(() => {
      setIsDark(isDocumentDark());
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => observer.disconnect();
  }, [geometry, thumbnailDataUrl]);

  if (thumbnailDataUrl) {
    return <img src={thumbnailDataUrl} alt="" className={className} />;
  }
  if (!geometry) {
    return <DroneIcon />;
  }

  const resolvedArchetype = resolveQuadArchetypeShape(archetype) ?? "blank-legacy";
  const renderedUrl = renderDroneThumbnailDataUrl(
    geometry ?? DEFAULT_DRONE_GEOMETRY,
    resolvedArchetype,
    sensors ?? [],
    isDark,
  );
  if (!renderedUrl) {
    return <DroneIcon />;
  }
  return <img src={renderedUrl} alt="" className={className} />;
}
