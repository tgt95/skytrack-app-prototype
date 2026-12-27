/* Core Mission Studio domain types, defaults, and shared model helpers. */
import type { MissionZoneKind, ZoneTool } from "./mission-zone-types";
export { isZoneTool, zoneKindForTool, zoneKindOf, type MissionZoneKind, type ZoneTool } from "./mission-zone-types";

export interface EnuPoint {
  x: number;
  y: number;
}
export interface EnuVec extends EnuPoint {
  z: number;
}
/** Per-mission geographic origin (latitude/longitude, degrees) anchoring the
    local ENU frame to the globe. Optional for backward compatibility: missions
    without one use `DEFAULT_MISSION_ORIGIN` (the legacy fixed mock site).
    Changing origin never mutates local x/y coordinates; only the
    ENU-to-geodetic conversion moves, so whole-mission geometry relocates as
    one unit. Never shared or mutated globally across missions. */
export interface GeoOrigin {
  lat: number;
  lng: number;
  /** Provider credit captured when this site was selected by address search. */
  attribution?: GeoAttribution;
}
export interface GeoAttribution {
  label: string;
  href: string;
}
/** Elevation grid used to shape the globe inside its georeferenced coverage. */
export interface MissionTerrainLayer {
  sourceFileName: string;
  center: { lat: number; lon: number };
  bbox: [west: number, south: number, east: number, north: number];
  widthM: number;
  gridSize: number;
  elevationsM: number[];
  baseElevationM: number;
  sourceResolutionM?: number;
  sourceName?: string;
  horizontalReference: string;
  verticalReference: string;
}

export interface MissionMapBuildingPolygon {
  outer: [number, number][];
  holes: [number, number][][];
}

/** Display-only building footprints extruded from a georeferenced scene file. */
export interface MissionMapBuilding {
  id: string;
  name: string;
  heightM: number;
  heightLabel: "verified" | "estimated" | "review" | "unknown";
  polygons: MissionMapBuildingPolygon[];
}

export interface MissionMapLandmark {
  id: string;
  name: string;
  localModelPath: string;
  xM: number;
  yM: number;
  baseElevationM: number;
  rotationDeg: number;
  scale: number;
  heightM: number;
  attribution?: string;
}

/** Lightweight, display-only tree geometry parsed from a georeferenced scene. */
export interface MissionMapTree {
  id: string;
  xM: number;
  yM: number;
  heightM: number;
  canopyRadiusM: number;
}

export interface MissionMapSceneLayer {
  sourceFileName: string;
  coordinateFrame: "mission-enu";
  center: { lat: number; lon: number };
  bbox: [west: number, south: number, east: number, north: number];
  widthM: number;
  horizontalReference: string;
  verticalReference: "unverified";
  buildings: MissionMapBuilding[];
  landmarks: MissionMapLandmark[];
  trees?: MissionMapTree[];
}

/** Legacy fixed demo site (Redlands, California). Default origin for missions without one. */
export const DEFAULT_MISSION_ORIGIN: GeoOrigin = {
  lat: 34.0511,
  lng: -117.1645,
};

export type CameraActionKind = "photo" | "video-start" | "video-stop" | "lidar-scan" | "gimbal-angle" | "stop-turn";

export interface ReconFlightSettings {
  enabled: boolean;
  altitudeM: number;
  frontOverlapPct: number;
  sideOverlapPct: number;
  gimbalPitchDeg: number;
  flightSpeedMS: number;
  flightPattern: "single" | "double";
  terrainAwareness: boolean;
}

export const DEFAULT_RECON_FLIGHT_SETTINGS: ReconFlightSettings = {
  enabled: false,
  altitudeM: 30,
  frontOverlapPct: 50,
  sideOverlapPct: 50,
  gimbalPitchDeg: -90,
  flightSpeedMS: 8,
  flightPattern: "single",
  terrainAwareness: false,
};

