/* Backward-compatible public barrel for the Mission Studio domain. */
export {
  DEFAULT_AREA_RECON_FLIGHT_SETTINGS,
  DEFAULT_MISSION_ORIGIN,
  DEFAULT_RECON_FLIGHT_SETTINGS,
  DEFAULT_WIND_ENVIRONMENT,
  WIND_AIR_DENSITY_KG_M3,
  WIND_CD_AREA_M2,
  MOCK_RECON_CAMERA_PROFILE,
  SAFETY_OPTIONS,
  VEHICLES,
  WORLDS,
  actionLabel,
  emptyMission,
  isZoneTool,
  getAreaFlightAltitudeM,
  safetyModeOf,
  equivalentWindSpeedFromForce,
  normalizeWindEnvironment,
  windEnvironmentOf,
  uid,
  vehicleSpecOf,
  zoneKindForTool,
  zoneKindOf,
} from "./mission-types";
export {
  enuPushToAzimuthToMeteorologicalFrom,
  meteorologicalFromAzimuthToEnuPushTo,
} from "./wind-direction";
export {
  createGimbalAngleAction,
  createReconCaptureActions,
  doesGimbalActionAffectWaypoint,
  ensureAreaReconGimbalAction,
  getEffectiveGimbalAnglesByAction,
} from "./mission-gimbal";
export type { GimbalAngles } from "./mission-gimbal";
export {
  appendMissionSequenceItem,
  getMissionRouteWaypoints,
  getMissionRoutes,
  getMissionSequence,
  normalizeMissionAIWorkflows,
  normalizeMissionRoutes,
  reorderWaypoints,
  removeMissionSequenceItem,
  renumber,
} from "./mission-sequence";
export type {
  AIWorkflowActionKind,
  AIWorkflowBranch,
  AIWorkflowDroneAction,
  AvoidZone,
  CameraActionKind,
  EnuPoint,
  EnuVec,
  GeoAttribution,
  GeoOrigin,
  MissionArea,
  MissionZoneKind,
  MissionAIWorkflow,
  MissionRouteMeta,
  MissionSequenceItem,
  MissionTerrainLayer,
  MissionMapBuilding,
  MissionMapBuildingPolygon,
  MissionMapLandmark,
  MissionMapTree,
  MissionMapSceneLayer,
  PolyZone,
  ReconFlightSettings,
  SafetyMode,
  SceneSelection,
  SceneTool,
  StudioMission,
  ValidationIssue,
  VehicleSpec,
  Waypoint,
  WaypointAction,
  WindControlMode,
  WindEnvironmentSettings,
  ZoneTool,
} from "./mission-types";

export {
  actionCount,
  dist3,
  enuToLngLat,
  getMissionEnd,
  getMissionHome,
  getMissionStart,
  isValidGeoOrigin,
  lngLatToEnu,
  missionOrigin,
  polygonAreaM2,
  routeLengthM,
  withMissionOrigin,
} from "./geo-math";
export {
  circleFootprint,
  generateAreaCapturePath,
  generateAreaScan,
  generateAreaTraversal,
  getAreaPhotoSpacingM,
  getAreaScanSpacingM,
  getMockCameraRayEnu,
  getMockReconGsdCmPerPx,
  getMockReconNadirFootprintM,
  projectMockReconFootprintToGround,
  getReconOverlapSpacingM,
  isValidRing,
} from "./area-scan";
export type {
  AreaCapturePathPoint,
  CameraRayEnu,
  ReconCameraProfile,
} from "./area-scan";
export { resolveReconCameraSpec } from "./recon-camera";
export {
  avoidBaseM,
  avoidHasVolume,
  avoidTopM,
  countDetours,
  detourAroundAvoid,
  isAuthoredWaypoint,
  withAvoidDetours,
} from "./avoid-detour";
export {
  missionFromSnapshot,
  normalizeMissionMapSceneLayer,
  simGate,
  snapshotOf,
  validateMission,
} from "./mission-validation";
export { missionFromCode, missionToCode } from "./mission-serialization";
export { getMissionLandingPoint } from "./mission-landing";
export type { MissionLandingPoint } from "./mission-landing";
export { translateMissionGroup } from "./mission-group-transform";
export type { MissionGroupRef } from "./mission-group-transform";
