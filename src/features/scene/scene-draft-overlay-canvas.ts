import type { Viewer } from "cesium";

type CesiumNS = typeof import("cesium");
const MAX_CANVAS_EXTENT_PX = 8192;
type OverlayCanvasInput = {
  viewer: Viewer;
  Cesium: CesiumNS;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
};

export function renderDraftOverlayCanvas({ viewer, Cesium, canvas, ctx }: OverlayCanvasInput): void {
  const dpr = window.devicePixelRatio || 1;
  const width = canvas.parentElement?.clientWidth || canvas.clientWidth;
  const height = canvas.parentElement?.clientHeight || canvas.clientHeight;
  if (width <= 0 || height <= 0) return;
  const pixelWidth = Math.min(MAX_CANVAS_EXTENT_PX, Math.round(width * dpr));
  const pixelHeight = Math.min(MAX_CANVAS_EXTENT_PX, Math.round(height * dpr));
  if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
  if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
  ctx.setTransform(pixelWidth / width, 0, 0, pixelHeight / height, 0, 0);
  ctx.clearRect(0, 0, width, height);

  const entities = viewer.entities.values.filter((entity) =>
    /^ms-pending-(?:\d+|insert-\d+|remove|check)$/.test(entity.id),
  );
  if (!entities.length) return;
  const time = viewer.clock.currentTime;
  const byId = new Map(entities.map((entity) => [entity.id, entity]));
  const remove = byId.get("ms-pending-remove");
  const removePosition = remove?.position?.getValue(time);
  const zoneMarker = entities.find((entity) => entity.point);
  const project = (entity: (typeof entities)[number]) => {
    const position = entity.position?.getValue(time);
    if (!position) return undefined;
    const screen = Cesium.SceneTransforms.worldToWindowCoordinates(viewer.scene, position);
    return screen ? { x: screen.x, y: screen.y } : undefined;
  };
  const drawDisc = (x: number, y: number, radius: number, fill: string, stroke: string, lineWidth: number) => {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = lineWidth;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  };
  const markerColor = (entity: (typeof entities)[number]) => {
    const color = entity.point?.outlineColor?.getValue(time);
    return color?.toCssColorString?.() ?? "#3b82f6";
  };

  for (const entity of entities) {
    if (/^ms-pending-\d+$/.test(entity.id) && entity.point && entity.show !== false) {
      const position = entity.position?.getValue(time);
      if (remove?.show === true && removePosition && position && Cesium.Cartesian3.equals(position, removePosition))
        continue;
      const point = project(entity);
      if (point) drawDisc(point.x, point.y, 4.5, "#fff", markerColor(entity), 2);
    }
    if (entity.show !== true) continue;
    const point = project(entity);
    if (!point) continue;
    if (entity.id.startsWith("ms-pending-insert-")) {
      drawDisc(point.x, point.y, 12, "#fff", markerColor(zoneMarker ?? entity), 2);
      ctx.fillStyle = markerColor(zoneMarker ?? entity);
      ctx.font = "600 18px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("+", point.x, point.y);
    } else if (entity.id === "ms-pending-remove") {
      drawDisc(point.x, point.y, 11, "#fff", markerColor(zoneMarker ?? entity), 2);
      ctx.fillStyle = markerColor(zoneMarker ?? entity);
      ctx.font = "600 18px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("−", point.x, point.y);
    } else if (entity.id === "ms-pending-check") {
      const color = markerColor(zoneMarker ?? entity);
      drawDisc(point.x, point.y, 14, color, "#fff", 2);
      ctx.fillStyle = "#fff";
      ctx.font = "600 16px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("✓", point.x, point.y);
    }
  }
}

export function installDraftOverlayCanvas(viewer: Viewer, Cesium: CesiumNS, canvas: HTMLCanvasElement): () => void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => undefined;
  const remove = viewer.scene.postRender.addEventListener(() => {
    if (!viewer.isDestroyed()) renderDraftOverlayCanvas({ viewer, Cesium, canvas, ctx });
  });
  return () => remove();
}