/** New 2D Area scans start with Recon enabled; Route Recon remains opt-in. */
export const DEFAULT_AREA_RECON_FLIGHT_SETTINGS: ReconFlightSettings = {
  ...DEFAULT_RECON_FLIGHT_SETTINGS,
  enabled: true,
};

/** Existing Recon summary inputs. Missing sensor height becomes a square-FOV assumption. */
export const MOCK_RECON_CAMERA_PROFILE = {
  sensorWidthMm: 17.3,
  focalLengthMm: 12.3,
  resolutionWidthPx: 5280,
} as const;

export interface WaypointAction {
  id: string;
  kind: CameraActionKind;
  label: string;
  /** Stationary hold before following actions, in seconds. */
  durationS?: number;
  /** Legacy per-action pitch, retained when hydrating older snapshots. */
  gimbalPitchDeg?: number;
  gimbalRollDeg?: number;
  gimbalYawDeg?: number;
}

export type AIWorkflowActionKind = "camera-trigger" | "spray";
export type AIWorkflowBranch = "if" | "else";

export interface AIWorkflowDroneAction {
  id: string;
  kind: AIWorkflowActionKind;
  mode: "snapshot" | "recording-on" | "recording-off" | "start" | "stop";
}

/** Local prototype configuration for an AI decision segment between two
    mission waypoints. It stores references/configuration only; no model runs. */
export interface MissionAIWorkflow {
  id: string;
  label: string;
  sequenceType: "route" | "area";
  sequenceId: string;
  startWaypointId: string;
  /** Null means the workflow is waiting for an end waypoint to be selected. */
  stopWaypointId: string | null;
  startAfterActionId: string | null;
  modelId: string | null;
  objectClass: string;
  confidenceScore: number;
  ifActions: AIWorkflowDroneAction[];
  elseActions: AIWorkflowDroneAction[];
}

export interface Waypoint extends EnuVec {
  id: string;
  seq: number;
  actions: WaypointAction[];
  /** ID of the Route block this waypoint belongs to. */
  routeId?: string;
  /** Area/avoid waypoints remain distinguishable from points authored by pilot. */
  generatedByArea?: string;
  generatedByAvoid?: string;
  /** Explicit per-point height edit that survives Area/Avoid regeneration. */
  altitudeOverrideM?: number;
}

export interface PolyZone {
  id: string;
  label: string;
  points: EnuPoint[];
  /** Authoring shape. `points` remains its sampled footprint boundary ring. */
  shape?: "polygon" | "cylinder";
  center?: EnuPoint;
  radiusM?: number;
}

export interface MissionArea extends PolyZone {
  /** Mission-local drone assignment; null means draft/unassigned. */
  assignedDroneId?: string | null;
  lineSpacingM?: number;
  orientationDeg?: number;
  paddingM?: number;
  scanLines?: EnuPoint[][];
  /** Saved drawing-base altitude (m, >= 0). Footprint renders at this height.
      Absent/legacy means ground (0). Draft ruler never mutates this. */
  baseAltM?: number;
  reconnaissance?: ReconFlightSettings;
}

/** Flight height for an Area scan. Photogrammetry missions use the saved
    reconnaissance flight altitude; legacy 3D missions keep take-off behavior. */
export function getAreaFlightAltitudeM(
  area: Pick<MissionArea, "baseAltM" | "reconnaissance">,
  takeoffAltitudeM: number,
  worldType: "2D" | "3D" = "3D",
): number {
  const baseAltitudeM = Math.max(0, area.baseAltM ?? 0);
  if (worldType === "2D") {
    return area.reconnaissance?.altitudeM ?? DEFAULT_RECON_FLIGHT_SETTINGS.altitudeM;
  }
  return Math.max(baseAltitudeM, takeoffAltitudeM);
}
export interface AvoidZone extends PolyZone {
  placement?: import("./exclusion-placement-record").ExclusionPlacementRecord;
  /** Missing legacy value means exclusion. */
  zoneKind?: MissionZoneKind;
  heightM?: number;
  clearanceM?: number;
  /** Height extrudes from base; absent legacy base means ground. */
  baseAltM?: number;
  /** Obstacle or People / Privacy. */
  type?: "obstacle" | "privacy";
}

