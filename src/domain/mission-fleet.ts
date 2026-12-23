import {
  MISSION_DRONE_COLOR_TOKENS,
  uid,
  type EnuPoint,
  type MissionDroneColorToken,
  type MissionDroneEntry,
  type MissionRouteMeta,
  type StudioMission,
} from "./mission-types";
import { normalizeMissionRoutes } from "./mission-sequence";

export interface MissionDroneProfileSnapshot {
  profileId: string;
  name: string;
  airframe: string;
}

function profileEntry(
  snapshot: MissionDroneProfileSnapshot,
  identity: Pick<MissionDroneEntry, "id" | "colorToken">,
): MissionDroneEntry {
  const profileId = snapshot.profileId.trim();
  return {
    ...identity,
    profileId,
    name: snapshot.name.trim().slice(0, 120) || "Drone",
    airframe: snapshot.airframe.trim().slice(0, 120) || "Unknown airframe",
  };
}

function withPrimary(mission: StudioMission, drones: MissionDroneEntry[]): StudioMission {
  const primary = drones[0];
  if (!primary) return mission;
  return {
    ...mission,
    drones,
    vehicle: primary.name,
    droneId: primary.profileId,
    ...(primary.home ? { spawn: { x: primary.home.x, y: primary.home.y } } : {}),
  };
}

export function addMissionDroneProfile(mission: StudioMission, snapshot: MissionDroneProfileSnapshot): StudioMission {
  const normalized = normalizeMissionRoutes(mission);
  const profileId = snapshot.profileId.trim();
  if (!profileId || normalized.drones?.some((drone) => drone.profileId === profileId)) return mission;
  const drones = normalized.drones ?? [];
  const colorToken = MISSION_DRONE_COLOR_TOKENS[drones.length % MISSION_DRONE_COLOR_TOKENS.length] ?? "blue";
  const drone = profileEntry(snapshot, { id: uid("drone"), colorToken: colorToken as MissionDroneColorToken });
  return withPrimary(normalized, [...drones, drone]);
}

/** Promote a current member or replace the primary's profile snapshot in place. */
export function selectMissionPrimaryDrone(
  mission: StudioMission,
  snapshot: MissionDroneProfileSnapshot,
): StudioMission {
  const normalized = normalizeMissionRoutes(mission);
  const profileId = snapshot.profileId.trim();
  if (!profileId) return mission;
  const drones = normalized.drones ?? [];
  const existingIndex = drones.findIndex((drone) => drone.profileId === profileId);
  if (existingIndex === 0) return mission;
  if (existingIndex > 0) {
    const selected = drones[existingIndex];
    if (!selected) return mission;
    return withPrimary(normalized, [selected, ...drones.filter((_, index) => index !== existingIndex)]);
  }
  const primary = drones[0];
  if (!primary) return mission;
  const replacement = profileEntry(snapshot, primary);
  return withPrimary(normalized, [replacement, ...drones.slice(1)]);
}

export function promoteMissionDrone(mission: StudioMission, droneId: string): StudioMission {
  const normalized = normalizeMissionRoutes(mission);
  const drones = normalized.drones ?? [];
  const index = drones.findIndex((drone) => drone.id === droneId);
  if (index <= 0) return mission;
  const selected = drones[index];
  if (!selected) return mission;
  return withPrimary(normalized, [selected, ...drones.filter((_, entryIndex) => entryIndex !== index)]);
}

export function removeMissionDrone(mission: StudioMission, droneId: string): StudioMission {
  const normalized = normalizeMissionRoutes(mission);
  const drones = normalized.drones ?? [];
  if (drones.length <= 1 || !drones.some((drone) => drone.id === droneId)) return mission;
  const remaining = drones.filter((drone) => drone.id !== droneId);
  const routeAssignment = (route: MissionRouteMeta) =>
    route.assignedDroneId === droneId ? { ...route, assignedDroneId: null } : route;
  return withPrimary(
    {
      ...normalized,
      routes: (normalized.routes ?? []).map(routeAssignment),
      areas: normalized.areas.map((area) =>
        area.assignedDroneId === droneId ? { ...area, assignedDroneId: null } : area,
      ),
    },
    remaining,
  );
}

