/* transfer-planner.ts — pure module for derived planner transfer paths
   between adjacent Route/Area mission blocks, with Avoid detour handling.
   No React, no Cesium. Prototype mock geometry only; not flight planning. */

import {
  getAreaFlightAltitudeM,
  zoneKindOf,
  type AvoidZone,
  type EnuVec,
  type MissionRouteMeta,
  type StudioMission,
  type ValidationIssue,
  type Waypoint,
} from "./mission-types";
import { getMissionRouteWaypoints, getMissionSequence, normalizeMissionRoutes } from "./mission-sequence";
import { dist3 } from "./geo-math";
import { generateAreaScan, generateAreaTraversal, isValidRing } from "./area-scan";
import {
  avoidTopM,
  checkPlacedExclusionReady,
  detourAroundAvoid,
  isPointBlockedByExclusion,
  isSegmentBlockedByExclusion,
  isUnreadyPlacedFootprintHit,
} from "./avoid-detour";

export interface DerivedTransfer {
  id: string;
  droneId: string;
  fromType: "route" | "area";
  fromId: string;
  fromLabel: string;
  toType: "route" | "area";
  toId: string;
  toLabel: string;
  fromPoint: EnuVec;
  toPoint: EnuVec;
  points: EnuVec[];
  distanceM: number;
  hasDetour: boolean;
  blockedByAvoidId?: string;
  blockedAvoidLabel?: string;
  errorMessage?: string;
}

interface PlanLegResult {
  points: EnuVec[];
  hasDetour: boolean;
  blockedByAvoidId?: string;
  blockedAvoidLabel?: string;
  errorMessage?: string;
}

/** Plan a transfer leg between two 3D positions, detouring around Avoid volumes
    using detourAroundAvoid where possible. Placed Exclusion zones use the
    resolved 3D volume (never falling back to scalar baseAltM/heightM prisms)
    and unready/stale/unresolved placed zones block conservatively on XY hit.
    If blocked by an Avoid volume and no clear detour is found, returns blocked
    info and empty points (never draws a straight line through the Avoid volume). */