export interface MissionRouteMeta {
  id: string;
  label: string;
  /** Mission-local drone assignment; null means draft/unassigned. */
  assignedDroneId?: string | null;
  targetSpeedMS?: number;
  reconnaissance?: ReconFlightSettings;
}

export interface MissionSequenceItem {
  type: "route" | "area";
  id: string;
}

export interface WorldMissionHomeLink {
  worldId: string;
  revision: number;
  groundElevationM: number;
}

export const MISSION_DRONE_COLOR_TOKENS = [
  "blue",
  "orange",
  "green",
  "magenta",
  "cyan",
  "purple",
  "yellow",
  "red",
  "teal",
  "pink",
  "lime",
  "indigo",
] as const;

export type MissionDroneColorToken = (typeof MISSION_DRONE_COLOR_TOKENS)[number];

export const MISSION_DRONE_COLOR_HEX: Record<MissionDroneColorToken, string> = {
  blue: "#2563eb",
  orange: "#ea580c",
  green: "#16a34a",
  magenta: "#c026d3",
  cyan: "#0891b2",
  purple: "#7c3aed",
  yellow: "#ca8a04",
  red: "#dc2626",
  teal: "#0f766e",
  pink: "#db2777",
  lime: "#4d7c0f",
  indigo: "#4338ca",
};

export interface MissionDroneEntry {
  /** Stable ID scoped to this mission; never use Workspace profile ID here. */
  id: string;
  profileId?: string;
  name: string;
  airframe: string;
  colorToken: MissionDroneColorToken;
  /** Optional per-drone launch/return point in mission ENU. Absent falls back to mission.spawn. */
  home?: EnuPoint;
  /** Optional surface elevation (m) snapped from the 3D World when placing Home. */
  homeElevationM?: number;
  /** Optional per-drone landing point in mission ENU. Absent automatically returns to Home. */
  land?: EnuPoint;
  /** Optional surface elevation (m) snapped from the 3D World when placing Land. */
  landElevationM?: number;
}

export interface StudioMission {
  id: string;
  name: string;
  world: string;
  /** Mission authoring mode selected in Create Mission. Legacy missions default to 3D. */
  worldType?: "2D" | "3D";
  /** Stable link to a workspace 3D World; legacy missions keep only the label. */
  worldId?: string;
  /** Calibration revision that positioned Home; absent for manual and legacy Home points. */
  worldHome?: WorldMissionHomeLink;
  vehicle: string;
  /** Stable link to a workspace Drone profile; absent on legacy snapshots. */
  droneId?: string;
  /** Mission-local fleet; index 0 is the primary drone. */
  drones?: MissionDroneEntry[];
  spawn: EnuPoint;
  takeoffAltM: number;
  targetSpeedMS: number;
  returnHomeOnEnd: boolean;
  cameraSafetyCheck: boolean;
  /** Global avoidance behavior (Figma 607:18957 “Safety options”). Optional:
      absent means obstacle avoidance; flows through snapshots/undo as part of
      the mission object. */
  safetyMode?: SafetyMode;
  /** Mission-wide visual wind field. Missing legacy data resolves to OFF. */
  windEnvironment?: WindEnvironmentSettings;
  routes?: MissionRouteMeta[];
  /** User-created Route/Area block order. Missing means legacy Route-first order. */
  sequenceOrder?: MissionSequenceItem[];
  /** AI workflow mock configurations, persisted with the mission. */
  aiWorkflows?: MissionAIWorkflow[];
  waypoints: Waypoint[];
  areas: MissionArea[];
  avoids: AvoidZone[];
  /** Geographic anchor of the local ENU frame. Absent means
      `DEFAULT_MISSION_ORIGIN` (legacy missions). Local x/y stay unchanged
      when this moves; only geodetic placement moves. */
  origin?: GeoOrigin;
  /** Optional terrain display layer; it does not alter mission altitude calculations. */
  terrainLayer?: MissionTerrainLayer;
  /** Optional scene buildings; geometry and estimated heights are display-only. */
  mapSceneLayer?: MissionMapSceneLayer;
}

