/* mission-preview-model.ts — deterministic preview timing and geometry. */

import {
  getMissionHome,
  getMissionLandingPoint,
  getMissionStart,
  MISSION_DRONE_COLOR_TOKENS,
  normalizeMissionRoutes,
  type MissionDroneColorToken,
  type StudioMission,
  type Waypoint,
} from "@/domain/mission-model";
import { computeDerivedTransfers } from "@/domain/transfer-planner";
import { buildFleetSimPlan, buildSimPlan, samplePlan, type SimDronePlan, type SimPlan } from "./simulation-model";

export type PreviewDronePose = {
  droneId: string;
  droneName: string;
  colorToken: MissionDroneColorToken;
  position: { x: number; y: number; z: number };
  heading: number;
};

type PreviewEvent = {
  time: number;
  waypoint: Waypoint;
  label: string;
  droneId?: string;
  droneName?: string;
  colorToken?: MissionDroneColorToken;
};

export type PreviewRow = {
  waypoint: Waypoint;
  time: number;
  label: string;
  droneId?: string;
  droneName?: string;
  colorToken?: MissionDroneColorToken;
};

export type PreviewRoute = {
  droneId: string;
  droneName: string;
  colorToken: MissionDroneColorToken;
  points: { x: number; y: number; z: number }[];
  waypoints: PreviewRow[];
};

export type PreviewBuild = {
  rows: PreviewRow[];
  events: PreviewEvent[];
  droneRoutes: PreviewRoute[];
  duration: number;
  transferBlocked: boolean;
  plan: SimPlan | null;
};

const PHOTO_DWELL_SECONDS = 1.5;
const ACTION_DWELL_SECONDS: Record<string, number> = {
  photo: PHOTO_DWELL_SECONDS,
  "lidar-scan": 2,
  "video-start": 0,
  "video-stop": 0,
};

function waypointSpeed(mission: StudioMission, waypoint: Waypoint): number {
  const route = mission.routes?.find((item) => item.id === waypoint.routeId);
  const speed = route?.targetSpeedMS ?? mission.targetSpeedMS;
  return Number.isFinite(speed) && speed > 0 ? speed : 2;
}

function actionDwell(actionKind: string, showPhotoScanDemo: boolean): number {
  if (actionKind === "photo" && !showPhotoScanDemo) return 0;
  return ACTION_DWELL_SECONDS[actionKind] ?? 0;
}

function toDroneColorToken(token: string): MissionDroneColorToken {
  return (MISSION_DRONE_COLOR_TOKENS as readonly string[]).includes(token) ? (token as MissionDroneColorToken) : "blue";
}

function legPointsFromPlan(plan: Pick<SimPlan, "legs">): { x: number; y: number; z: number }[] {
  const points: { x: number; y: number; z: number }[] = [];
  for (const leg of plan.legs) {
    if (points.length === 0) points.push({ x: leg.ax, y: leg.ay, z: leg.az });
    const prev = points[points.length - 1];
    if (!prev || Math.hypot(leg.bx - prev.x, leg.by - prev.y, leg.bz - prev.z) > 1e-6) {
      points.push({ x: leg.bx, y: leg.by, z: leg.bz });
    }
  }
  return points;
}

function droneHeadingAt(plan: Pick<SimPlan, "legs">, seconds: number, fallbackYawDeg: number): number {
  const clamped = Math.max(0, seconds);
  const leg = plan.legs.find((candidate) => clamped >= candidate.t0 && clamped <= candidate.t1 + candidate.dwell);
  if (leg) {
    const dx = leg.bx - leg.ax;
    const dy = leg.by - leg.ay;
    if (Math.hypot(dx, dy) > 1e-3) return Math.atan2(dx, dy);
  }
  return (fallbackYawDeg * Math.PI) / 180;
}