export function planTransferLeg(a: EnuVec, b: EnuVec, avoids: AvoidZone[], mission?: StudioMission): PlanLegResult {
  const activeAvoids: AvoidZone[] = [];
  const unreadyPlacedAvoids: AvoidZone[] = [];
  const unreadyMessageById = new Map<string, string>();

  for (const avoid of avoids) {
    if (zoneKindOf(avoid) !== "exclusion") continue;
    if (avoid.placement !== undefined) {
      if (!mission) {
        unreadyPlacedAvoids.push(avoid);
        unreadyMessageById.set(avoid.id, "Mission context is required to verify placed Exclusion volume.");
        continue;
      }
      const ready = checkPlacedExclusionReady(mission, avoid);
      if (!ready.ok) {
        unreadyPlacedAvoids.push(avoid);
        unreadyMessageById.set(avoid.id, `${ready.diagnostic.code}: ${ready.diagnostic.message}`);
        continue;
      }
      activeAvoids.push(avoid);
      continue;
    }
    if (isValidRing(avoid.points) && avoidTopM(avoid) > 0) activeAvoids.push(avoid);
  }

  const blockUnready = (avoid: AvoidZone): PlanLegResult => ({
    points: [],
    hasDetour: false,
    blockedByAvoidId: avoid.id,
    blockedAvoidLabel: avoid.label,
    errorMessage: unreadyMessageById.get(avoid.id),
  });

  // 0. Check if direct transfer leg hits any unready/unavailable placed zone footprint
  for (const avoid of unreadyPlacedAvoids) {
    if (
      isUnreadyPlacedFootprintHit(
        [
          { x: a.x, y: a.y },
          { x: b.x, y: b.y },
        ],
        avoid,
      )
    ) {
      return blockUnready(avoid);
    }
  }

  // 1. Check if either endpoint is inside an active Exclusion volume
  for (const avoid of activeAvoids) {
    const startCheck = isPointBlockedByExclusion(a, avoid, mission);
    if (!startCheck.ok) {
      return {
        points: [],
        hasDetour: false,
        blockedByAvoidId: avoid.id,
        blockedAvoidLabel: avoid.label,
        errorMessage: `${startCheck.diagnostic.code}: ${startCheck.diagnostic.message}`,
      };
    }
    if (startCheck.hit) {
      return {
        points: [],
        hasDetour: false,
        blockedByAvoidId: avoid.id,
        blockedAvoidLabel: avoid.label,
      };
    }
    const endCheck = isPointBlockedByExclusion(b, avoid, mission);
    if (!endCheck.ok) {
      return {
        points: [],
        hasDetour: false,
        blockedByAvoidId: avoid.id,
        blockedAvoidLabel: avoid.label,
        errorMessage: `${endCheck.diagnostic.code}: ${endCheck.diagnostic.message}`,
      };
    }
    if (endCheck.hit) {
      return {
        points: [],
        hasDetour: false,
        blockedByAvoidId: avoid.id,
        blockedAvoidLabel: avoid.label,
      };
    }
  }

  let pts: EnuVec[] = [a, b];
  let hasDetour = false;

  for (let pass = 0; pass < 4; pass += 1) {
    let insertedAny = false;
    for (const avoid of activeAvoids) {
      const others = [...activeAvoids.filter((o) => o.id !== avoid.id), ...unreadyPlacedAvoids];

      for (let k = 0; k < pts.length - 1; k += 1) {
        const segA = pts[k];
        const segB = pts[k + 1];
        if (!segA || !segB) continue;
        const segCheck = isSegmentBlockedByExclusion(segA, segB, avoid, mission);
        if (!segCheck.ok) {
          return {
            points: [],
            hasDetour: false,
            blockedByAvoidId: avoid.id,
            blockedAvoidLabel: avoid.label,
            errorMessage: `${segCheck.diagnostic.code}: ${segCheck.diagnostic.message}`,
          };
        }
        if (!segCheck.hit) continue;

        const corners = detourAroundAvoid(segA, segB, avoid, others, mission);
        if (!corners) {
          return {
            points: [],
            hasDetour: false,
            blockedByAvoidId: avoid.id,
            blockedAvoidLabel: avoid.label,
          };
        }

        const z = Math.round(Math.max(segA.z, segB.z) * 100) / 100;
        const made: EnuVec[] = corners.map((c) => ({
          x: Math.round(c.x * 100) / 100,
          y: Math.round(c.y * 100) / 100,
          z,
        }));

        pts = [...pts.slice(0, k + 1), ...made, ...pts.slice(k + 1)];
        hasDetour = true;
        insertedAny = true;
        break; // Re-check legs in next iteration
      }
    }
    if (!insertedAny) break;
  }

  // Final check: ensure no remaining segment penetrates any active Exclusion volume
  // or unready placed Exclusion zone footprint.
  for (let k = 0; k < pts.length - 1; k += 1) {
    const segA = pts[k];
    const segB = pts[k + 1];
    if (!segA || !segB) continue;
    for (const avoid of unreadyPlacedAvoids) {
      if (
        isUnreadyPlacedFootprintHit(
          [
            { x: segA.x, y: segA.y },
            { x: segB.x, y: segB.y },
          ],
          avoid,
        )
      ) {
        return blockUnready(avoid);
      }
    }
    for (const avoid of activeAvoids) {
      const segCheck = isSegmentBlockedByExclusion(segA, segB, avoid, mission);
      if (!segCheck.ok) {
        return {
          points: [],
          hasDetour: false,
          blockedByAvoidId: avoid.id,
          blockedAvoidLabel: avoid.label,
          errorMessage: `${segCheck.diagnostic.code}: ${segCheck.diagnostic.message}`,
        };
      }
      if (segCheck.hit) {
        return {
          points: [],
          hasDetour: false,
          blockedByAvoidId: avoid.id,
          blockedAvoidLabel: avoid.label,
        };
      }
    }
  }

  return { points: pts, hasDetour };
}

/** Compute transfer paths between adjacent Route/Area blocks in mission
    sequence order. Legacy missions without order metadata stay Route-first. */
