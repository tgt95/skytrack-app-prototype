import { validPlacementZoneArray } from "./exclusion-placement-record";
import { stopTurnDuration } from "./mission-action-time";
import {
  canonicalizeReconSettings,
  normalizeWindEnvironment,
  type AvoidZone,
  type CameraActionKind,
  type MissionArea,
  type MissionMapSceneLayer,
  type MissionSequenceItem,
  type StudioMission,
  type ValidationIssue,
  type Waypoint,
  type WaypointAction,
} from "./mission-types";
import { normalizeMissionRoutes } from "./mission-sequence";
import { actionCount, isValidGeoOrigin } from "./geo-math";
import { generateAreaScan, isValidRing, type ReconCameraProfile } from "./area-scan";
import { validateZoneRules } from "./mission-zone-validation";
import { validateMissionDroneAssignments } from "./mission-drone-validation";

type SnapshotCameraProfileResolver = (area: MissionArea, mission: StudioMission) => ReconCameraProfile;
type SnapshotOptions = { cameraProfile?: ReconCameraProfile; cameraProfileForArea?: SnapshotCameraProfileResolver };

export function validateMission(mission: StudioMission): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const normalized = normalizeMissionRoutes(mission);
  if (mission.waypoints.length === 0) {
    issues.push({
      id: "empty",
      level: "error",
      message: "Mission empty. Add Mission logic (at least 2 waypoints) to start Simulation.",
    });
    return issues;
  }
  if (mission.waypoints.length === 1) {
    issues.push({
      id: "min-route",
      level: "error",
      message: "Route needs at least 2 waypoints. Add one more waypoint to enable Simulation.",
    });
  }
  for (const area of mission.areas) {
    if (!isValidRing(area.points)) {
      issues.push({
        id: `area-${area.id}`,
        level: "error",
        message: `Area “${area.label}” needs a closed polygon with 3 or more non-crossing vertices.`,
        target: { kind: "area", id: area.id },
      });
    } else if (generateAreaScan(area).length === 0) {
      issues.push({
        id: `area-scan-${area.id}`,
        level: "error",
        message: `Area “${area.label}” has no scan lanes. Reduce padding or change line spacing.`,
        target: { kind: "area", id: area.id },
      });
    }
  }
  issues.push(...validateZoneRules(mission));
  if (actionCount(mission) === 0 && mission.waypoints.length >= 2) {
    issues.push({
      id: "no-action",
      level: "warning",
      message: "Route has no camera / LiDAR action. Add a Photo or scan action to a waypoint.",
    });
  }
  issues.push(...validateMissionDroneAssignments(normalized));
  return issues;
}

export function simGate(mission: StudioMission): { ok: boolean; reason: string | null } {
  const issues = validateMission(mission);
  const errors = issues.filter((i) => i.level === "error");
  if (errors.length > 0) return { ok: false, reason: errors[0]?.message ?? null };
  return { ok: true, reason: null };
}

export function snapshotOf(mission: StudioMission): string {
  // Scan lines are deterministic Area output, hydrated on restore and omitted from canonical snapshots.
  // This keeps undo-to-seed equal to saved state.
  const normalized = normalizeMissionRoutes(mission);
  const areas = normalized.areas.map((area) => {
    const snapshotArea = canonicalizeReconSettings(area);
    delete snapshotArea.scanLines;
    if (snapshotArea.lineSpacingM === 6) delete snapshotArea.lineSpacingM;
    if (snapshotArea.orientationDeg === 0) delete snapshotArea.orientationDeg;
    if (snapshotArea.paddingM === 0) delete snapshotArea.paddingM;
    if (snapshotArea.baseAltM === 0) delete snapshotArea.baseAltM;
    return snapshotArea;
  });
  const avoids = normalized.avoids.map((avoid) => {
    const snapshotAvoid = { ...avoid };
    if (snapshotAvoid.heightM === 15) delete snapshotAvoid.heightM;
    if (snapshotAvoid.clearanceM === 2) delete snapshotAvoid.clearanceM;
    if (snapshotAvoid.baseAltM === 0) delete snapshotAvoid.baseAltM;
    return snapshotAvoid;
  });
  const routes = normalized.routes?.map(canonicalizeReconSettings);
  const snapshot = { ...normalized, routes, areas, avoids };
  if (!snapshot.aiWorkflows?.length) delete snapshot.aiWorkflows;
  return JSON.stringify(snapshot);
}

