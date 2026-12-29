/* Backward-compatible public barrel for the Mission Studio domain. */
export {
  DEFAULT_AREA_RECON_FLIGHT_SETTINGS,
  DEFAULT_MISSION_ORIGIN,
  MISSION_DRONE_COLOR_TOKENS,
  MISSION_DRONE_COLOR_HEX,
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
export { enuPushToAzimuthToMeteorologicalFrom, meteorologicalFromAzimuthToEnuPushTo } from "./wind-direction";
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
  MissionDroneColorToken,
  MissionDroneEntry,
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
  WorldMissionHomeLink,
  ZoneTool,
} from "./mission-types";
export {
  addMissionDroneProfile,
  assignMissionBlock,
  getMissionDroneHome,
  getMissionDroneLand,
  groupMissionDroneHomes,
  groupMissionDroneLands,
  promoteMissionDrone,
  removeMissionDrone,
  selectMissionPrimaryDrone,
  setMissionDroneHome,
  setMissionDroneLand,
  clearMissionDroneLand,
} from "./mission-fleet";
export type { MissionHomeGroup } from "./mission-fleet";
export type { MissionDroneProfileSnapshot } from "./mission-fleet";

export {
  actionCount,
  dist3,
  enuToLngLat,
  getMissionEnd,
  getMissionEndForDrone,
  getMissionHome,
  getMissionHomeDepartures,
  getMissionHomeReturns,
  getMissionStart,
  getMissionStartForDrone,
  isValidGeoOrigin,
  lngLatToEnu,
  missionOrigin,
  polygonAreaM2,
  routeLengthM,
  withMissionOrigin,
} from "./geo-math";
export type { MissionHomeDeparture } from "./geo-math";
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
export type { AreaCapturePathPoint, CameraRayEnu, ReconCameraProfile } from "./area-scan";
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
export { getMissionDroneLandingPoint, getMissionLandingPoint } from "./mission-landing";
export type { MissionLandingPoint } from "./mission-landing";
export { translateMissionGroup } from "./mission-group-transform";
export type { MissionGroupRef } from "./mission-group-transform";
export type {
  SurfaceVector3,
  SurfaceMeshIdentity,
  SurfaceTriangle,
  WorldSurfaceMesh,
  SurfaceMeshErrorCode,
  SurfaceMeshError,
  SurfaceMeshResult,
  SurfaceRay,
  SurfaceRayOptions,
  SurfaceHit,
  SurfaceRayResult,
} from "./exclusion-surface-types";
export { queryWorldSurfaceRay } from "./exclusion-surface-query";
export type {
  ExclusionSolidMesh,
  ExclusionSolidBudget,
  ExclusionSolidDiagnostic,
  SolidValidationResult,
  SolidPointResult,
  SolidSegmentResult,
} from "./exclusion-solid-query";
export {
  validateExclusionSolidMesh,
  classifyExclusionSolidPoint,
  intersectExclusionSolidSegment,
} from "./exclusion-solid-query";

export type {
  PlacementPoint2,
  SelectedSurfacePatch,
  ResolvedNumericMesh,
  PatchResult,
  OffsetResult,
  PlacementDiagnostic,
} from "./exclusion-placement-types";
export {
  selectSurfacePatch,
  surfaceMeshTopology,
  sameSurfaceIdentity,
  triangulatePlacementRing,
  clipSurfaceToConvex,
  clipSurfaceHalfSpace,
  projectedArea,
  SURFACE_WELD_M,
} from "./exclusion-surface-patch";
export { resolveOffsetVolume } from "./exclusion-offset-volume";
export { closeSelectedRoadPatch, buildPlacementEnvelope } from "./exclusion-road-solid";
export type { RoadClosureResult, PlacementEnvelopeResult } from "./exclusion-road-solid";
export {
  missionPointToSurfaceEnu,
  geodeticToSurfaceEnu,
  exclusionTerrainElevation,
} from "./exclusion-coordinate-frame";
export { createMissionGroundSurface } from "./mission-ground-surface";
export type { MissionGroundSurface } from "./mission-ground-surface";
export type {
  ExclusionPlacementRecord,
  ExclusionPlacementZoneInput,
  ExclusionPlacementRecordDiagnostic,
  ExclusionPlacementRecordResult,
  PlacedExclusionQueryOptions,
} from "./exclusion-placement-record";
export { isPointInsidePlacedInclusion, isSegmentInsidePlacedInclusion } from "./inclusion-placement-query";
export type { PlacedPointHitResult, PlacedSegmentHitResult } from "./inclusion-placement-query";
export {
  placementInputKey,
  validateExclusionPlacementRecord,
  placementSourceMatches,
  placedExclusionReady,
  placedExclusionPoint,
  placedExclusionSegment,
} from "./exclusion-placement-record";

export { findTakeoffExclusionConflict, findNoLandingConflict } from "./exclusion-takeoff";
export type { TakeoffExclusionConflict, NoLandingConflict } from "./exclusion-takeoff";