export function computeDerivedTransfers(mission: StudioMission): DerivedTransfer[] {
  const normalized = normalizeMissionRoutes(mission);
  const avoids = normalized.avoids ?? [];

  // Group authored waypoints by route
  const routes: { meta: MissionRouteMeta; waypoints: Waypoint[] }[] = [];
  const routeMetas =
    normalized.routes && normalized.routes.length > 0
      ? normalized.routes
      : [
          {
            id: "route-1",
            label: "Route",
            targetSpeedMS: normalized.targetSpeedMS,
          },
        ];

  for (const meta of routeMetas) {
    const wps = getMissionRouteWaypoints(normalized, meta.id);
    if (wps.length > 0) routes.push({ meta, waypoints: wps });
  }

  const areas = (normalized.areas ?? [])
    .filter((a) => isValidRing(a.points))
    .map((area) => ({
      area,
      scanPoints: generateAreaTraversal(area, area.scanLines ?? generateAreaScan(area)),
      generatedWaypoints: normalized.waypoints
        .filter((waypoint) => waypoint.generatedByArea === area.id)
        .sort((a, b) => a.seq - b.seq),
    }))
    .filter(({ scanPoints }) => scanPoints.length > 0);
  const routeById = new Map(routes.map((route) => [route.meta.id, route]));
  const areaById = new Map(areas.map((entry) => [entry.area.id, entry]));
  const activeSequence = getMissionSequence(normalized).filter((item) =>
    item.type === "route" ? routeById.has(item.id) : areaById.has(item.id),
  );

  const endpoint = (item: { type: "route" | "area"; id: string }, side: "start" | "end") => {
    if (item.type === "route") {
      const route = routeById.get(item.id);
      if (!route) return null;
      return side === "start" ? route.waypoints[0] : route.waypoints[route.waypoints.length - 1];
    }
    const entry = areaById.get(item.id);
    if (!entry) return null;
    const pointIndex = side === "start" ? 0 : entry.scanPoints.length - 1;
    const point = entry.scanPoints[pointIndex];
    if (!point) return null;
    const waypoint =
      side === "start" ? entry.generatedWaypoints[0] : entry.generatedWaypoints[entry.generatedWaypoints.length - 1];
    return {
      x: waypoint?.x ?? point.x,
      y: waypoint?.y ?? point.y,
      z: waypoint?.z ?? getAreaFlightAltitudeM(entry.area, normalized.takeoffAltM, normalized.worldType ?? "3D"),
    } satisfies EnuVec;
  };

  const labelFor = (item: { type: "route" | "area"; id: string }) =>
    item.type === "route"
      ? (routeById.get(item.id)?.meta.label ?? "Route")
      : (areaById.get(item.id)?.area.label ?? "Area");

  const sequenceByDrone = new Map<string, typeof activeSequence>();
  for (const item of activeSequence) {
    const assignedDroneId =
      item.type === "route"
        ? routeById.get(item.id)?.meta.assignedDroneId
        : areaById.get(item.id)?.area.assignedDroneId;
    if (!assignedDroneId) continue;
    const droneSequence = sequenceByDrone.get(assignedDroneId) ?? [];
    droneSequence.push(item);
    sequenceByDrone.set(assignedDroneId, droneSequence);
  }

  const transfers: DerivedTransfer[] = [];
  for (const [droneId, droneSequence] of sequenceByDrone) {
    for (let i = 0; i < droneSequence.length - 1; i += 1) {
      const from = droneSequence[i];
      const to = droneSequence[i + 1];
      if (!from || !to) continue;
      const fromPt = endpoint(from, "end");
      const toPt = endpoint(to, "start");
      if (!fromPt || !toPt) continue;

      const leg = planTransferLeg(fromPt, toPt, avoids, normalized);
      const dist =
        leg.points.length >= 2
          ? leg.points.slice(1).reduce((acc, point, index) => {
              const previous = leg.points[index];
              return previous ? acc + dist3(previous, point) : acc;
            }, 0)
          : dist3(fromPt, toPt);
      const fromLabel = labelFor(from);
      const toLabel = labelFor(to);
      const id =
        from.type === "route" && to.type === "route"
          ? `transfer-route-${from.id}-${to.id}`
          : from.type === "route"
            ? `transfer-route-area-${from.id}-${to.id}`
            : to.type === "route"
              ? `transfer-area-route-${from.id}-${to.id}`
              : `transfer-area-${from.id}-${to.id}`;
      const transfer: DerivedTransfer = {
        id,
        droneId,
        fromType: from.type,
        fromId: from.id,
        fromLabel,
        toType: to.type,
        toId: to.id,
        toLabel,
        fromPoint: fromPt,
        toPoint: toPt,
        points: leg.points,
        distanceM: Math.round(dist * 10) / 10,
        hasDetour: leg.hasDetour,
        blockedByAvoidId: leg.blockedByAvoidId,
        blockedAvoidLabel: leg.blockedAvoidLabel,
      };
      if (leg.blockedByAvoidId) {
        transfer.errorMessage = leg.errorMessage
          ? `Transfer between ${fromLabel} and ${toLabel} cannot verify Exclusion zone “${leg.blockedAvoidLabel ?? "Avoid"}” (${leg.errorMessage}).`
          : `Transfer between ${fromLabel} and ${toLabel} enters Avoid volume “${leg.blockedAvoidLabel ?? "Avoid"}” and cannot be detoured.`;
      }
      transfers.push(transfer);
    }
  }
  return transfers;
}

export function validateTransfers(mission: StudioMission): ValidationIssue[] {
  const transfers = computeDerivedTransfers(mission);
  const issues: ValidationIssue[] = [];
  for (const t of transfers) {
    if (t.errorMessage) {
      issues.push({
        id: `transfer-issue-${t.id}`,
        level: "error",
        message: t.errorMessage,
        target: t.blockedByAvoidId ? { kind: "avoid", id: t.blockedByAvoidId } : undefined,
      });
    }
  }
  return issues;
}