export function previewDronePosesFromPlan(plan: SimPlan | null, seconds: number): PreviewDronePose[] {
  if (!plan) return [];
  const dronePlans = plan.dronePlans;
  if (dronePlans && dronePlans.length > 0) {
    return dronePlans.map((dronePlan) => {
      const t = Math.min(Math.max(0, seconds), dronePlan.duration);
      const sample = samplePlan(dronePlan, t);
      return {
        droneId: dronePlan.droneId,
        droneName: dronePlan.droneName,
        colorToken: toDroneColorToken(dronePlan.colorToken),
        position: sample.pos,
        heading: droneHeadingAt(dronePlan, t, sample.yawDeg),
      };
    });
  }
  const t = Math.min(Math.max(0, seconds), plan.duration);
  const sample = samplePlan(plan, t);
  return [
    {
      droneId: "primary",
      droneName: "Drone",
      colorToken: "blue",
      position: sample.pos,
      heading: droneHeadingAt(plan, t, sample.yawDeg),
    },
  ];
}

export function previewPhotoCaptureFromPlan(plan: SimPlan | null, seconds: number, enabled: boolean): string | null {
  if (!enabled || !plan) return null;
  const activeCapture = plan.events.find(
    (event) =>
      event.kind === "action" &&
      event.actionKind === "photo" &&
      event.waypointId &&
      seconds >= event.t &&
      seconds < event.t + PHOTO_DWELL_SECONDS,
  );
  return activeCapture?.waypointId ?? null;
}

function resolvePreviewPlan(mission: StudioMission, showPhotoScanDemo: boolean): SimPlan | null {
  const normalized = normalizeMissionRoutes(mission);
  if (computeDerivedTransfers(normalized).some((transfer) => transfer.blockedByAvoidId || transfer.errorMessage)) {
    return null;
  }
  const fleetPlan = buildFleetSimPlan(normalized, { includePhotoCaptureDwell: showPhotoScanDemo });
  if (fleetPlan) return fleetPlan;
  return buildSimPlan(normalized, { includePhotoCaptureDwell: showPhotoScanDemo });
}

function buildDroneRouteFromSubPlan(dronePlan: SimDronePlan, waypointById: Map<string, Waypoint>): PreviewRoute {
  const arrivalById = new Map(
    dronePlan.events
      .filter((event) => event.kind === "waypoint" && event.waypointId)
      .map((event) => [event.waypointId!, event.t]),
  );
  const waypoints: PreviewRow[] = [];
  for (const [waypointId, time] of arrivalById.entries()) {
    const waypoint = waypointById.get(waypointId);
    if (!waypoint) continue;
    waypoints.push({
      waypoint,
      time,
      label: `Waypoint ${waypoint.seq}`,
      droneId: dronePlan.droneId,
      droneName: dronePlan.droneName,
      colorToken: toDroneColorToken(dronePlan.colorToken),
    });
  }
  waypoints.sort((a, b) => a.time - b.time || a.waypoint.seq - b.waypoint.seq);
  return {
    droneId: dronePlan.droneId,
    droneName: dronePlan.droneName,
    colorToken: toDroneColorToken(dronePlan.colorToken),
    points: legPointsFromPlan(dronePlan),
    waypoints,
  };
}

