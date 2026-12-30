/* Pure/local helpers for Cesium overlays and coordinate conversion. Viewer lifecycle stays in mission-scene.tsx. */

import type { Viewer } from "cesium";
import { MISSION_DRONE_COLOR_HEX, type SceneSelection, type StudioMission } from "@/domain/mission-model";

type CesiumNS = typeof import("cesium");

export const MOCK_FOOTPRINT_RENDER_LIFT_M = 2;
// Keep annotation text for close inspection; leave overview space to geometry.
export const WAYPOINT_LABEL_DETAIL_DISTANCE_M = 650;
export const ROUTE_DISTANCE_LABEL_DETAIL_DISTANCE_M = 350;
// Dense scan grids need a sparse label sample, even when viewed up close.
export const MAX_AREA_WAYPOINT_LABELS_PER_AREA = 16;
export const MAX_AREA_DISTANCE_LABELS_PER_AREA = 16;

/* Scene compatibility exports. ENU-to-geodetic conversion is always
   origin-aware: every scene placement and pick resolves through the mission's
   own anchor (`missionOrigin`), never a fixed global site. The domain helper
   keeps the default origin for legacy callers. */
export { enuToLngLat, lngLatToEnu } from "@/domain/mission-model";

/* Scene color tokens — single source of truth for 3D canvas colors.
   Every color resolves from a skytrack-ui CSS var at runtime via themeColor().
   Hex fallbacks below apply ONLY when the var resolves empty (token missing or
   unset) or when Cesium cannot parse the token value (Tailwind v4 tokens are
   oklch(), which Cesium.Color.fromCssColorString rejects — safeColor then
   falls back to the listed hex). The 2D globe/clear color uses --muted; 3D
   scene background is black. Live Cesium theme switching is not wired yet.
   Documented vars (all present in
   skytrack-ui/dist-lib/styles.css :root): --muted (globe base and scene clear
   color), --primary (route/markers/zones/vehicle accents), --destructive (avoid
   zones), --muted-foreground (grid), and --warning (warning overlays).
   Owner-directed Planner-match exceptions: photo frustum cyan #68d7e2
   (Planner photoCamera) and hover emphasis red #ea4335
   (Planner footprintSelected). Existing camera footprint greens and the
   dark vehicle marker with primary accents are intentional. */
const SCENE_FALLBACKS = {
  "--muted": "#f5f6f8",
  "--primary": "#7357FF",
  "--destructive": "#e5484d",
  "--muted-foreground": "#667085",
  "--warning": "#c2410c",
  "--success": "#16a34a",
} as const;

export type SceneToken = keyof typeof SCENE_FALLBACKS;

export function themeColor(varName: SceneToken): string {
  try {
    const raw = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
    if (raw) return raw;
  } catch {
    /* ignore */
  }
  return SCENE_FALLBACKS[varName];
}

/** Parse a theme token for Cesium; falls back to the SCENE_FALLBACKS hex for
    varName when the token is empty or unparsable (e.g. oklch()). */
export function safeColor(Cesium: CesiumNS, raw: string, varName: SceneToken, alpha: number): import("cesium").Color {
  try {
    if (raw) return Cesium.Color.fromCssColorString(raw).withAlpha(alpha);
  } catch {
    /* fall through to hex fallback */
  }
  return Cesium.Color.fromCssColorString(SCENE_FALLBACKS[varName]).withAlpha(alpha);
}

export function missionDroneForAssignment(mission: Pick<StudioMission, "drones">, assignedDroneId?: string | null) {
  if (assignedDroneId === undefined) return mission.drones?.[0];
  if (assignedDroneId === null) return undefined;
  return mission.drones?.find((drone) => drone.id === assignedDroneId);
}

export function missionDroneIdentityColor(
  Cesium: CesiumNS,
  mission: Pick<StudioMission, "drones">,
  assignedDroneId?: string | null,
  alpha = 1,
): import("cesium").Color | undefined {
  const drone = missionDroneForAssignment(mission, assignedDroneId);
  if (!drone) return undefined;
  return safeColor(Cesium, MISSION_DRONE_COLOR_HEX[drone.colorToken], "--primary", alpha);
}

export function getSelectedPhotoId(
  mission: Pick<StudioMission, "waypoints">,
  selection: SceneSelection | null,
): string | null {
  if (selection?.kind !== "waypoint") return null;
  const waypoint = mission.waypoints.find((candidate) => candidate.id === selection.id);
  return waypoint?.actions.some((action) => action.kind === "photo") ? selection.id : null;
}

export function waypointId(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const m = /^ms-wp-(.+)$/.exec(raw);
  return m?.[1] ?? null;
}

export const WAYPOINT_GROUND_GUIDE_ID = "ms-waypoint-ground-guide";
export const WAYPOINT_GROUND_ARROW_WAYPOINT_ID = "ms-waypoint-ground-arrow-waypoint";
export const WAYPOINT_GROUND_ARROW_SURFACE_ID = "ms-waypoint-ground-arrow-surface";
export const WAYPOINT_GROUND_LABEL_ID = "ms-waypoint-ground-label";