export function assignMissionBlock(
  mission: StudioMission,
  kind: "route" | "area",
  id: string,
  droneId: string | null,
): StudioMission {
  const normalized = normalizeMissionRoutes(mission);
  const validDroneId = normalized.drones?.some((drone) => drone.id === droneId) ? droneId : null;
  if (kind === "route") {
    const routes = (normalized.routes ?? []).map((route) =>
      route.id === id ? { ...route, assignedDroneId: validDroneId } : route,
    );
    if (routes.every((route, index) => route === normalized.routes?.[index])) return mission;
    return { ...normalized, routes };
  }
  const areas = normalized.areas.map((area) => (area.id === id ? { ...area, assignedDroneId: validDroneId } : area));
  if (areas.every((area, index) => area === normalized.areas[index])) return mission;
  return { ...normalized, areas };
}

export interface MissionHomeGroup {
  key: string;
  point: EnuPoint;
  drones: MissionDroneEntry[];
  includesPrimary: boolean;
  label: string;
  description: string;
}

/** Cluster drones whose Take-off points coincide so maps render one merged badge (e.g. "TAKE-OFF · 3 drones"). */
export function groupMissionDroneHomes(mission: StudioMission, toleranceM = 0.15): MissionHomeGroup[] {
  const drones = mission.drones ?? [];
  if (drones.length === 0) {
    return [
      {
        key: "primary",
        point: mission.spawn,
        drones: [],
        includesPrimary: true,
        label: "TAKE-OFF",
        description: "Drone Take-off point",
      },
    ];
  }
  const groups: Array<{ point: EnuPoint; drones: MissionDroneEntry[]; includesPrimary: boolean }> = [];
  drones.forEach((drone, index) => {
    const point = drone.home ?? mission.spawn;
    const match = groups.find((group) => Math.hypot(group.point.x - point.x, group.point.y - point.y) <= toleranceM);
    if (match) {
      match.drones.push(drone);
      if (index === 0) match.includesPrimary = true;
    } else {
      groups.push({ point, drones: [drone], includesPrimary: index === 0 });
    }
  });
  return groups.map((group) => {
    const first = group.drones[0]!;
    const count = group.drones.length;
    const names = group.drones.map((drone) => drone.name).join(", ");
    const label =
      drones.length <= 1 ? "TAKE-OFF" : count > 1 ? `TAKE-OFF · ${count} drones` : `TAKE-OFF · ${first.name}`;
    const description = count > 1 ? `Shared Take-off (${names})` : `${first.name} Take-off`;
    return {
      key: group.includesPrimary ? "primary" : first.id,
      point: group.point,
      drones: group.drones,
      includesPrimary: group.includesPrimary,
      label,
      description,
    };
  });
}

/** Return the ENU Home point for one mission drone, falling back to mission.spawn. */
export function getMissionDroneHome(mission: StudioMission, droneId?: string | null): EnuPoint {
  if (!droneId) return mission.spawn;
  const drone = mission.drones?.find((entry) => entry.id === droneId);
  return drone?.home ?? mission.spawn;
}

/** Set the ENU Home point (and optional snapped surface elevation) for one drone. */
export function setMissionDroneHome(
  mission: StudioMission,
  droneId: string | null | undefined,
  point: EnuPoint,
  elevationM?: number,
): StudioMission {
  const normalized = normalizeMissionRoutes(mission);
  const drones = normalized.drones ?? [];
  const nextHome = { x: point.x, y: point.y };
  const safeElevation =
    typeof elevationM === "number" && Number.isFinite(elevationM) ? Math.round(elevationM * 100) / 100 : undefined;
  const targetIndex = droneId ? drones.findIndex((drone) => drone.id === droneId) : 0;
  const effectiveIndex = targetIndex >= 0 ? targetIndex : 0;
  const nextDrones = drones.map((drone, index) => {
    if (index !== effectiveIndex) return drone;
    const { homeElevationM: _prev, ...rest } = drone;
    return {
      ...rest,
      home: nextHome,
      ...(safeElevation !== undefined ? { homeElevationM: safeElevation } : {}),
    };
  });
  if (effectiveIndex === 0) {
    return {
      ...normalized,
      drones: nextDrones,
      spawn: nextHome,
      worldHome: undefined,
    };
  }
  return {
    ...normalized,
    drones: nextDrones,
  };
}