export function buildPreview(mission: StudioMission, showPhotoScanDemo: boolean): PreviewBuild {
  const normalized = normalizeMissionRoutes(mission);
  const transferBlocked = computeDerivedTransfers(normalized).some(
    (transfer) => transfer.blockedByAvoidId || transfer.errorMessage,
  );
  if (transferBlocked) {
    const rows = [...normalized.waypoints]
      .sort((a, b) => a.seq - b.seq)
      .map((waypoint) => ({ waypoint, time: 0, label: `Waypoint ${waypoint.seq}` }));
    return { rows, events: [], droneRoutes: [], duration: 0, transferBlocked: true, plan: null };
  }

  const plan = resolvePreviewPlan(normalized, showPhotoScanDemo);
  if (plan) {
    const waypointById = new Map(normalized.waypoints.map((waypoint) => [waypoint.id, waypoint]));
    const dronePlans = plan.dronePlans ?? [];
    if (dronePlans.length > 0) {
      const droneRoutes = dronePlans.map((dronePlan) => buildDroneRouteFromSubPlan(dronePlan, waypointById));
      const droneById = new Map(dronePlans.map((dronePlan) => [dronePlan.droneId, dronePlan]));
      const rows = droneRoutes
        .flatMap((route) => route.waypoints)
        .sort((a, b) => a.time - b.time || a.waypoint.seq - b.waypoint.seq);
      const events = plan.events.flatMap((event) => {
        if ((event.kind !== "waypoint" && event.kind !== "action") || !event.waypointId) return [];
        const waypoint = waypointById.get(event.waypointId);
        if (!waypoint) return [];
        const drone = event.droneId ? droneById.get(event.droneId) : undefined;
        return [
          {
            time: event.t,
            waypoint,
            label: event.label,
            ...(event.droneId ? { droneId: event.droneId } : {}),
            ...(event.droneName ? { droneName: event.droneName } : {}),
            ...(drone ? { colorToken: toDroneColorToken(drone.colorToken) } : {}),
          },
        ];
      });
      return { rows, events, droneRoutes, duration: plan.duration, transferBlocked: false, plan };
    }

    const arrivalById = new Map(
      plan.events
        .filter((event) => event.kind === "waypoint" && event.waypointId)
        .map((event) => [event.waypointId!, event.t]),
    );
    const rows = [...normalized.waypoints]
      .filter((waypoint) => arrivalById.has(waypoint.id))
      .sort((a, b) => (arrivalById.get(a.id) ?? 0) - (arrivalById.get(b.id) ?? 0))
      .map((waypoint) => ({
        waypoint,
        time: arrivalById.get(waypoint.id) ?? 0,
        label: `Waypoint ${waypoint.seq}`,
      }));
    const events = plan.events.flatMap((event) => {
      if ((event.kind !== "waypoint" && event.kind !== "action") || !event.waypointId) return [];
      const waypoint = waypointById.get(event.waypointId);
      return waypoint ? [{ time: event.t, waypoint, label: event.label }] : [];
    });
    const fallbackDrone = normalized.drones?.[0];
    const droneRoutes: PreviewRoute[] = fallbackDrone
      ? [
          {
            droneId: fallbackDrone.id,
            droneName: fallbackDrone.name,
            colorToken: fallbackDrone.colorToken,
            points: legPointsFromPlan(plan),
            waypoints: rows,
          },
        ]
      : [];
    return { rows, events, droneRoutes, duration: plan.duration, transferBlocked: false, plan };
  }

  const waypoints = normalized.waypoints;
  if (waypoints.length === 0) {
    return { rows: [], events: [], droneRoutes: [], duration: 0, transferBlocked: false, plan: null };
  }

  let time = 0;
  const rows: PreviewRow[] = [];
  const events: PreviewEvent[] = [];
  const first = waypoints[0];
  if (!first) return { rows: [], events: [], droneRoutes: [], duration: 0, transferBlocked: false, plan: null };
  const speed = Math.max(1, normalized.targetSpeedMS);
  const home = getMissionHome(normalized);
  const landing = getMissionLandingPoint(normalized) ?? normalized.spawn;
  const launch = { ...home, z: Math.max(0, normalized.takeoffAltM) };
  const missionStart = getMissionStart(normalized);
  time += launch.z / speed;
  time += Math.hypot(missionStart.x - launch.x, missionStart.y - launch.y, missionStart.z - launch.z) / speed;
  time += Math.hypot(first.x - missionStart.x, first.y - missionStart.y, first.z - missionStart.z) / speed;

  waypoints.forEach((waypoint, index) => {
    if (index > 0) {
      const previous = waypoints[index - 1];
      if (!previous) return;
      const distance = Math.hypot(waypoint.x - previous.x, waypoint.y - previous.y, waypoint.z - previous.z);
      time += distance / waypointSpeed(normalized, waypoint);
    }

    rows.push({ waypoint, time, label: `Waypoint ${waypoint.seq}` });
    events.push({ time, waypoint, label: `Waypoint ${waypoint.seq} reached` });
    for (const action of waypoint.actions) {
      events.push({ time, waypoint, label: `${action.label} · Waypoint ${waypoint.seq}` });
      time += actionDwell(action.kind, showPhotoScanDemo);
    }
  });

  const last = waypoints[waypoints.length - 1];
  if (!last) return { rows: [], events: [], droneRoutes: [], duration: 0, transferBlocked: false, plan: null };
  if (normalized.returnHomeOnEnd) {
    time += Math.hypot(last.x - landing.x, last.y - landing.y) / Math.max(1, normalized.targetSpeedMS);
  }
  time += Math.max(0, last.z) / Math.max(1, normalized.targetSpeedMS);

  return { rows, events, droneRoutes: [], duration: time, transferBlocked: false, plan: null };
}

