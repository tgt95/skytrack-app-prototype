import { waypointActionSchedule } from "@/domain/mission-action-time";
import { smoothAndRetime } from "./simulation-curve";
/* simulation-plan.ts — deterministic plan construction and failure injection. */

import {
  generateAreaScan,
  getAreaFlightAltitudeM,
  getMissionHome,
  getMissionRouteWaypoints,
  getMissionRoutes,
  getMissionSequence,
  getMissionStart,
  generateAreaTraversal,
  getMissionLandingPoint,
  isValidRing,
  normalizeMissionRoutes,
  type EnuVec,
  type StudioMission,
} from "@/domain/mission-model";
import { computeDerivedTransfers, planTransferLeg } from "@/domain/transfer-planner";
import { findTakeoffExclusionConflict } from "@/domain/exclusion-takeoff";
import { isSegmentBlockedByExclusion } from "@/domain/avoid-detour";
import { resolveMissionBlockCameraProfile } from "@/shared/drone-camera";
import type { SimDronePlan, SimEventItem, SimLeg, SimPlan } from "./simulation-types";

function pushLeg(
  legs: SimLeg[],
  clock: { t: number },
  from: EnuVec,
  to: EnuVec,
  speed: number,
  seq: number | null,
  dwell: number,
  curveGroup?: string,
): void {
  const len = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
  const move = speed > 0 ? len / speed : 0;
  const leg: SimLeg = {
    ax: from.x,
    ay: from.y,
    az: from.z,
    bx: to.x,
    by: to.y,
    bz: to.z,
    len,
    t0: clock.t,
    t1: clock.t + move,
    dwell,
    curveGroup,
    seq,
  };
  legs.push(leg);
  clock.t = clock.t + move + dwell;
}

