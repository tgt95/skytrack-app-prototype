import type { Viewer } from "cesium";
import type { StudioMission } from "@/domain/mission-model";
import { curveParameter } from "@/features/simulation/simulation-curve";
import type { SimDronePlan, SimLeg, SimPlan } from "@/features/simulation/simulation-types";
import {
  missionAreaReferenceGroundElevation,
  missionGroundElevation,
  missionWaypointGroundElevation,
} from "./mission-ground-elevation";

type CesiumNS = typeof import("cesium");
type ActivePlan = (Pick<SimPlan, "legs" | "duration"> & { dronePlans?: SimDronePlan[] }) | SimDronePlan;

/** Resolve the active leg and normalized curve parameter [0, 1] at simulation time t. */
export function activeLegForTime(plan: ActivePlan, t: number): { leg: SimLeg; u: number } | null {
  const targetPlan = "dronePlans" in plan && plan.dronePlans?.[0] ? plan.dronePlans[0] : plan;
  if (targetPlan.legs.length === 0) return null;
  const clamped = Math.max(0, Math.min(t, targetPlan.duration));
  for (const leg of targetPlan.legs) {
    if (clamped < leg.t1) {
      const span = leg.t1 - leg.t0;
      const fraction = span > 1e-9 ? (clamped - leg.t0) / span : 1;
      return { leg, u: curveParameter(leg, fraction) };
    }
    if (leg.dwell > 0 && clamped < leg.t1 + leg.dwell) {
      return { leg, u: 1 };
    }
  }
  const last = targetPlan.legs[targetPlan.legs.length - 1];
  return last ? { leg: last, u: 1 } : null;
}

/**
 * Resolve ground elevation for a simulated pose.
 * In 2D DEM mode (`terrainLayer` present), sample continuous terrain at `point`.
 * In 3D World mode (`!terrainLayer`), linearly interpolate between the active leg's
 * endpoint ground elevations so transfers from/to elevated pads track the 3D polylines.
 */
export function missionGroundElevationForSample(
  viewer: Viewer,
  Cesium: CesiumNS,
  mission: StudioMission,
  origin: { lat: number; lng: number },
  plan: ActivePlan | null | undefined,
  t: number,
  point: { x: number; y: number; generatedByArea?: string },
): number {
  if (point.generatedByArea) {
    const waypoint = mission.waypoints.find(
      (candidate) =>
        candidate.generatedByArea === point.generatedByArea &&
        Math.hypot(candidate.x - point.x, candidate.y - point.y) <= 0.05,
    );
    if (waypoint) return missionWaypointGroundElevation(viewer, Cesium, mission, origin, waypoint);
  }
  const active = plan ? activeLegForTime(plan, t) : null;
  if (active?.leg.curveGroup?.startsWith("area:")) {
    const areaId = active.leg.curveGroup.slice("area:".length);
    const area = mission.areas.find((candidate) => candidate.id === areaId);
    const reference = area ? missionAreaReferenceGroundElevation(viewer, Cesium, mission, origin, area) : null;
    if (reference !== null) return reference;
  }
  if (active && !active.leg.curveGroup?.startsWith("route:")) {
    const groundAtEndpoint = (x: number, y: number) => {
      const waypoint = mission.waypoints.find((candidate) => Math.hypot(candidate.x - x, candidate.y - y) <= 0.05);
      const area = waypoint?.generatedByArea
        ? mission.areas.find((candidate) => candidate.id === waypoint.generatedByArea)
        : undefined;
      const reference = area ? missionAreaReferenceGroundElevation(viewer, Cesium, mission, origin, area) : null;
      return reference ?? missionGroundElevation(viewer, Cesium, mission, origin, { x, y });
    };
    const groundA = groundAtEndpoint(active.leg.ax, active.leg.ay);
    const groundB = groundAtEndpoint(active.leg.bx, active.leg.by);
    const areaEndpoint = mission.waypoints.some(
      (waypoint) =>
        waypoint.generatedByArea &&
        [active.leg.ax, active.leg.ay, active.leg.bx, active.leg.by].every(Number.isFinite) &&
        (Math.hypot(waypoint.x - active.leg.ax, waypoint.y - active.leg.ay) <= 0.05 ||
          Math.hypot(waypoint.x - active.leg.bx, waypoint.y - active.leg.by) <= 0.05) &&
        mission.areas.some(
          (area) => area.id === waypoint.generatedByArea && area.reconnaissance?.terrainAwareness !== true,
        ),
    );
    if (areaEndpoint) return groundA + (groundB - groundA) * active.u;
  }
  if (mission.terrainLayer || !plan) return missionGroundElevation(viewer, Cesium, mission, origin, point);
  if (!active) return missionGroundElevation(viewer, Cesium, mission, origin, point);
  const groundA = missionGroundElevation(viewer, Cesium, mission, origin, { x: active.leg.ax, y: active.leg.ay });
  const groundB = missionGroundElevation(viewer, Cesium, mission, origin, { x: active.leg.bx, y: active.leg.by });
  return groundA + (groundB - groundA) * active.u;
}

/** Convert a simulated mission-relative altitude to Cesium height using leg-aware ground elevation. */
export function missionRenderedHeightForSample(
  viewer: Viewer,
  Cesium: CesiumNS,
  mission: StudioMission,
  origin: { lat: number; lng: number },
  plan: ActivePlan | null | undefined,
  t: number,
  point: { x: number; y: number; z: number; generatedByArea?: string },
): number {
  return missionGroundElevationForSample(viewer, Cesium, mission, origin, plan, t, point) + point.z;
}