export function previewPositionsAt(
  mission: StudioMission,
  seconds: number,
  showPhotoScanDemo = true,
): PreviewDronePose[] {
  const normalized = normalizeMissionRoutes(mission);
  if (computeDerivedTransfers(normalized).some((transfer) => transfer.blockedByAvoidId || transfer.errorMessage)) {
    return [];
  }
  const plan = resolvePreviewPlan(normalized, showPhotoScanDemo);
  if (plan) return previewDronePosesFromPlan(plan, seconds);
  const single = previewPositionAt(normalized, seconds, showPhotoScanDemo);
  if (!single) return [];
  const primary = normalized.drones?.[0];
  return [
    {
      droneId: primary?.id ?? "primary",
      droneName: primary?.name ?? normalized.vehicle ?? "Drone",
      colorToken: primary?.colorToken ?? "blue",
      position: single,
      heading: 0,
    },
  ];
}

export function previewPositionAt(
  mission: StudioMission,
  seconds: number,
  showPhotoScanDemo = true,
): { x: number; y: number; z: number } | null {
  const normalized = normalizeMissionRoutes(mission);
  if (computeDerivedTransfers(normalized).some((transfer) => transfer.blockedByAvoidId || transfer.errorMessage)) {
    return null;
  }
  const plan = resolvePreviewPlan(normalized, showPhotoScanDemo);
  if (plan) return previewDronePosesFromPlan(plan, seconds)[0]?.position ?? null;

  const waypoints = normalized.waypoints;
  if (waypoints.length === 0) return null;

  const first = waypoints[0];
  if (!first) return null;
  const speed = Math.max(1, normalized.targetSpeedMS);
  const home = getMissionHome(normalized);
  const landing = getMissionLandingPoint(normalized) ?? normalized.spawn;
  const launch = { ...home, z: Math.max(0, normalized.takeoffAltM) };
  const missionStart = getMissionStart(normalized);
  const takeoffDuration = launch.z / speed;
  let elapsed = 0;
  if (seconds < takeoffDuration) {
    return { x: home.x, y: home.y, z: launch.z * (seconds / Math.max(takeoffDuration, 1e-9)) };
  }
  elapsed += takeoffDuration;

  const launchDuration =
    Math.hypot(missionStart.x - launch.x, missionStart.y - launch.y, missionStart.z - launch.z) / speed;
  if (seconds < elapsed + launchDuration) {
    const progress = Math.max(0, (seconds - elapsed) / Math.max(launchDuration, 1e-9));
    return {
      x: launch.x + (missionStart.x - launch.x) * progress,
      y: launch.y + (missionStart.y - launch.y) * progress,
      z: launch.z + (missionStart.z - launch.z) * progress,
    };
  }
  elapsed += launchDuration;

  const firstLegDuration =
    Math.hypot(first.x - missionStart.x, first.y - missionStart.y, first.z - missionStart.z) / speed;
  if (seconds < elapsed + firstLegDuration) {
    const progress = Math.max(0, (seconds - elapsed) / Math.max(firstLegDuration, 1e-9));
    return {
      x: missionStart.x + (first.x - missionStart.x) * progress,
      y: missionStart.y + (first.y - missionStart.y) * progress,
      z: missionStart.z + (first.z - missionStart.z) * progress,
    };
  }
  elapsed += firstLegDuration;

  for (let index = 0; index < waypoints.length; index += 1) {
    const waypoint = waypoints[index];
    if (!waypoint) continue;
    if (index > 0) {
      const previous = waypoints[index - 1];
      if (!previous) continue;
      const travelDuration =
        Math.hypot(waypoint.x - previous.x, waypoint.y - previous.y, waypoint.z - previous.z) /
        waypointSpeed(normalized, waypoint);
      if (seconds < elapsed + travelDuration) {
        const progress = Math.max(0, (seconds - elapsed) / Math.max(travelDuration, 1e-9));
        return {
          x: previous.x + (waypoint.x - previous.x) * progress,
          y: previous.y + (waypoint.y - previous.y) * progress,
          z: previous.z + (waypoint.z - previous.z) * progress,
        };
      }
      elapsed += travelDuration;
    }

    for (const action of waypoint.actions) {
      const dwell = actionDwell(action.kind, showPhotoScanDemo);
      if (seconds < elapsed + dwell) return { x: waypoint.x, y: waypoint.y, z: waypoint.z };
      elapsed += dwell;
    }
  }

  if (normalized.returnHomeOnEnd) {
    const last = waypoints[waypoints.length - 1];
    if (!last) return null;
    const returnDuration = Math.hypot(last.x - landing.x, last.y - landing.y) / Math.max(1, normalized.targetSpeedMS);
    if (seconds < elapsed + returnDuration) {
      const progress = Math.max(0, (seconds - elapsed) / Math.max(returnDuration, 1e-9));
      return {
        x: last.x + (landing.x - last.x) * progress,
        y: last.y + (landing.y - last.y) * progress,
        z: last.z,
      };
    }
    elapsed += returnDuration;
  }

  const final = waypoints[waypoints.length - 1];
  if (!final) return null;
  const destination = normalized.returnHomeOnEnd ? { x: landing.x, y: landing.y, z: final.z } : final;
  const landingDuration = Math.max(0, destination.z) / Math.max(1, normalized.targetSpeedMS);
  if (seconds < elapsed + landingDuration) {
    const progress = Math.max(0, (seconds - elapsed) / Math.max(landingDuration, 1e-9));
    return { x: destination.x, y: destination.y, z: destination.z * (1 - progress) };
  }
  return { x: destination.x, y: destination.y, z: 0 };
}

