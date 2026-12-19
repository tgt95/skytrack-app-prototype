/* Route/Area sequence ordering for the Mission Studio domain.
   Types, defaults, and Recon canonicalization stay in `mission-types.ts`. */

import {
  canonicalizeReconSettings,
  MISSION_DRONE_COLOR_TOKENS,
  type MissionDroneEntry,
  type MissionDroneColorToken,
  type MissionRouteMeta,
  type MissionSequenceItem,
  type StudioMission,
  type Waypoint,
} from "./mission-types";

function safeMissionDroneKey(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  const key = value
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 96);
  return key || fallback;
}

function normalizeMissionFleet(mission: StudioMission): StudioMission {
  const legacyId = `legacy-${safeMissionDroneKey(mission.id, "mission")}`;
  const rawEntries = Array.isArray(mission.drones) ? mission.drones : [];
  const entries =
    rawEntries.length > 0
      ? rawEntries.filter((entry): entry is MissionDroneEntry => Boolean(entry && typeof entry === "object"))
      : [
          {
            id: legacyId,
            profileId: mission.droneId,
            name: mission.vehicle || "Drone",
            airframe: "Unknown airframe",
            colorToken: MISSION_DRONE_COLOR_TOKENS[0],
          } satisfies MissionDroneEntry,
        ];
  const seen = new Set<string>();
  const seenProfileIds = new Set<string>();
  const seenColorTokens = new Set<MissionDroneColorToken>();
  const drones = entries.map((entry, index) => {
    const baseId = safeMissionDroneKey(entry.id, `drone-${index + 1}`);
    let id = baseId;
    let copy = 2;
    while (seen.has(id)) id = `${baseId}-copy-${copy++}`;
    seen.add(id);
    const rawToken = entry.colorToken;
    const requestedColor = MISSION_DRONE_COLOR_TOKENS.includes(rawToken as MissionDroneColorToken)
      ? (rawToken as MissionDroneColorToken)
      : undefined;
    const fallbackColor = MISSION_DRONE_COLOR_TOKENS.find((token) => !seenColorTokens.has(token));
    const colorToken =
      requestedColor && !seenColorTokens.has(requestedColor)
        ? requestedColor
        : (fallbackColor ?? MISSION_DRONE_COLOR_TOKENS[index % MISSION_DRONE_COLOR_TOKENS.length] ?? "blue");
    seenColorTokens.add(colorToken);
    const candidateProfileId =
      typeof entry.profileId === "string" && entry.profileId.trim().length > 0
        ? entry.profileId.trim().slice(0, 128)
        : undefined;
    const profileId = candidateProfileId && !seenProfileIds.has(candidateProfileId) ? candidateProfileId : undefined;
    if (profileId) seenProfileIds.add(profileId);
    const rawHome = entry.home;
    const home =
      rawHome &&
      typeof rawHome === "object" &&
      typeof rawHome.x === "number" &&
      Number.isFinite(rawHome.x) &&
      typeof rawHome.y === "number" &&
      Number.isFinite(rawHome.y)
        ? { x: rawHome.x, y: rawHome.y }
        : undefined;
    const homeElevationM =
      home && typeof entry.homeElevationM === "number" && Number.isFinite(entry.homeElevationM)
        ? entry.homeElevationM
        : undefined;
    const rawLand = entry.land;
    const land =
      rawLand &&
      typeof rawLand === "object" &&
      typeof rawLand.x === "number" &&
      Number.isFinite(rawLand.x) &&
      typeof rawLand.y === "number" &&
      Number.isFinite(rawLand.y)
        ? { x: rawLand.x, y: rawLand.y }
        : undefined;
    const landElevationM =
      land && typeof entry.landElevationM === "number" && Number.isFinite(entry.landElevationM)
        ? entry.landElevationM
        : undefined;
    return {
      id,
      ...(profileId ? { profileId } : {}),
      name:
        typeof entry.name === "string" && entry.name.trim() ? entry.name.trim().slice(0, 120) : `Drone ${index + 1}`,
      airframe:
        typeof entry.airframe === "string" && entry.airframe.trim()
          ? entry.airframe.trim().slice(0, 120)
          : "Unknown airframe",
      colorToken,
      ...(home ? { home } : {}),
      ...(homeElevationM !== undefined ? { homeElevationM } : {}),
      ...(land ? { land } : {}),
      ...(landElevationM !== undefined ? { landElevationM } : {}),
    } satisfies MissionDroneEntry;
  });
  const safeDrones =
    drones.length > 0
      ? drones
      : [
          {
            id: legacyId,
            ...(mission.droneId ? { profileId: mission.droneId } : {}),
            name: mission.vehicle || "Drone",
            airframe: "Unknown airframe",
            colorToken: MISSION_DRONE_COLOR_TOKENS[0],
          } satisfies MissionDroneEntry,
        ];
  const primary = safeDrones[0]!;
  const validIds = new Set(safeDrones.map((entry) => entry.id));
  const assignedDroneId = (value: unknown): string | null => {
    if (value === undefined) return primary.id;
    if (typeof value !== "string") return null;
    const id = safeMissionDroneKey(value, "");
    return validIds.has(id) ? id : null;
  };
  return {
    ...mission,
    drones: safeDrones,
    vehicle: primary.name,
    droneId: primary.profileId,
    routes: (mission.routes ?? []).map((route) => ({
      ...route,
      assignedDroneId: assignedDroneId(route.assignedDroneId),
    })),
    areas: (mission.areas ?? []).map((area) => ({ ...area, assignedDroneId: assignedDroneId(area.assignedDroneId) })),
  };
}