export function buildSimPlan(
  mission: StudioMission,
  options: { includePhotoCaptureDwell?: boolean } = {},
): SimPlan | null {
  const norm = normalizeMissionRoutes(mission);
  const routeMetas = getMissionRoutes(norm);
  const routes = routeMetas.filter((route) =>
    norm.waypoints.some(
      (w) =>
        !w.generatedByArea &&
        !w.generatedByAvoid &&
        (w.routeId === route.id || (!w.routeId && route.id === routeMetas[0]?.id)),
    ),
  );
  const transfers = computeDerivedTransfers(norm);

  // If any transfer between routes or areas is blocked, cannot build plan (no flight through Avoid)
  if (transfers.some((t) => t.blockedByAvoidId || t.errorMessage)) {
    return null;
  }

  const authored = norm.waypoints.filter((w) => !w.generatedByArea && !w.generatedByAvoid);
  const areas = (norm.areas ?? [])
    .map((area) => {
      const areaCameraProfile = resolveMissionBlockCameraProfile(norm, area.assignedDroneId);
      return area.reconnaissance?.enabled ? { ...area, scanLines: generateAreaScan(area, areaCameraProfile) } : area;
    })
    .filter((a) => isValidRing(a.points))
    .filter(
      (area) =>
        (area.scanLines ?? generateAreaScan(area, resolveMissionBlockCameraProfile(norm, area.assignedDroneId))).flat()
          .length > 0,
    );
  const routeById = new Map(routes.map((route) => [route.id, route]));
  const areaById = new Map(areas.map((area) => [area.id, area]));
  const activeSequence = getMissionSequence(norm).filter((item) =>
    item.type === "route" ? routeById.has(item.id) : areaById.has(item.id),
  );
  if (authored.length < 1 && areas.length === 0) return null;

  const defaultSpeed = norm.targetSpeedMS > 0 ? norm.targetSpeedMS : 2;
  const legs: SimLeg[] = [];
  const events: SimEventItem[] = [];
  const clock = { t: 0 };
  // Home is the ground launch and landing point. Mission geometry starts at
  // waypoint 1 or the first Area scan point after take-off and transit.
  const start = getMissionStart(norm);
  const homeGround = getMissionHome(norm);
  const landingPoint = getMissionLandingPoint(norm) ?? norm.spawn;
  const homeAir: EnuVec = { ...homeGround, z: Math.max(0, norm.takeoffAltM) };
  if (findTakeoffExclusionConflict(norm)) return null;
  const departure = planTransferLeg(homeAir, start, norm.avoids, norm);
  if (departure.blockedByAvoidId || departure.points.length < 2) return null;

  events.push({
    t: 0,
    kind: "takeoff",
    label: `Takeoff — climbing to ${homeAir.z} m at Home`,
  });
  pushLeg(legs, clock, homeGround, homeAir, Math.max(defaultSpeed, 1), null, 0);
  for (let i = 1; i < departure.points.length; i++) {
    const from = departure.points[i - 1],
      to = departure.points[i];
    if (from && to) pushLeg(legs, clock, from, to, defaultSpeed, null, 0);
  }

  let prev: EnuVec = start;

  for (let blockIndex = 0; blockIndex < activeSequence.length; blockIndex += 1) {
    const block = activeSequence[blockIndex];
    if (!block) continue;
    const route = block.type === "route" ? routeById.get(block.id) : undefined;
    const area = block.type === "area" ? areaById.get(block.id) : undefined;
    if (!route && !area) continue;

    const label = route?.label ?? area?.label ?? "mission block";
    const speed = route?.targetSpeedMS && route.targetSpeedMS > 0 ? route.targetSpeedMS : defaultSpeed;
    if (blockIndex > 0) {
      const previous = activeSequence[blockIndex - 1];
      if (!previous) continue;
      const transfer = transfers.find(
        (item) =>
          item.fromType === previous.type &&
          item.fromId === previous.id &&
          item.toType === block.type &&
          item.toId === block.id,
      );
      if (transfer && transfer.points.length >= 2) {
        events.push({
          t: clock.t,
          kind: "info",
          label: `Transfer to ${label}`,
        });
        for (const [pointIndex, point] of transfer.points.entries()) {
          if (pointIndex === 0) continue;
          const previousPoint = transfer.points[pointIndex - 1];
          if (!previousPoint) continue;
          pushLeg(legs, clock, previousPoint, point, speed, null, 0);
        }
        const transferEnd = transfer.points[transfer.points.length - 1];
        if (transferEnd) prev = transferEnd;
      }
    }

    if (route) {
      const rWaypoints = getMissionRouteWaypoints(norm, route.id);
      for (const waypoint of rWaypoints) {
        const { dwell, offsets } = waypointActionSchedule(waypoint.actions, options.includePhotoCaptureDwell !== false);
        const path = planTransferLeg(prev, waypoint, norm.avoids, norm);
        if (path.blockedByAvoidId || path.points.length < 2) return null;
        for (let pointIndex = 1; pointIndex < path.points.length; pointIndex++) {
          const from = path.points[pointIndex - 1],
            to = path.points[pointIndex];
          if (!from || !to) continue;
          const last = pointIndex === path.points.length - 1;
          pushLeg(
            legs,
            clock,
            from,
            to,
            speed,
            last ? waypoint.seq : null,
            last ? dwell : 0,
            path.hasDetour ? undefined : `route:${route.id}`,
          );
        }
        const arriveT = clock.t - dwell;
        events.push({
          t: arriveT,
          kind: "waypoint",
          label: `Waypoint ${waypoint.seq} reached`,
          seq: waypoint.seq,
          waypointId: waypoint.id,
        });
        for (const [actionIndex, action] of waypoint.actions.entries()) {
          events.push({
            t: arriveT + (offsets[actionIndex] ?? 0),
            kind: "action",
            label: `${action.label} — waypoint ${waypoint.seq}`,
            seq: waypoint.seq,
            waypointId: waypoint.id,
            actionKind: action.kind,
          });
        }
        prev = { x: waypoint.x, y: waypoint.y, z: waypoint.z };
      }
      continue;
    }

    if (area) {
      const scanPoints = generateAreaTraversal(
        area,
        area.scanLines ?? generateAreaScan(area, resolveMissionBlockCameraProfile(norm, area.assignedDroneId)),
      );
      if (scanPoints.length === 0) continue;
      const generatedWaypoints = norm.waypoints
        .filter((waypoint) => waypoint.generatedByArea === area.id)
        .sort((a, b) => a.seq - b.seq);
      const areaAlt = getAreaFlightAltitudeM(area, norm.takeoffAltM, norm.worldType ?? "3D");
      const areaTargets =
        generatedWaypoints.length > 0
          ? generatedWaypoints.map((waypoint) => ({
              waypoint,
              target: waypoint,
            }))
          : scanPoints.map((point) => ({
              waypoint: null,
              target: { x: point.x, y: point.y, z: areaAlt },
            }));
      for (const { waypoint, target } of areaTargets) {
        const actions = waypoint?.actions ?? [];
        const { dwell, offsets } = waypointActionSchedule(actions, options.includePhotoCaptureDwell !== false);
        pushLeg(legs, clock, prev, target, defaultSpeed, waypoint?.seq ?? null, dwell, `area:${area.id}`);
        if (waypoint) {
          const arriveT = clock.t - dwell;
          events.push({
            t: arriveT,
            kind: "waypoint",
            label: `Waypoint ${waypoint.seq} reached`,
            seq: waypoint.seq,
            waypointId: waypoint.id,
          });
          for (const [actionIndex, action] of actions.entries()) {
            events.push({
              t: arriveT + (offsets[actionIndex] ?? 0),
              kind: "action",
              label: `${action.label} — waypoint ${waypoint.seq}`,
              seq: waypoint.seq,
              waypointId: waypoint.id,
              actionKind: action.kind,
            });
          }
        }
        prev = target;
      }
    }
  }

  if (norm.returnHomeOnEnd) {
    const homeAtCruise: EnuVec = {
      x: landingPoint.x,
      y: landingPoint.y,
      z: prev.z,
    };
    events.push({ t: clock.t, kind: "rtl", label: "END — Return home" });
    const returnPath = planTransferLeg(prev, homeAtCruise, norm.avoids, norm);
    if (returnPath.blockedByAvoidId || returnPath.points.length < 2) return null;
    for (let i = 1; i < returnPath.points.length; i++) {
      const from = returnPath.points[i - 1],
        to = returnPath.points[i];
      if (from && to) pushLeg(legs, clock, from, to, defaultSpeed, null, 0);
    }
    prev = homeAtCruise;
  }
  const landPosition: EnuVec = norm.returnHomeOnEnd
    ? { x: landingPoint.x, y: landingPoint.y, z: 0 }
    : { x: prev.x, y: prev.y, z: 0 };
  if (
    norm.avoids.some((zone) => {
      const blocked = isSegmentBlockedByExclusion(prev, landPosition, zone, norm);
      return !blocked.ok || blocked.hit;
    })
  )
    return null;
  pushLeg(legs, clock, prev, landPosition, Math.max(defaultSpeed, 1), null, 0);
  events.push({
    t: clock.t,
    kind: "land",
    label:
      norm.returnHomeOnEnd && (landingPoint.x !== norm.spawn.x || landingPoint.y !== norm.spawn.y)
        ? "Landed at safe landing point"
        : norm.returnHomeOnEnd
          ? "Landed at Home"
          : "Landed at final position",
  });
  events.push({ t: clock.t, kind: "complete", label: "Mission run completed" });

  clock.t = smoothAndRetime(legs, events, norm);
  const failedAtSeq = 0;
  const totalDist = legs.reduce((n, l) => n + l.len, 0);
  events.sort((a, b) => a.t - b.t);
  return { legs, events, duration: clock.t, totalDist, failedAtSeq };
}