export type SafetyMode = "obstacle" | "privacy" | "off";

export type WindControlMode = "force" | "equivalent-speed";

export interface WindEnvironmentSettings {
  enabled: boolean;
  controlBy: WindControlMode;
  forceN: number;
  speedMS: number;
  /** Persisted ENU Push TO angle. UI adapts this to meteorological FROM bearing. */
  azimuthDeg: number;
  /** Vertical particle-flow angle; positive means upward flow. */
  elevationDeg: number;
}

export const DEFAULT_WIND_ENVIRONMENT: WindEnvironmentSettings = {
  enabled: false,
  controlBy: "equivalent-speed",
  forceN: 0.5,
  speedMS: 6,
  azimuthDeg: 270,
  elevationDeg: 0,
};

export const WIND_AIR_DENSITY_KG_M3 = 1.225;
export const WIND_CD_AREA_M2 = 0.06;

export function equivalentWindSpeedFromForce(forceN: number): number {
  const force = Math.min(20, Math.max(0, Number.isFinite(forceN) ? forceN : 0));
  return Math.sqrt((2 * force) / (WIND_AIR_DENSITY_KG_M3 * WIND_CD_AREA_M2));
}

export const SAFETY_OPTIONS: { value: SafetyMode; label: string }[] = [
  { value: "obstacle", label: "Obstacle avoidance" },
  { value: "privacy", label: "People / Privacy" },
  { value: "off", label: "Off" },
];

export function safetyModeOf(mission: StudioMission): SafetyMode {
  return mission.safetyMode ?? "obstacle";
}

export function windEnvironmentOf(mission: Pick<StudioMission, "windEnvironment">): WindEnvironmentSettings {
  return mission.windEnvironment ?? DEFAULT_WIND_ENVIRONMENT;
}

export function normalizeWindEnvironment(value: unknown): WindEnvironmentSettings {
  if (typeof value !== "object" || value === null) {
    return { ...DEFAULT_WIND_ENVIRONMENT };
  }
  const raw = value as Partial<WindEnvironmentSettings>;
  const bounded = (candidate: unknown, fallback: number, min: number, max: number) =>
    typeof candidate === "number" && Number.isFinite(candidate) ? Math.min(max, Math.max(min, candidate)) : fallback;
  return {
    enabled: raw.enabled === true,
    controlBy: raw.controlBy === "force" ? "force" : "equivalent-speed",
    forceN: bounded(raw.forceN, DEFAULT_WIND_ENVIRONMENT.forceN, 0, 20),
    speedMS: bounded(raw.speedMS, DEFAULT_WIND_ENVIRONMENT.speedMS, 0, 20),
    azimuthDeg: bounded(raw.azimuthDeg, DEFAULT_WIND_ENVIRONMENT.azimuthDeg, 0, 360),
    elevationDeg: bounded(raw.elevationDeg, DEFAULT_WIND_ENVIRONMENT.elevationDeg, -90, 90),
  };
}

export interface VehicleSpec {
  id: string;
  label: string;
  supportsVideo: boolean;
  supportsLidar: boolean;
  note: string;
}

export const WORLDS = ["Blank space", "Courtyard block", "Rooftop pad", "Rolling hills", "Mountain ridge"] as const;

export const VEHICLES: VehicleSpec[] = [
  {
    id: "x500-livox",
    label: "Drone x500 Livox Mid 360",
    supportsVideo: false,
    supportsLidar: true,
    note: "LiDAR mapping rig — photo + LiDAR scan only, no video recording.",
  },
  {
    id: "mavic-3e",
    label: "DJI Mavic 3E",
    supportsVideo: true,
    supportsLidar: false,
    note: "Mechanical-shutter camera — photo + video, no LiDAR.",
  },
  {
    id: "generic-quad",
    label: "Generic Quad X4",
    supportsVideo: true,
    supportsLidar: true,
    note: "Reference airframe — supports photo, video, and LiDAR capture.",
  },
];