export function renumber(waypoints: Waypoint[]): Waypoint[] {
  return waypoints.map((w, i) => ({ ...w, seq: i + 1 }));
}

/** Move waypoint `id` to final 0-based position `toIndex`, preserving ids,
    coordinates, actions and Area/Avoid provenance. Returns a renumbered list;
    the caller recomputes order-dependent detours once and commits through the
    existing undo/redo history. No-op (same array contents) when id is missing
    or already at `toIndex`. */
export function reorderWaypoints(waypoints: Waypoint[], id: string, toIndex: number): Waypoint[] {
  const from = waypoints.findIndex((w) => w.id === id);
  if (from < 0) return waypoints;
  const at = Math.max(0, Math.min(toIndex, waypoints.length - 1));
  if (from === at) return waypoints;
  const list = [...waypoints];
  const [moved] = list.splice(from, 1);
  if (moved === undefined) return waypoints;
  list.splice(at, 0, moved);
  return renumber(list);
}

/** Normalize mission routes: ensures each authored waypoint is attributed
    to a valid Route block, defaulting legacy single-route waypoints to Route 1. */
export function normalizeMissionRoutes(mission: StudioMission): StudioMission {
  const authored = mission.waypoints.filter((w) => !w.generatedByArea && !w.generatedByAvoid);
  let routes = mission.routes ? mission.routes.map(canonicalizeReconSettings) : [];
  if (routes.length === 0) {
    if (authored.length > 0) {
      routes = [{ id: "route-1", label: "Route", targetSpeedMS: mission.targetSpeedMS }];
    }
  }
  const validRouteIds = new Set(routes.map((r) => r.id));
  const defaultRouteId = routes[0]?.id ?? "route-1";
  const waypoints = mission.waypoints.map((w) => {
    if (w.generatedByArea || w.generatedByAvoid) return w;
    if (!w.routeId || !validRouteIds.has(w.routeId)) {
      return { ...w, routeId: defaultRouteId };
    }
    return w;
  });
  // Route metadata is a sequence block only while it owns authored geometry.
  // Old snapshots and hand-edited Code JSON can otherwise keep an empty Route
  // in the Design pane even though transfer planning and Preview omit it.
  routes = routes.filter((route, routeIndex) =>
    waypoints.some(
      (waypoint) =>
        !waypoint.generatedByArea &&
        !waypoint.generatedByAvoid &&
        (waypoint.routeId === route.id || (!waypoint.routeId && routeIndex === 0)),
    ),
  );
  const activeRouteIds = new Set(routes.map((route) => route.id));
  const activeAreaIds = new Set((mission.areas ?? []).map((area) => area.id));
  const sequenceOrder = Array.isArray(mission.sequenceOrder)
    ? mission.sequenceOrder.filter((item) =>
        item?.type === "route" ? activeRouteIds.has(item.id) : item?.type === "area" && activeAreaIds.has(item.id),
      )
    : mission.sequenceOrder;
  const areas = (mission.areas ?? []).map(canonicalizeReconSettings);
  const normalizedMission = normalizeMissionFleet({ ...mission, routes, areas, waypoints, sequenceOrder });
  return normalizeMissionAIWorkflows(normalizedMission);
}

/** Keep workflow anchors valid after waypoint deletion, area regeneration, or
    reordering. Missing/reversed stop points become an explicit unconfigured
    stop; a missing start or sequence removes the orphaned workflow. */