const cameraActionKinds = new Set<CameraActionKind>([
  "photo",
  "video-start",
  "video-stop",
  "lidar-scan",
  "gimbal-angle",
  "stop-turn",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isPoint(value: unknown): value is { x: number; y: number } {
  return isRecord(value) && isFiniteNumber(value.x) && isFiniteNumber(value.y);
}

function isAction(value: unknown): value is WaypointAction {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.label === "string" &&
    cameraActionKinds.has(value.kind as CameraActionKind) &&
    (value.durationS === undefined ||
      (isFiniteNumber(value.durationS) && value.durationS >= 0.1 && value.durationS <= 3600)) &&
    (value.gimbalPitchDeg === undefined || isFiniteNumber(value.gimbalPitchDeg)) &&
    (value.gimbalRollDeg === undefined ||
      (isFiniteNumber(value.gimbalRollDeg) && value.gimbalRollDeg >= -45 && value.gimbalRollDeg <= 45)) &&
    (value.gimbalYawDeg === undefined ||
      (isFiniteNumber(value.gimbalYawDeg) && value.gimbalYawDeg >= -180 && value.gimbalYawDeg <= 180)) &&
    (value.kind !== "gimbal-angle" ||
      (isFiniteNumber(value.gimbalPitchDeg) && value.gimbalPitchDeg >= -90 && value.gimbalPitchDeg <= 45))
  );
}

const aiWorkflowActionKinds = new Set(["camera-trigger", "spray"]);
const aiWorkflowActionModes = new Set(["snapshot", "recording-on", "recording-off", "start", "stop"]);

function isAIWorkflowAction(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    aiWorkflowActionKinds.has(String(value.kind)) &&
    aiWorkflowActionModes.has(String(value.mode)) &&
    (value.kind === "camera-trigger"
      ? ["snapshot", "recording-on", "recording-off"].includes(String(value.mode))
      : ["start", "stop"].includes(String(value.mode)))
  );
}

function isAIWorkflow(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.label === "string" &&
    (value.sequenceType === "route" || value.sequenceType === "area") &&
    typeof value.sequenceId === "string" &&
    typeof value.startWaypointId === "string" &&
    (value.stopWaypointId === null || typeof value.stopWaypointId === "string") &&
    (value.startAfterActionId === null || typeof value.startAfterActionId === "string") &&
    (value.modelId === null || typeof value.modelId === "string") &&
    typeof value.objectClass === "string" &&
    isFiniteNumber(value.confidenceScore) &&
    value.confidenceScore >= 0 &&
    value.confidenceScore <= 1 &&
    Array.isArray(value.ifActions) &&
    value.ifActions.every(isAIWorkflowAction) &&
    Array.isArray(value.elseActions) &&
    value.elseActions.every(isAIWorkflowAction)
  );
}

function isWaypoint(value: unknown): value is Waypoint {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    isFiniteNumber(value.seq) &&
    isFiniteNumber(value.x) &&
    isFiniteNumber(value.y) &&
    isFiniteNumber(value.z) &&
    Array.isArray(value.actions) &&
    value.actions.every(isAction) &&
    (value.routeId === undefined || typeof value.routeId === "string") &&
    (value.generatedByArea === undefined || typeof value.generatedByArea === "string") &&
    (value.generatedByAvoid === undefined || typeof value.generatedByAvoid === "string") &&
    (value.altitudeOverrideM === undefined || isFiniteNumber(value.altitudeOverrideM))
  );
}