export function previewPhotoCaptureAt(mission: StudioMission, seconds: number, enabled: boolean): string | null {
  if (!enabled) return null;
  const normalized = normalizeMissionRoutes(mission);
  if (computeDerivedTransfers(normalized).some((transfer) => transfer.blockedByAvoidId || transfer.errorMessage)) {
    return null;
  }
  const plan = resolvePreviewPlan(normalized, enabled);
  if (plan) return previewPhotoCaptureFromPlan(plan, seconds, enabled);

  const waypoints = normalized.waypoints;
  if (waypoints.length === 0) return null;
  const first = waypoints[0];
  if (!first) return null;
  const home = getMissionHome(normalized);
  const launch = { ...home, z: Math.max(0, normalized.takeoffAltM) };
  const speed = Math.max(1, normalized.targetSpeedMS);
  const missionStart = getMissionStart(normalized);
  let elapsed = launch.z / speed;
  elapsed += Math.hypot(missionStart.x - launch.x, missionStart.y - launch.y, missionStart.z - launch.z) / speed;
  elapsed += Math.hypot(first.x - missionStart.x, first.y - missionStart.y, first.z - missionStart.z) / speed;
  for (let index = 0; index < waypoints.length; index += 1) {
    const waypoint = waypoints[index];
    if (!waypoint) continue;
    if (index > 0) {
      const previous = waypoints[index - 1];
      if (!previous) continue;
      elapsed +=
        Math.hypot(waypoint.x - previous.x, waypoint.y - previous.y, waypoint.z - previous.z) /
        waypointSpeed(normalized, waypoint);
    }
    for (const action of waypoint.actions) {
      const dwell = actionDwell(action.kind, enabled);
      if (action.kind === "photo" && dwell > 0 && seconds >= elapsed && seconds < elapsed + dwell) return waypoint.id;
      elapsed += dwell;
    }
  }
  return null;
}
