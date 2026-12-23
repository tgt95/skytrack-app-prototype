import * as THREE from "three";
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { BASEMAPS } from "@/shared/basemaps";
import type { MissionBasemapStyle } from "@/shared/map-tiles";
import { latToWorldY, lonToWorldX, TILE_SIZE, worldXToLon, worldYToLat } from "./world-origin-map-math";

const EARTH_CIRCUMFERENCE_M = 40_075_016.686;
const FALLBACK_STREET_TILE_TEMPLATE =
  "https://services.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}";
export const BASEMAP_OUTER_SIZE_M = 4800;
export const BASEMAP_MID_SIZE_M = 1600;
export const BASEMAP_INNER_SIZE_M = 400;

export type BasemapTierMeshes = {
  outer: THREE.Mesh;
  mid: THREE.Mesh;
  inner: THREE.Mesh;
};

const tileImageCache = new Map<string, Promise<HTMLImageElement | null>>();

function loadTileImage(url: string): Promise<HTMLImageElement | null> {
  const cached = tileImageCache.get(url);
  if (cached) return cached;
  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => {
      tileImageCache.delete(url);
      resolve(null);
    };
    img.src = url;
  });
  tileImageCache.set(url, promise);
  return promise;
}

async function renderOsmGroundCanvas(
  lat: number,
  lon: number,
  sizeM: number,
  zoom: number,
  canvasPx: number,
  basemapStyle: MissionBasemapStyle,
) {
  const basemap = BASEMAPS[basemapStyle];
  const cosLat = Math.max(0.1, Math.cos((lat * Math.PI) / 180));
  const metersPerPx = (EARTH_CIRCUMFERENCE_M * cosLat) / (TILE_SIZE * 2 ** zoom);
  const spanPx = sizeM / metersPerPx;
  const centerWx = lonToWorldX(lon, zoom);
  const centerWy = latToWorldY(lat, zoom);
  const minWx = centerWx - spanPx / 2;
  const maxWx = centerWx + spanPx / 2;
  const minWy = centerWy - spanPx / 2;
  const maxWy = centerWy + spanPx / 2;

  const worldTiles = 2 ** zoom;
  const minTx = Math.floor(minWx / TILE_SIZE);
  const maxTx = Math.floor(maxWx / TILE_SIZE);
  const minTy = Math.max(0, Math.floor(minWy / TILE_SIZE));
  const maxTy = Math.min(worldTiles - 1, Math.floor(maxWy / TILE_SIZE));

  const jobs: { tx: number; ty: number; promise: Promise<HTMLImageElement | null> }[] = [];
  for (let ty = minTy; ty <= maxTy; ty += 1) {
    for (let tx = minTx; tx <= maxTx; tx += 1) {
      const wrappedX = ((tx % worldTiles) + worldTiles) % worldTiles;
      const tileUrl = basemap.url
        .replace("{z}", String(zoom))
        .replace("{x}", String(wrappedX))
        .replace("{y}", String(ty));
      const useFallback = basemapStyle === "openstreetmap" || basemapStyle === "basic";
      const fallbackUrl = FALLBACK_STREET_TILE_TEMPLATE.replace("{z}", String(zoom))
        .replace("{y}", String(ty))
        .replace("{x}", String(wrappedX));
      jobs.push({
        tx,
        ty,
        promise: loadTileImage(tileUrl).then((img) => (img || !useFallback ? img : loadTileImage(fallbackUrl))),
      });
    }
  }

  const loaded = await Promise.all(jobs.map(async (job) => ({ ...job, img: await job.promise })));
  const canvas = document.createElement("canvas");
  canvas.width = canvasPx;
  canvas.height = canvasPx;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  ctx.fillStyle = basemapStyle === "dark" || basemapStyle === "satellite" ? "#1b2026" : "#e6eaee";
  ctx.fillRect(0, 0, canvasPx, canvasPx);
  const scale = canvasPx / spanPx;
  for (const { tx, ty, img } of loaded) {
    if (!img) continue;
    const dx = (tx * TILE_SIZE - minWx) * scale;
    const dy = (ty * TILE_SIZE - minWy) * scale;
    const dSize = TILE_SIZE * scale;
    ctx.drawImage(img, dx, dy, dSize, dSize);
  }
  return canvas;
}

function disposeMeshTexture(mesh: THREE.Mesh) {
  const mat = mesh.material as THREE.MeshBasicMaterial;
  if (mat.map) {
    mat.map.dispose();
    mat.map = null;
    mat.needsUpdate = true;
  }
}

function makeTierMesh(z: number, renderOrder: number): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      color: 0xe6eaee,
      transparent: false,
      depthWrite: false,
    }),
  );
  mesh.position.z = z;
  mesh.renderOrder = renderOrder;
  mesh.visible = false;
  return mesh;
}

export function createOsmBasemapPlanes(parent: THREE.Object3D): BasemapTierMeshes {
  const outer = makeTierMesh(-0.02, -3);
  outer.scale.set(BASEMAP_OUTER_SIZE_M, BASEMAP_OUTER_SIZE_M, 1);
  const mid = makeTierMesh(-0.02, -2);
  mid.scale.set(BASEMAP_MID_SIZE_M, BASEMAP_MID_SIZE_M, 1);
  const inner = makeTierMesh(-0.02, -1);
  inner.scale.set(BASEMAP_INNER_SIZE_M, BASEMAP_INNER_SIZE_M, 1);
  parent.add(outer, mid, inner);
  return { outer, mid, inner };
}