function isZone(value: unknown): value is MissionArea | AvoidZone {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.label !== "string" ||
    !Array.isArray(value.points) ||
    !value.points.every(isPoint)
  )
    return false;
  if (value.shape !== undefined && value.shape !== "polygon" && value.shape !== "cylinder") return false;
  if (value.center !== undefined && !isPoint(value.center)) return false;
  if (value.radiusM !== undefined && !isFiniteNumber(value.radiusM)) return false;
  if (value.zoneKind !== undefined && !["exclusion", "inclusion", "noLanding"].includes(value.zoneKind as string))
    return false;
  if (
    value.scanLines !== undefined &&
    (!Array.isArray(value.scanLines) || !value.scanLines.every((line) => Array.isArray(line) && line.every(isPoint)))
  )
    return false;
  return ["lineSpacingM", "orientationDeg", "paddingM", "baseAltM", "heightM", "clearanceM"].every(
    (key) => value[key] === undefined || isFiniteNumber(value[key]),
  );
}

function isRoute(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.label === "string" &&
    (value.targetSpeedMS === undefined || isFiniteNumber(value.targetSpeedMS))
  );
}

function isSequenceOrderItem(value: unknown): value is MissionSequenceItem {
  return isRecord(value) && (value.type === "route" || value.type === "area") && typeof value.id === "string";
}

function isWindEnvironment(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.enabled === "boolean" &&
    (value.controlBy === "force" || value.controlBy === "equivalent-speed") &&
    isFiniteNumber(value.forceN) &&
    value.forceN >= 0 &&
    value.forceN <= 20 &&
    isFiniteNumber(value.speedMS) &&
    value.speedMS >= 0 &&
    value.speedMS <= 20 &&
    isFiniteNumber(value.azimuthDeg) &&
    value.azimuthDeg >= 0 &&
    value.azimuthDeg <= 360 &&
    isFiniteNumber(value.elevationDeg) &&
    value.elevationDeg >= -90 &&
    value.elevationDeg <= 90
  );
}

function isSnapshotMission(value: unknown): value is StudioMission {
  if (!isRecord(value)) return false;
  if (
    typeof value.id !== "string" ||
    typeof value.name !== "string" ||
    typeof value.world !== "string" ||
    typeof value.vehicle !== "string" ||
    !isPoint(value.spawn) ||
    !isFiniteNumber(value.takeoffAltM) ||
    !isFiniteNumber(value.targetSpeedMS) ||
    typeof value.returnHomeOnEnd !== "boolean" ||
    typeof value.cameraSafetyCheck !== "boolean" ||
    !Array.isArray(value.waypoints) ||
    !value.waypoints.every(isWaypoint)
  )
    return false;
  if (value.worldType !== undefined && value.worldType !== "2D" && value.worldType !== "3D") return false;
  if (value.safetyMode !== undefined && !["obstacle", "privacy", "off"].includes(value.safetyMode as string))
    return false;
  if (value.windEnvironment !== undefined && !isWindEnvironment(value.windEnvironment)) return false;
  if (value.droneId !== undefined && (typeof value.droneId !== "string" || value.droneId.length > 128)) return false;
  if (value.worldId !== undefined && (typeof value.worldId !== "string" || value.worldId.length > 128)) return false;
  if (
    value.worldHome !== undefined &&
    (!isRecord(value.worldHome) ||
      typeof value.worldHome.worldId !== "string" ||
      value.worldHome.worldId.trim().length === 0 ||
      value.worldHome.worldId.length > 128 ||
      !Number.isInteger(value.worldHome.revision) ||
      (value.worldHome.revision as number) < 1 ||
      !isFiniteNumber(value.worldHome.groundElevationM))
  )
    return false;
  if (value.routes !== undefined && (!Array.isArray(value.routes) || !value.routes.every(isRoute))) return false;
  if (
    value.sequenceOrder !== undefined &&
    (!Array.isArray(value.sequenceOrder) || !value.sequenceOrder.every(isSequenceOrderItem))
  )
    return false;
  if (value.aiWorkflows !== undefined && (!Array.isArray(value.aiWorkflows) || !value.aiWorkflows.every(isAIWorkflow)))
    return false;
  if (value.areas !== undefined && !validPlacementZoneArray(value.areas, "area", isZone)) return false;
  if (value.avoids !== undefined && !validPlacementZoneArray(value.avoids, "avoid", isZone)) return false;
  if (value.mapSceneLayer !== undefined && !isMissionMapSceneLayer(value.mapSceneLayer)) return false;
  return true;
}

