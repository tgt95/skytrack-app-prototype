import type { ExclusionPlacementRecord } from "./exclusion-placement-record";
import type {
  EnuPoint,
  GeoOrigin,
  MissionDroneEntry,
  ReconFlightSettings,
  WindEnvironmentSettings,
} from "./mission-types";

export interface CodeRoute {
  id?: string;
  label?: string;
  assignedDroneId?: string | null;
  targetSpeedMS?: number;
  reconnaissance?: ReconFlightSettings;
}

export interface CodeSequenceItem {
  type?: "route" | "area";
  id?: string;
}

export interface CodeWaypoint {
  x: number;
  y: number;
  z: number;
  actions?: string[];
  actionDurationS?: (number | null)[];
  actionCameraPitchDeg?: (number | null)[];
  actionGimbalAnglesDeg?: Array<{ roll: number; pitch: number; yaw: number } | null>;
  routeId?: string;
  generatedByArea?: string;
  generatedByAvoid?: string;
  altitudeOverrideM?: number;
}

export interface CodeAIWorkflow {
  id?: string;
  label?: string;
  sequenceType?: "route" | "area";
  sequenceId?: string;
  startWaypointIndex?: number;
  stopWaypointIndex?: number | null;
  startAfterActionIndex?: number;
  modelId?: string | null;
  objectClass?: string;
  confidenceScore?: number;
  ifActions?: Array<{ kind?: string; mode?: string }>;
  elseActions?: Array<{ kind?: string; mode?: string }>;
}

export interface CodeArea {
  id?: string;
  label?: string;
  assignedDroneId?: string | null;
  points?: EnuPoint[];
  shape?: "polygon" | "cylinder";
  center?: EnuPoint;
  radiusM?: number;
  lineSpacingM?: number;
  orientationDeg?: number;
  paddingM?: number;
  baseAltM?: number;
  reconnaissance?: ReconFlightSettings;
}

export interface CodeDrone {
  id?: string;
  profileId?: string;
  name?: string;
  airframe?: string;
  colorToken?: MissionDroneEntry["colorToken"];
}

export interface CodeAvoid {
  placement?: ExclusionPlacementRecord;
  id?: string;
  label?: string;
  points?: EnuPoint[];
  shape?: "polygon" | "cylinder";
  center?: EnuPoint;
  radiusM?: number;
  heightM?: number;
  clearanceM?: number;
  baseAltM?: number;
  type?: "obstacle" | "privacy";
  zoneKind?: "exclusion" | "inclusion" | "noLanding";
}

export interface CodeMission {
  name?: string;
  world?: string;
  worldType?: "2D" | "3D";
  vehicle?: string;
  droneId?: string;
  drones?: CodeDrone[];
  speed?: number;
  takeoffAlt?: number;
  safety?: string;
  returnHome?: boolean;
  home?: EnuPoint;
  origin?: GeoOrigin;
  routes?: CodeRoute[];
  sequenceOrder?: CodeSequenceItem[];
  aiWorkflows?: CodeAIWorkflow[];
  selectedAIModelIds?: string[];
  waypoints?: CodeWaypoint[];
  areas?: CodeArea[];
  avoids?: CodeAvoid[];
  windEnvironment?: WindEnvironmentSettings;
}