export function normalizeMissionAIWorkflows(mission: StudioMission): StudioMission {
  const routes = getMissionRoutes(mission);
  const waypoints = mission.waypoints;
  const areas = mission.areas ?? [];
  const aiWorkflows = (mission.aiWorkflows ?? []).flatMap((workflow) => {
    const start = waypoints.find((waypoint) => waypoint.id === workflow.startWaypointId);
    const stop = workflow.stopWaypointId
      ? waypoints.find((waypoint) => waypoint.id === workflow.stopWaypointId)
      : undefined;
    const belongsToSequence = (waypoint: Waypoint | undefined) =>
      Boolean(waypoint) &&
      (workflow.sequenceType === "area"
        ? waypoint?.generatedByArea === workflow.sequenceId
        : !waypoint?.generatedByArea &&
          !waypoint?.generatedByAvoid &&
          (waypoint?.routeId === workflow.sequenceId || (!waypoint?.routeId && routes[0]?.id === workflow.sequenceId)));
    if (
      !belongsToSequence(start) ||
      (workflow.sequenceType === "area" && !areas.some((area) => area.id === workflow.sequenceId)) ||
      (workflow.sequenceType === "route" && !routes.some((route) => route.id === workflow.sequenceId))
    )
      return [];
    const startActions = start?.actions ?? [];
    const startAfterActionId =
      workflow.startAfterActionId && startActions.some((action) => action.id === workflow.startAfterActionId)
        ? workflow.startAfterActionId
        : null;
    const sequenceWaypoints = waypoints
      .filter((waypoint) =>
        workflow.sequenceType === "area"
          ? waypoint.generatedByArea === workflow.sequenceId
          : !waypoint.generatedByArea &&
            !waypoint.generatedByAvoid &&
            (waypoint.routeId === workflow.sequenceId || (!waypoint.routeId && routes[0]?.id === workflow.sequenceId)),
      )
      .sort((a, b) => a.seq - b.seq);
    const startIndex = sequenceWaypoints.findIndex((waypoint) => waypoint.id === workflow.startWaypointId);
    const validStop = workflow.stopWaypointId && belongsToSequence(stop) ? stop : undefined;
    const stopIndex = validStop
      ? sequenceWaypoints.findIndex((waypoint) => waypoint.id === workflow.stopWaypointId)
      : -1;
    return [
      {
        ...workflow,
        startAfterActionId,
        ...(workflow.stopWaypointId && (!validStop || stopIndex < startIndex) ? { stopWaypointId: null } : {}),
      },
    ];
  });
  return { ...mission, aiWorkflows };
}

export function getMissionRoutes(mission: StudioMission): MissionRouteMeta[] {
  if (mission.routes && mission.routes.length > 0) return mission.routes;
  const authored = mission.waypoints.filter((w) => !w.generatedByArea && !w.generatedByAvoid);
  if (authored.length > 0) {
    return [{ id: "route-1", label: "Route", targetSpeedMS: mission.targetSpeedMS }];
  }
  return [];
}

/** Return authored waypoints for one Route in the same order shown by `seq`.
    Code snapshots can preserve array order while waypoint sequence changes. */
export function getMissionRouteWaypoints(mission: StudioMission, routeId: string): Waypoint[] {
  const routes = getMissionRoutes(mission);
  const routeIndex = routes.findIndex((route) => route.id === routeId);
  if (routeIndex < 0) return [];
  return mission.waypoints
    .filter(
      (waypoint) =>
        !waypoint.generatedByArea &&
        !waypoint.generatedByAvoid &&
        (waypoint.routeId === routeId || (!waypoint.routeId && routeIndex === 0)),
    )
    .sort((a, b) => a.seq - b.seq);
}

/** Return the mission's Route/Area block order. Legacy missions without the
    field retain their historical Route-first ordering. Missing references in
    newer snapshots are appended using that same stable fallback order. */
export function getMissionSequence(mission: StudioMission): MissionSequenceItem[] {
  const fallback: MissionSequenceItem[] = [
    ...getMissionRoutes(mission).map((route) => ({
      type: "route" as const,
      id: route.id,
    })),
    ...(mission.areas ?? []).map((area) => ({
      type: "area" as const,
      id: area.id,
    })),
  ];
  if (!Array.isArray(mission.sequenceOrder) || mission.sequenceOrder.length === 0) return fallback;

  const valid = new Set<string>();
  for (const route of getMissionRoutes(mission)) valid.add(`route:${route.id}`);
  for (const area of mission.areas ?? []) valid.add(`area:${area.id}`);

  const ordered: MissionSequenceItem[] = [];
  const seen = new Set<string>();
  for (const item of mission.sequenceOrder) {
    if ((item?.type !== "route" && item?.type !== "area") || typeof item.id !== "string") continue;
    const key = `${item.type}:${item.id}`;
    if (!valid.has(key) || seen.has(key)) continue;
    seen.add(key);
    ordered.push({ type: item.type, id: item.id });
  }
  for (const item of fallback) {
    const key = `${item.type}:${item.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    ordered.push(item);
  }
  return ordered;
}

/** Append a newly created Route/Area to the saved block order exactly once. */
export function appendMissionSequenceItem(mission: StudioMission, item: MissionSequenceItem): MissionSequenceItem[] {
  const order = getMissionSequence(mission);
  return order.some((entry) => entry.type === item.type && entry.id === item.id) ? order : [...order, item];
}

/** Remove a deleted Route/Area from the explicit sequence. */
export function removeMissionSequenceItem(mission: StudioMission, item: MissionSequenceItem): MissionSequenceItem[] {
  return getMissionSequence(mission).filter((entry) => !(entry.type === item.type && entry.id === item.id));
}