export function mountOsmBasemapPlane({
  meshes,
  camera,
  controls,
  viewportEl,
  geo,
  basemapStyle = "basic",
  onLoaded,
}: {
  meshes: BasemapTierMeshes;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  viewportEl: HTMLElement;
  geo: { lat: number; lon: number } | null | undefined;
  basemapStyle?: MissionBasemapStyle;
  onLoaded: () => void;
}): () => void {
  const tiers = [meshes.outer, meshes.mid, meshes.inner];
  if (!geo) {
    for (const mesh of tiers) {
      mesh.visible = false;
      disposeMeshTexture(mesh);
    }
    onLoaded();
    return () => {};
  }

  let cancelled = false;
  let innerSeq = 0;
  let timer: number | null = null;
  let lastState: { zoom: number; sizeM: number; targetX: number; targetY: number } | null = null;

  const maxNativeZoom = BASEMAPS[basemapStyle].maxNativeZoom ?? 19;
  const cosLat = Math.max(0.1, Math.cos((geo.lat * Math.PI) / 180));
  const outerZoom = Math.min(maxNativeZoom, cosLat < 0.7 ? 13 : 14);
  const midZoom = Math.min(maxNativeZoom, cosLat < 0.7 ? 15 : 16);

  const paintStaticLayer = (mesh: THREE.Mesh, sizeM: number, zoom: number, canvasPx: number) => {
    mesh.position.set(0, 0, -0.02);
    mesh.scale.set(sizeM, sizeM, 1);
    void renderOsmGroundCanvas(geo.lat, geo.lon, sizeM, zoom, canvasPx, basemapStyle).then((canvas) => {
      if (cancelled) return;
      disposeMeshTexture(mesh);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 4;
      texture.needsUpdate = true;
      const mat = mesh.material as THREE.MeshBasicMaterial;
      mat.map = texture;
      mat.needsUpdate = true;
      mesh.visible = true;
      onLoaded();
    });
  };

  paintStaticLayer(meshes.outer, BASEMAP_OUTER_SIZE_M, outerZoom, 1024);
  paintStaticLayer(meshes.mid, BASEMAP_MID_SIZE_M, midZoom, 2048);

  const refreshDynamicInner = (force = false) => {
    if (cancelled) return;
    const dist = Math.max(camera.position.distanceTo(controls.target), 1);
    const heightPx = Math.max(viewportEl.clientHeight, 200);
    const metersPerPx = (2 * dist * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / heightPx;
    const idealZoom = Math.round(
      Math.log2((EARTH_CIRCUMFERENCE_M * cosLat) / (TILE_SIZE * Math.max(metersPerPx, 0.05) * 1.1)),
    );
    const minDynamicZoom = Math.min(14, maxNativeZoom);
    const zoom = THREE.MathUtils.clamp(idealZoom, minDynamicZoom, maxNativeZoom);
    const targetX = controls.target.x;
    const targetY = controls.target.y;
    const sizeM = THREE.MathUtils.clamp(dist * 4.2, 90, 1400);

    if (
      !force &&
      lastState &&
      lastState.zoom === zoom &&
      Math.hypot(targetX - lastState.targetX, targetY - lastState.targetY) < lastState.sizeM * 0.2 &&
      Math.abs(sizeM - lastState.sizeM) < lastState.sizeM * 0.35
    ) {
      return;
    }

    lastState = { zoom, sizeM, targetX, targetY };
    const seq = ++innerSeq;
    const metersPerTilePx = (EARTH_CIRCUMFERENCE_M * cosLat) / (TILE_SIZE * 2 ** zoom);
    const targetWx = lonToWorldX(geo.lon, zoom) + targetX / metersPerTilePx;
    const targetWy = latToWorldY(geo.lat, zoom) - targetY / metersPerTilePx;
    const targetLat = worldYToLat(targetWy, zoom);
    const targetLon = worldXToLon(targetWx, zoom);

    void renderOsmGroundCanvas(targetLat, targetLon, sizeM, zoom, 2048, basemapStyle).then((canvas) => {
      if (cancelled || seq !== innerSeq) return;
      disposeMeshTexture(meshes.inner);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 4;
      texture.needsUpdate = true;
      const mat = meshes.inner.material as THREE.MeshBasicMaterial;
      mat.map = texture;
      mat.needsUpdate = true;
      meshes.inner.position.set(targetX, targetY, -0.02);
      meshes.inner.scale.set(sizeM, sizeM, 1);
      meshes.inner.visible = true;
      onLoaded();
    });
  };

  refreshDynamicInner(true);

  const onControlsChange = () => {
    if (timer !== null) window.clearTimeout(timer);
    timer = window.setTimeout(() => refreshDynamicInner(false), 140);
  };
  controls.addEventListener("change", onControlsChange);

  return () => {
    cancelled = true;
    controls.removeEventListener("change", onControlsChange);
    if (timer !== null) window.clearTimeout(timer);
  };
}