function isMissionMapSceneLayer(value: unknown): boolean {
  if (!isRecord(value) || !isRecord(value.center)) return false;
  if (
    typeof value.sourceFileName !== "string" ||
    value.coordinateFrame !== "mission-enu" ||
    !isFiniteNumber(value.center.lat) ||
    !isFiniteNumber(value.center.lon) ||
    Math.abs(value.center.lat) > 90 ||
    Math.abs(value.center.lon) > 180 ||
    !Array.isArray(value.bbox) ||
    value.bbox.length !== 4 ||
    !value.bbox.every(isFiniteNumber) ||
    !isFiniteNumber(value.widthM) ||
    value.widthM <= 0 ||
    value.verticalReference !== "unverified" ||
    typeof value.horizontalReference !== "string" ||
    !Array.isArray(value.buildings) ||
    value.buildings.length > 5000 ||
    !Array.isArray(value.landmarks) ||
    value.landmarks.length > 100 ||
    (value.trees !== undefined && (!Array.isArray(value.trees) || value.trees.length > 2000)) ||
    (value.buildings.length === 0 &&
      value.landmarks.length === 0 &&
      (!Array.isArray(value.trees) || value.trees.length === 0))
  )
    return false;
  const isRing = (ring: unknown) =>
    Array.isArray(ring) &&
    ring.length >= 4 &&
    ring.every((point) => Array.isArray(point) && point.length === 2 && point.every(isFiniteNumber));
  const validBuildings = value.buildings.every(
    (building: unknown) =>
      isRecord(building) &&
      typeof building.id === "string" &&
      typeof building.name === "string" &&
      isFiniteNumber(building.heightM) &&
      building.heightM > 0 &&
      ["verified", "estimated", "review", "unknown"].includes(String(building.heightLabel)) &&
      Array.isArray(building.polygons) &&
      building.polygons.length > 0 &&
      building.polygons.every(
        (polygon: unknown) =>
          isRecord(polygon) && isRing(polygon.outer) && Array.isArray(polygon.holes) && polygon.holes.every(isRing),
      ),
  );
  const validLandmarks = value.landmarks.every(
    (landmark: unknown) =>
      isRecord(landmark) &&
      typeof landmark.id === "string" &&
      typeof landmark.name === "string" &&
      [
        "bitexco.glb",
        "cau-rong.glb",
        "chua-mot-cot.glb",
        "dinh-doc-lap.glb",
        "landmark-81.glb",
        "nha-tho-duc-ba.glb",
        "thap-rua.glb",
      ].some((file) => landmark.localModelPath === `/demo-assets/mapspace/models/${file}`) &&
      isFiniteNumber(landmark.xM) &&
      isFiniteNumber(landmark.yM) &&
      isFiniteNumber(landmark.baseElevationM) &&
      isFiniteNumber(landmark.rotationDeg) &&
      isFiniteNumber(landmark.scale) &&
      landmark.scale > 0 &&
      isFiniteNumber(landmark.heightM) &&
      landmark.heightM > 0 &&
      (landmark.attribution === undefined || typeof landmark.attribution === "string"),
  );
  const validTrees =
    value.trees === undefined ||
    value.trees.every(
      (tree: unknown) =>
        isRecord(tree) &&
        typeof tree.id === "string" &&
        isFiniteNumber(tree.xM) &&
        isFiniteNumber(tree.yM) &&
        isFiniteNumber(tree.heightM) &&
        tree.heightM > 0 &&
        tree.heightM <= 80 &&
        isFiniteNumber(tree.canopyRadiusM) &&
        tree.canopyRadiusM > 0 &&
        tree.canopyRadiusM <= 20,
    );
  return validBuildings && validLandmarks && validTrees;
}