function aggregateDronePlans(dronePlans: SimDronePlan[]): SimPlan {
  const events = dronePlans.flatMap((dronePlan) => dronePlan.events).sort((a, b) => a.t - b.t);
  return {
    legs: dronePlans[0]?.legs ?? [],
    events,
    duration: dronePlans.reduce((longest, dronePlan) => Math.max(longest, dronePlan.duration), 0),
    totalDist: dronePlans.reduce((distance, dronePlan) => distance + dronePlan.totalDist, 0),
    failedAtSeq: 0,
    dronePlans,
  };
}

/** Build independent Home-to-Home plans in each drone's ordered mission subsequence. */
export function buildFleetSimPlan(
  mission: StudioMission,
  options: { includePhotoCaptureDwell?: boolean } = {},
): SimPlan | null {
  const normalized = normalizeMissionRoutes(mission);
  if (computeDerivedTransfers(normalized).some((transfer) => transfer.blockedByAvoidId || transfer.errorMessage)) {
    return null;
  }
  const sequence = getMissionSequence(normalized);
  let failedDronePlan = false;
  const dronePlans = (normalized.drones ?? []).flatMap((drone) => {
    const assignedSequence = sequence.filter((item) => {
      if (item.type === "route")
        return normalized.routes?.find((route) => route.id === item.id)?.assignedDroneId === drone.id;
      return normalized.areas.find((area) => area.id === item.id)?.assignedDroneId === drone.id;
    });
    if (assignedSequence.length === 0) return [];

    const assignedRouteIds = new Set(assignedSequence.filter((item) => item.type === "route").map((item) => item.id));
    const assignedAreaIds = new Set(assignedSequence.filter((item) => item.type === "area").map((item) => item.id));
    const firstRouteId = normalized.routes?.[0]?.id;
    const selectedWaypoints = normalized.waypoints.filter((waypoint) => {
      if (waypoint.generatedByArea) return assignedAreaIds.has(waypoint.generatedByArea);
      if (waypoint.generatedByAvoid) return false;
      const routeId = waypoint.routeId ?? firstRouteId;
      return routeId ? assignedRouteIds.has(routeId) : false;
    });
    const droneSpawn = drone.home ?? normalized.spawn;
    const subMission: StudioMission = {
      ...normalized,
      spawn: droneSpawn,
      drones: [drone],
      vehicle: drone.name,
      droneId: drone.profileId,
      routes: (normalized.routes ?? []).filter((route) => assignedRouteIds.has(route.id)),
      areas: normalized.areas.filter((area) => assignedAreaIds.has(area.id)),
      waypoints: selectedWaypoints,
      sequenceOrder: assignedSequence,
      aiWorkflows: (normalized.aiWorkflows ?? []).filter((workflow) =>
        workflow.sequenceType === "route"
          ? assignedRouteIds.has(workflow.sequenceId)
          : assignedAreaIds.has(workflow.sequenceId),
      ),
    };
    const plan = buildSimPlan(subMission, options);
    if (!plan) {
      failedDronePlan = true;
      return [];
    }
    const identifiedEvents = plan.events.map((event) => ({
      ...event,
      droneId: drone.id,
      droneName: drone.name,
      label: `${drone.name} — ${event.label}`,
    }));
    return [
      {
        droneId: drone.id,
        droneName: drone.name,
        ...(drone.profileId ? { profileId: drone.profileId } : {}),
        colorToken: drone.colorToken,
        ...plan,
        events: identifiedEvents,
        plannedDuration: plan.duration,
      },
    ];
  });
  if (failedDronePlan) return null;
  return dronePlans.length > 0 ? aggregateDronePlans(dronePlans) : null;
}