export function vehicleSpecOf(label: string): VehicleSpec | undefined {
  return VEHICLES.find((v) => v.label === label);
}

export type SceneTool = "select" | "home" | "land" | "area" | "route" | ZoneTool;

export interface SceneSelection {
  kind: "waypoint" | "area" | "avoid" | "spawn";
  id: string;
}

export interface ValidationIssue {
  id: string;
  level: "error" | "warning";
  message: string;
  target?: SceneSelection;
}

let uidCounter = 0;
export function uid(prefix: string): string {
  uidCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${uidCounter}`;
}

/** Rebuild nested Recon settings from supported fields so old snapshots cannot
    keep exporting removed or unknown options such as `gridAngleDeg`. */
export function canonicalizeReconSettings<T extends { reconnaissance?: ReconFlightSettings }>(item: T): T {
  const canonical = { ...item };
  const reconnaissance = reconSettingsFrom(item.reconnaissance);
  if (reconnaissance) canonical.reconnaissance = reconnaissance;
  else delete canonical.reconnaissance;
  return canonical;
}

export function emptyMission(): StudioMission {
  return {
    id: uid("mission"),
    name: "Untitled mission",
    world: WORLDS[0],
    worldType: "3D",
    vehicle: VEHICLES.find((vehicle) => vehicle.id === "x500-livox")?.label ?? "Drone x500 Livox Mid 360",
    spawn: { x: 0, y: -18 },
    takeoffAltM: 12,
    targetSpeedMS: 2,
    returnHomeOnEnd: true,
    cameraSafetyCheck: true,
    windEnvironment: { ...DEFAULT_WIND_ENVIRONMENT },
    routes: [],
    waypoints: [],
    areas: [],
    avoids: [],
  };
}

export function actionLabel(kind: CameraActionKind): string {
  switch (kind) {
    case "photo":
      return "Photo capture";
    case "video-start":
      return "Camera Start recording";
    case "video-stop":
      return "Camera Stop recording";
    case "lidar-scan":
      return "LiDAR scan";
    case "gimbal-angle":
      return "Gimbal angle";
    case "stop-turn":
      return "Stop & Turn";
  }
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
export function reconSettingsFrom(
  value: unknown,
  enabledFallback = DEFAULT_RECON_FLIGHT_SETTINGS.enabled,
): ReconFlightSettings | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const raw = value as Partial<ReconFlightSettings>;
  const bounded = (candidate: unknown, fallback: number, min: number, max: number) =>
    typeof candidate === "number" && Number.isFinite(candidate) ? Math.min(max, Math.max(min, candidate)) : fallback;
  return {
    enabled: typeof raw.enabled === "boolean" ? raw.enabled : enabledFallback,
    altitudeM: bounded(raw.altitudeM, DEFAULT_RECON_FLIGHT_SETTINGS.altitudeM, 2, 500),
    frontOverlapPct: bounded(raw.frontOverlapPct, DEFAULT_RECON_FLIGHT_SETTINGS.frontOverlapPct, 0, 95),
    sideOverlapPct: bounded(raw.sideOverlapPct, DEFAULT_RECON_FLIGHT_SETTINGS.sideOverlapPct, 0, 95),
    gimbalPitchDeg: bounded(raw.gimbalPitchDeg, DEFAULT_RECON_FLIGHT_SETTINGS.gimbalPitchDeg, -90, 0),
    flightSpeedMS: bounded(raw.flightSpeedMS, DEFAULT_RECON_FLIGHT_SETTINGS.flightSpeedMS, 0.5, 20),
    flightPattern: raw.flightPattern === "double" ? "double" : "single",
    terrainAwareness:
      typeof raw.terrainAwareness === "boolean" ? raw.terrainAwareness : DEFAULT_RECON_FLIGHT_SETTINGS.terrainAwareness,
  };
}