/**
 * Older imported MapSpace snapshots stored the second footprint axis as
 * south-positive Z. Current Mission geometry uses north-positive ENU Y.
 */
export function normalizeMissionMapSceneLayer(value: unknown): MissionMapSceneLayer | null {
  if (!isRecord(value) || !Array.isArray(value.buildings)) return null;
  if (value.coordinateFrame === "mission-enu") {
    return value as unknown as MissionMapSceneLayer;
  }
  if (value.coordinateFrame !== undefined) return null;

  const flipRing = (ring: unknown) =>
    Array.isArray(ring)
      ? ring.map((point) =>
          Array.isArray(point) && point.length === 2 && isFiniteNumber(point[1]) ? [point[0], -point[1]] : point,
        )
      : ring;
  const buildings = value.buildings.map((building) => {
    if (!isRecord(building) || !Array.isArray(building.polygons)) return building;
    return {
      ...building,
      polygons: building.polygons.map((polygon) => {
        if (!isRecord(polygon)) return polygon;
        return {
          ...polygon,
          outer: flipRing(polygon.outer),
          holes: Array.isArray(polygon.holes) ? polygon.holes.map(flipRing) : polygon.holes,
        };
      }),
    };
  });
  return {
    ...value,
    coordinateFrame: "mission-enu",
    buildings,
  } as unknown as MissionMapSceneLayer;
}

export function missionFromSnapshot(raw: string, options?: SnapshotOptions): StudioMission {
  const parsed: unknown = JSON.parse(raw) as unknown;
  if (isRecord(parsed) && parsed.mapSceneLayer !== undefined) {
    const normalized = normalizeMissionMapSceneLayer(parsed.mapSceneLayer);
    if (normalized) parsed.mapSceneLayer = normalized;
  }
  // Normalize optional action durations before validating legacy snapshots.
  if (isRecord(parsed) && Array.isArray(parsed.waypoints)) {
    for (const waypoint of parsed.waypoints) {
      if (!isRecord(waypoint) || !Array.isArray(waypoint.actions)) continue;
      for (const action of waypoint.actions) {
        if (isRecord(action) && action.kind === "stop-turn") action.durationS = stopTurnDuration(action.durationS);
      }
    }
  }
  if (!isSnapshotMission(parsed)) throw new TypeError("Saved mission data has an invalid shape.");
  const mission = parsed;
  if (mission.windEnvironment !== undefined)
    mission.windEnvironment = normalizeWindEnvironment(mission.windEnvironment);
  if (typeof mission.droneId !== "string" || mission.droneId.length > 128) delete mission.droneId;
  if (typeof mission.worldId !== "string" || mission.worldId.length > 128) delete mission.worldId;
  // Origin survives save/load/undo; legacy omission and invalid values fall back to undefined.
  if (mission.origin !== undefined && !isValidGeoOrigin(mission.origin)) delete mission.origin;
  const cameraProfileForArea = options?.cameraProfileForArea ?? (() => options?.cameraProfile);
  const hasCameraProfile = options?.cameraProfile !== undefined || options?.cameraProfileForArea !== undefined;
  mission.areas = (mission.areas ?? []).map((area) => {
    const next: MissionArea = {
      ...area,
      lineSpacingM: area.lineSpacingM ?? 6,
      orientationDeg: area.orientationDeg ?? 0,
      paddingM: area.paddingM ?? 0,
      baseAltM: area.baseAltM ?? 0,
    };
    next.scanLines =
      hasCameraProfile && next.reconnaissance?.enabled
        ? generateAreaScan(next, cameraProfileForArea(next, mission))
        : (next.scanLines ?? generateAreaScan(next, cameraProfileForArea(next, mission)));
    return next;
  });
  mission.avoids = (mission.avoids ?? []).map((avoid) => ({
    ...avoid,
    zoneKind: avoid.zoneKind ?? "exclusion",
    heightM: avoid.heightM ?? 15,
    clearanceM: avoid.clearanceM ?? 2,
    baseAltM: avoid.baseAltM ?? 0,
  }));
  return normalizeMissionRoutes(mission);
}