export function isWaypointGroundGuideEntity(raw: unknown): boolean {
  return (
    raw === WAYPOINT_GROUND_GUIDE_ID ||
    raw === WAYPOINT_GROUND_ARROW_WAYPOINT_ID ||
    raw === WAYPOINT_GROUND_ARROW_SURFACE_ID ||
    raw === WAYPOINT_GROUND_LABEL_ID
  );
}

export function photoWaypointId(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  for (const prefix of ["ms-photo-base-", "ms-photo-rays-", "ms-photo-hover-footprint-"]) {
    if (raw.startsWith(prefix)) return raw.slice(prefix.length);
  }
  const indexedEntity = /^ms-photo-(?:face|focus-ray|focus-face)-(.+)-\d+$/.exec(raw);
  if (indexedEntity?.[1]) return indexedEntity[1];
  const groundProjection = /^ms-photo-focus-(?:ground|cap|axis|arrow)-(.+)$/.exec(raw);
  return groundProjection?.[1] ?? null;
}

export function zoneId(raw: unknown): { kind: "area" | "avoid"; id: string } | null {
  if (typeof raw !== "string") return null;
  if (/^ms-avoid-(?:height|base)-/.test(raw) || /^ms-area-(?:len|ground-guide)-/.test(raw)) return null;
  const avoid = /^ms-avoid-(?:cap-|top-outline-|outline-|z-)?(.+)$/.exec(raw);
  if (avoid?.[1]) return { kind: "avoid", id: avoid[1] };
  const area = /^ms-area-(?:outline-|scan-)?(.+)$/.exec(raw);
  return area?.[1] ? { kind: "area", id: area[1] } : null;
}

export function avoidHandleId(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const m = /^ms-avoid-height-(.+)$/.exec(raw);
  return m?.[1] ?? null;
}

export function avoidBaseHandleId(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const m = /^ms-avoid-base-(.+)$/.exec(raw);
  return m?.[1] ?? null;
}

export function routeInsertIndex(raw: unknown): number | null {
  if (typeof raw !== "string") return null;
  const m = /^ms-route-insert-(\d+)$/.exec(raw);
  return m ? Number(m[1]) : null;
}

export function pendingPointIndex(raw: unknown): number | null {
  if (typeof raw !== "string") return null;
  const m = /^ms-pending-(\d+)$/.exec(raw);
  return m ? Number(m[1]) : null;
}

export function pendingInsertIndex(raw: unknown): number | null {
  if (typeof raw !== "string") return null;
  const m = /^ms-pending-insert-(\d+)$/.exec(raw);
  return m ? Number(m[1]) : null;
}

/* Segment midpoint marker image (T-016): a white disc with the `+` glyph
   baked in, so the glyph can never slip behind point geometry. Cached per
   resolved primary color; billboards keep constant screen size. */
const plusMarkerCache = new Map<string, string>();
export function plusMarkerImage(primaryCss: string): string {
  const hit = plusMarkerCache.get(primaryCss);
  if (hit) return hit;
  if (typeof document === "undefined") {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="44" height="44" viewBox="0 0 44 44"><circle cx="22" cy="22" r="19" fill="#fff" stroke="${primaryCss}" stroke-width="4"/><path d="M14 22h16M22 14v16" fill="none" stroke="${primaryCss}" stroke-width="5" stroke-linecap="round"/></svg>`;
    const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    plusMarkerCache.set(primaryCss, url);
    return url;
  }
  const s = 44;
  const canvas = document.createElement("canvas");
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const c = s / 2;
    ctx.beginPath();
    ctx.arc(c, c, 19, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = primaryCss;
    ctx.stroke();
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.strokeStyle = primaryCss;
    ctx.beginPath();
    ctx.moveTo(c - 8, c);
    ctx.lineTo(c + 8, c);
    ctx.moveTo(c, c - 8);
    ctx.lineTo(c, c + 8);
    ctx.stroke();
  }
  const url = canvas.toDataURL();
  plusMarkerCache.set(primaryCss, url);
  return url;
}

const minusMarkerCache = new Map<string, string>();
export function minusMarkerImage(accentCss: string): string {
  const hit = minusMarkerCache.get(accentCss);
  if (hit) return hit;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="44" height="44" viewBox="0 0 44 44"><circle cx="22" cy="22" r="19" fill="#fff" stroke="${accentCss}" stroke-width="4"/><path d="M14 22h16" fill="none" stroke="${accentCss}" stroke-width="5" stroke-linecap="round"/></svg>`;
  if (typeof document === "undefined") {
    const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    minusMarkerCache.set(accentCss, url);
    return url;
  }
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 44;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    minusMarkerCache.set(accentCss, url);
    return url;
  }
  if (ctx) {
    ctx.beginPath();
    ctx.arc(22, 22, 19, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = accentCss;
    ctx.stroke();
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.strokeStyle = accentCss;
    ctx.beginPath();
    ctx.moveTo(14, 22);
    ctx.lineTo(30, 22);
    ctx.stroke();
  }
  const url = canvas.toDataURL();
  minusMarkerCache.set(accentCss, url);
  return url;
}

const checkMarkerCache = new Map<string, string>();
export function checkMarkerImage(primaryCss: string): string {
  const hit = checkMarkerCache.get(primaryCss);
  if (hit) return hit;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 44;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.beginPath();
    ctx.arc(22, 22, 19, 0, Math.PI * 2);
    ctx.fillStyle = primaryCss;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(13, 22);
    ctx.lineTo(19, 28);
    ctx.lineTo(31, 16);
    ctx.stroke();
  }
  const url = canvas.toDataURL();
  checkMarkerCache.set(primaryCss, url);
  return url;
}

