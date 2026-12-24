/* simulation-types.ts — deterministic simulation contracts and settings. */

import type { EnuVec } from "@/domain/mission-model";

export type SimStatus = "idle" | "running" | "paused" | "completed" | "aborted" | "failed";
export type SimDroneStatus = "idle" | "running" | "paused" | "landed" | "aborted" | "failed";

export interface SimSettings {
  runTimes: number;
  speedFactor: number;
  reducedMotion: boolean;
  mockFailureAtSeq: number;
  /** Mission-local drone selected for the optional mock failure. Null uses the primary drone. */
  mockFailureDroneId?: string | null;
}

export const DEFAULT_SIM_SETTINGS: SimSettings = {
  runTimes: 1,
  speedFactor: 1,
  reducedMotion: false,
  mockFailureAtSeq: 0,
  mockFailureDroneId: null,
};

export const SIM_RUN_TIMES_MIN = 1;
export const SIM_RUN_TIMES_MAX = 20;

/** Clamp run times to the source range 1–20 (integers). */
export function clampRunTimes(v: number): number {
  if (!Number.isFinite(v)) return SIM_RUN_TIMES_MIN;
  return Math.min(SIM_RUN_TIMES_MAX, Math.max(SIM_RUN_TIMES_MIN, Math.floor(v)));
}

export type SimEventKind = "takeoff" | "waypoint" | "action" | "rtl" | "land" | "complete" | "failure" | "info";

export interface SimEventItem {
  t: number;
  kind: SimEventKind;
  label: string;
  droneId?: string;
  droneName?: string;
  seq?: number;
  waypointId?: string;
  actionKind?: string;
}

export interface SimLogLine {
  t: number;
  kind: SimEventKind | "system";
  text: string;
  droneId?: string;
  droneName?: string;
}

export interface Telemetry {
  t: number;
  pos: EnuVec;
  yawDeg: number;
  rollDeg: number;
  pitchDeg: number;
  altM: number;
  speedMS: number;
  batteryPct: number;
  homeDistM: number;
  mode: string;
  signal: string;
  moving: boolean;
  targetSeq: number | null;
}

export interface SimLeg {
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  len: number;
  t0: number;
  t1: number;
  curveGroup?: string;
  curve?: { start: EnuVec; end: EnuVec; distances: number[] };
  dwell: number;
  seq: number | null;
}

export interface SimPlan {
  legs: SimLeg[];
  events: SimEventItem[];
  duration: number;
  totalDist: number;
  failedAtSeq: number;
  /** Present only on the Mission Studio aggregate plan; legacy callers keep the single-plan shape. */
  dronePlans?: SimDronePlan[];
}

export interface SimDronePlan {
  droneId: string;
  droneName: string;
  profileId?: string;
  colorToken: string;
  legs: SimLeg[];
  events: SimEventItem[];
  duration: number;
  /** Duration before an injected failure truncates this drone's playback. */
  plannedDuration: number;
  totalDist: number;
  failedAtSeq: number;
}

export interface SimDroneTelemetry extends Telemetry {
  droneId: string;
  droneName: string;
  colorToken: string;
  status: SimDroneStatus;
  progressPct: number;
  totalDist: number;
}