/** Return the designated ENU Land point for one drone, falling back to its Home (then mission.spawn). */
export function getMissionDroneLand(mission: StudioMission, droneId?: string | null): EnuPoint {
  const drone = droneId ? mission.drones?.find((entry) => entry.id === droneId) : mission.drones?.[0];
  return drone?.land ?? drone?.home ?? mission.spawn;
}

/** Set an explicit ENU Land point (and optional snapped surface elevation) for one drone. */
export function setMissionDroneLand(
  mission: StudioMission,
  droneId: string | null | undefined,
  point: EnuPoint,
  elevationM?: number,
): StudioMission {
  const normalized = normalizeMissionRoutes(mission);
  const drones = normalized.drones ?? [];
  const nextLand = { x: point.x, y: point.y };
  const safeElevation =
    typeof elevationM === "number" && Number.isFinite(elevationM) ? Math.round(elevationM * 100) / 100 : undefined;
  const targetIndex = droneId ? drones.findIndex((drone) => drone.id === droneId) : 0;
  const effectiveIndex = targetIndex >= 0 ? targetIndex : 0;
  const nextDrones = drones.map((drone, index) => {
    if (index !== effectiveIndex) return drone;
    const { landElevationM: _prev, ...rest } = drone;
    return {
      ...rest,
      land: nextLand,
      ...(safeElevation !== undefined ? { landElevationM: safeElevation } : {}),
    };
  });
  return {
    ...normalized,
    drones: nextDrones,
  };
}

/** Clear a drone's explicit Land point so it automatically returns to its Home point. */
export function clearMissionDroneLand(mission: StudioMission, droneId: string | null | undefined): StudioMission {
  const normalized = normalizeMissionRoutes(mission);
  const drones = normalized.drones ?? [];
  const targetIndex = droneId ? drones.findIndex((drone) => drone.id === droneId) : 0;
  const effectiveIndex = targetIndex >= 0 ? targetIndex : 0;
  const target = drones[effectiveIndex];
  if (!target || (!target.land && target.landElevationM === undefined)) return mission;
  const nextDrones = drones.map((drone, index) => {
    if (index !== effectiveIndex) return drone;
    const { land: _land, landElevationM: _elev, ...rest } = drone;
    return rest;
  });
  return {
    ...normalized,
    drones: nextDrones,
  };
}

/** Cluster drones with explicit Land points so maps render one merged badge (e.g. "LAND · 3 drones"). */
export function groupMissionDroneLands(mission: StudioMission, toleranceM = 0.15): MissionHomeGroup[] {
  const drones = mission.drones ?? [];
  const withLand = drones
    .map((drone, index) => ({ drone, index }))
    .filter((entry): entry is { drone: MissionDroneEntry & { land: EnuPoint }; index: number } =>
      Boolean(entry.drone.land),
    );
  if (withLand.length === 0) return [];
  const groups: Array<{ point: EnuPoint; drones: MissionDroneEntry[]; includesPrimary: boolean }> = [];
  for (const { drone, index } of withLand) {
    const point = drone.land;
    const match = groups.find((group) => Math.hypot(group.point.x - point.x, group.point.y - point.y) <= toleranceM);
    if (match) {
      match.drones.push(drone);
      if (index === 0) match.includesPrimary = true;
    } else {
      groups.push({ point, drones: [drone], includesPrimary: index === 0 });
    }
  }
  return groups.map((group) => {
    const first = group.drones[0]!;
    const count = group.drones.length;
    const names = group.drones.map((drone) => drone.name).join(", ");
    const label = drones.length <= 1 ? "LAND" : count > 1 ? `LAND · ${count} drones` : `LAND · ${first.name}`;
    const description = count > 1 ? `Shared Land point (${names})` : `${first.name} Land point`;
    return {
      key: group.includesPrimary ? "primary" : first.id,
      point: group.point,
      drones: group.drones,
      includesPrimary: group.includesPrimary,
      label,
      description,
    };
  });
}