const droneMarkerCache = new Map<string, string>();
export function droneMarkerImage(accentCss: string): string {
  const hit = droneMarkerCache.get(accentCss);
  if (hit) return hit;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48"><circle cx="24" cy="24" r="21" fill="#171923" stroke="${accentCss}" stroke-width="3"/><g fill="none" stroke="${accentCss}" stroke-width="3" stroke-linecap="round"><path d="M18 18l12 12M30 18L18 30"/><circle cx="16" cy="16" r="4"/><circle cx="32" cy="16" r="4"/><circle cx="16" cy="32" r="4"/><circle cx="32" cy="32" r="4"/></g><circle cx="24" cy="24" r="3" fill="${accentCss}"/></svg>`;
  if (typeof document === "undefined") {
    const image = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    droneMarkerCache.set(accentCss, image);
    return image;
  }
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 48;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.beginPath();
    ctx.arc(24, 24, 21, 0, Math.PI * 2);
    ctx.fillStyle = "#171923";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = accentCss;
    ctx.stroke();
    ctx.strokeStyle = accentCss;
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(18, 18);
    ctx.lineTo(30, 30);
    ctx.moveTo(30, 18);
    ctx.lineTo(18, 30);
    ctx.stroke();
    const markerCorners: readonly (readonly [number, number])[] = [
      [16, 16],
      [32, 16],
      [16, 32],
      [32, 32],
    ];
    for (const [x, y] of markerCorners) {
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(24, 24, 3, 0, Math.PI * 2);
    ctx.fillStyle = accentCss;
    ctx.fill();
  }
  const image = canvas.toDataURL();
  droneMarkerCache.set(accentCss, image);
  return image;
}

/** Hover minus badge removed (T-016): click-again on a selected authored
   waypoint deletes via the LEFT_CLICK handler below. `ms-wp-remove-<id>`
   entities no longer exist; waypointId matching needs no ordering guard. */

const SEARCH_RESULT_ENTITY_ID = "ms-search-result";

/* Search-result pin: a camera aid, never mission geometry. Idempotent —
   always removes the previous pin first. Callers must keep it out of camera
   pivots, fits, and mission state; the mission entity sync re-adds it after
   its removeAll wipe. */
export function syncSearchMarkerEntities(
  viewer: Viewer,
  Cesium: CesiumNS,
  marker: { latitude: number; longitude: number; label: string } | null | undefined,
  groundElevationM?: number,
): void {
  if (viewer.isDestroyed()) return;
  viewer.entities.removeById(SEARCH_RESULT_ENTITY_ID);
  if (!marker) return;
  const groundElevation =
    groundElevationM ??
    viewer.scene.globe.getHeight(Cesium.Cartographic.fromDegrees(marker.longitude, marker.latitude)) ??
    0;
  viewer.entities.add({
    id: SEARCH_RESULT_ENTITY_ID,
    position: Cesium.Cartesian3.fromDegrees(marker.longitude, marker.latitude, groundElevation + 1.5),
    point: {
      pixelSize: 13,
      color: safeColor(Cesium, themeColor("--primary"), "--primary", 1),
      outlineColor: Cesium.Color.WHITE,
      outlineWidth: 2.5,
      disableDepthTestDistance: Number.POSITIVE_INFINITY,
    },
    label: {
      text: marker.label,
      font: "600 12px system-ui, sans-serif",
      fillColor: Cesium.Color.WHITE,
      outlineColor: Cesium.Color.BLACK.withAlpha(0.75),
      outlineWidth: 2,
      style: Cesium.LabelStyle.FILL_AND_OUTLINE,
      pixelOffset: new Cesium.Cartesian2(0, -24),
      disableDepthTestDistance: Number.POSITIVE_INFINITY,
      showBackground: true,
      backgroundColor: Cesium.Color.BLACK.withAlpha(0.55),
    },
  });
  viewer.scene.requestRender();
}