/** Apply the injected mock failure to a base plan (pure; keeps design intact). */
export function applyMockFailure(plan: SimPlan, seq: number): SimPlan {
  if (!(seq >= 1)) return plan;
  const arrival = plan.events.find((e) => e.kind === "waypoint" && e.seq === seq);
  if (!arrival) return plan;
  const failT = arrival.t + 0.5;
  const events = plan.events.filter((e) => e.t <= failT && e.kind !== "complete");
  events.push({
    t: failT,
    kind: "failure",
    label: `Test failure at waypoint ${seq} — run failed`,
    seq,
  });
  events.sort((a, b) => a.t - b.t);
  return { ...plan, events, duration: failT, failedAtSeq: seq };
}

/** Inject one failure into one drone; every other sub-plan keeps its own clock and events. */
export function applyMockFleetFailure(plan: SimPlan, droneId: string | null | undefined, seq: number): SimPlan {
  const dronePlans = plan.dronePlans;
  if (!dronePlans?.length) return applyMockFailure(plan, seq);
  if (!(seq >= 1)) return plan;
  const target = dronePlans.find((dronePlan) => dronePlan.droneId === droneId) ?? dronePlans[0];
  if (!target) return plan;
  const failed = applyMockFailure(target, seq);
  const updatedTarget: SimDronePlan = {
    ...target,
    ...failed,
    plannedDuration: target.plannedDuration,
    events: failed.events.map((event) => ({
      ...event,
      droneId: event.droneId ?? target.droneId,
      droneName: event.droneName ?? target.droneName,
      label: event.droneId ? event.label : `${target.droneName} — ${event.label}`,
    })),
  };
  return aggregateDronePlans(
    dronePlans.map((dronePlan) => (dronePlan.droneId === target.droneId ? updatedTarget : dronePlan)),
  );
}
