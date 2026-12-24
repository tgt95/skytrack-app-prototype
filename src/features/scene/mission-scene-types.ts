import type { CameraViewSource } from "@/shared/camera-view-basis";
import type { AvoidZone, MissionArea, SceneSelection, SceneTool, StudioMission } from "@/domain/mission-model";
import type { MissionBasemapStyle } from "./basemaps";
import type { SimPlan } from "@/features/simulation/simulation";
import type { PreviewDronePose } from "@/features/simulation/mission-preview-model";

export interface MissionSceneHandle extends CameraViewSource {
  /** Return the screen-space bounds of the mission waypoint field. */
  getMissionScreenBounds: () => { left: number; top: number; right: number; bottom: number } | null;
  /** Project mission-relative ENU positions through the current Cesium camera. */
  projectWindEnuPoints: (points: readonly { x: number; y: number; z: number }[]) => ({ x: number; y: number } | null)[];
  subscribeCameraChanged: (listener: () => void) => () => void;
  subscribeFollowDroneYawChanged: (listener: (enabled: boolean) => void) => () => void;
  downloadMapImage: () => boolean;
  resetCamera: () => void;
  /** Enable or disable the third-person drone-follow camera for the active simulation. */
  setFollowDroneYaw: (enabled: boolean) => void;
  /** Choose which fleet drone ID the follow camera tracks (null follows the primary drone). */
  setFollowDroneId?: (droneId: string | null) => void;
  focusVehicle: () => void;
  focusPoint: (p: { x: number; y: number; z: number }) => void;
  flyToLocation: (location: { latitude: number; longitude: number }) => void;
  zoomBy: (factor: number) => void;
  /** Snap to a top-down view preserving the current scene center and range. */
  snapTopDown: () => void;
  isEditDragActive: () => boolean;
  cancelEditDrag: () => void;
}

export type SceneReadiness = "loading" | "ready" | "error" | "without-3d";

export interface MissionWorldModelSource {
  assetId?: string;
  blob?: Blob | null;
  error?: string | null;
  loading?: boolean;
  worldTransform?: {
    groundOffsetX: number;
    groundOffsetY: number;
    groundOffsetZ: number;
    groundRollDeg: number;
    groundTiltDeg: number;
    groundYawDeg: number;
    scale: number;
    northDeg: number;
  };
}

export interface MissionSceneProps {
  mission: StudioMission;
  tool: SceneTool;
  selection: SceneSelection | null;
  simActive: boolean;
  /** True only while the Simulation playback clock is running. */
  simulationRunning?: boolean;
  clockRef: { current: number };
  previewPositionRef: { current: { x: number; y: number; z: number } | null };
  previewFleetPositionsRef?: { current: PreviewDronePose[] };
  previewCaptureRef: { current: string | null };
  plan: SimPlan | null;
  reducedMotion: boolean;
  showPhotoMarkers?: boolean;
  showCameraFootprint?: boolean;
  footprintOpacity?: number;
  /** Show photogrammetry Area floor while its geometry is being edited. */
  showAreaSurface?: boolean;
  /** Search-result pin (label aid at the selected site): rendered at the
      geocoder result after the mission origin moves there. Must not feed
      camera pivots, fits, or mission state. */
  searchMarker?: { latitude: number; longitude: number; label: string } | null;
  /** Active basemap style for Photogrammetry 2D and non-blank legacy 3D Worlds. */
  basemap?: MissionBasemapStyle;
  /** Browser-local imported GLB World, resolved by the Studio route. */
  worldModel?: MissionWorldModelSource;
  pendingPoints: { x: number; y: number; z?: number }[];
  pendingShape: "polygon" | "cylinder";
  draftCursor: { x: number; y: number } | null;
  closeDraftAtStart: boolean;
  draftAreaSettings: Pick<MissionArea, "lineSpacingM" | "orientationDeg" | "paddingM">;
  draftAvoidSettings: Pick<AvoidZone, "type" | "heightM" | "clearanceM">;
  /** Draft drawing altitude in meters (ruler value). Draft-only: never written
      to the mission until a draw commits. */
  drawingAltM: number;
  /** Show the translucent drawing plane at drawingAltM (draw tools only). */
  planeVisible: boolean;
  onPickWaypoint: (id: string) => void;
  onPickZone: (kind: "area" | "avoid", id: string) => void;
  onClearSelection: () => void;
  onScenePoint: (p: { x: number; y: number; z?: number }) => void;
  onDraftHover: (p: { x: number; y: number } | null, nearStart: boolean) => void;
  onClosePending: () => void;
  onInsertWaypoint: (beforeIndex: number, point: { x: number; y: number }, z: number) => void;
  onRemoveWaypoint: (id: string) => void;
  onWaypointAltitudeChange: (id: string, z: number) => void;
  onWaypointPositionChange: (id: string, x: number, y: number) => void;
  onAvoidHeightChange: (id: string, heightM: number) => void;
  onPendingPositionChange?: (index: number, x: number, y: number) => void;
  onPendingAltitudeChange?: (index: number, z: number) => void;
  onInsertPendingPoint?: (index: number, point: { x: number; y: number; z: number }) => void;
  onRemovePendingPoint?: (index: number) => void;
  onReadinessChange: (readiness: SceneReadiness) => void;
}

declare global {
  interface Window {
    CESIUM_BASE_URL: string;
    __missionStudio?: Record<string, unknown>;
  }
}
