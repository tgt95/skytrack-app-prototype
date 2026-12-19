import { MISSION_DRONE_COLOR_TOKENS, uid, type MissionDroneEntry } from "./mission-types";

export function codeIdentityKey(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 128) return null;
  return trimmed;
}

export function exportMissionDroneFleet(drones: MissionDroneEntry[]): MissionDroneEntry[] {
  return drones.map((drone) => ({
    ...drone,
    ...(drone.home ? { home: { x: drone.home.x, y: drone.home.y } } : {}),
    ...(drone.land ? { land: { x: drone.land.x, y: drone.land.y } } : {}),
  }));
}

export function importMissionDroneFleet(rawDrones: unknown): {
  drones: MissionDroneEntry[];
  hasFleetField: boolean;
  resolveAssignment: (raw: unknown) => string | null | undefined;
} {
  const hasFleetField = Array.isArray(rawDrones);
  const rawEntries = hasFleetField ? rawDrones : [];
  const droneKeyToId = new Map<string, string | null>();
  const drones: MissionDroneEntry[] = [];
  const ambiguousKeys = new Set<string>();
  for (const rawDrone of rawEntries) {
    if (typeof rawDrone !== "object" || rawDrone === null || Array.isArray(rawDrone)) continue;
    const entry = rawDrone as Record<string, unknown>;
    const rawKey = codeIdentityKey(entry.id);
    const id = uid("mission-drone");
    if (rawKey) {
      if (droneKeyToId.has(rawKey)) {
        droneKeyToId.set(rawKey, null);
        ambiguousKeys.add(rawKey);
      } else {
        droneKeyToId.set(rawKey, id);
      }
    }
    const colorToken = MISSION_DRONE_COLOR_TOKENS.includes(entry.colorToken as MissionDroneEntry["colorToken"])
      ? (entry.colorToken as MissionDroneEntry["colorToken"])
      : (MISSION_DRONE_COLOR_TOKENS[drones.length % MISSION_DRONE_COLOR_TOKENS.length] ?? "blue");
    const rawHome = entry.home;
    const home =
      rawHome &&
      typeof rawHome === "object" &&
      !Array.isArray(rawHome) &&
      typeof (rawHome as Record<string, unknown>).x === "number" &&
      Number.isFinite((rawHome as Record<string, unknown>).x) &&
      typeof (rawHome as Record<string, unknown>).y === "number" &&
      Number.isFinite((rawHome as Record<string, unknown>).y)
        ? {
            x: (rawHome as Record<string, unknown>).x as number,
            y: (rawHome as Record<string, unknown>).y as number,
          }
        : undefined;
    const homeElevationM =
      home && typeof entry.homeElevationM === "number" && Number.isFinite(entry.homeElevationM)
        ? entry.homeElevationM
        : undefined;
    const rawLand = entry.land;
    const land =
      rawLand &&
      typeof rawLand === "object" &&
      !Array.isArray(rawLand) &&
      typeof (rawLand as Record<string, unknown>).x === "number" &&
      Number.isFinite((rawLand as Record<string, unknown>).x) &&
      typeof (rawLand as Record<string, unknown>).y === "number" &&
      Number.isFinite((rawLand as Record<string, unknown>).y)
        ? {
            x: (rawLand as Record<string, unknown>).x as number,
            y: (rawLand as Record<string, unknown>).y as number,
          }
        : undefined;
    const landElevationM =
      land && typeof entry.landElevationM === "number" && Number.isFinite(entry.landElevationM)
        ? entry.landElevationM
        : undefined;
    drones.push({
      id,
      ...(typeof entry.profileId === "string" && entry.profileId.trim()
        ? { profileId: entry.profileId.trim().slice(0, 128) }
        : {}),
      name:
        typeof entry.name === "string" && entry.name.trim()
          ? entry.name.trim().slice(0, 120)
          : `Drone ${drones.length + 1}`,
      airframe:
        typeof entry.airframe === "string" && entry.airframe.trim()
          ? entry.airframe.trim().slice(0, 120)
          : "Unknown airframe",
      colorToken,
      ...(home ? { home } : {}),
      ...(homeElevationM !== undefined ? { homeElevationM } : {}),
      ...(land ? { land } : {}),
      ...(landElevationM !== undefined ? { landElevationM } : {}),
    });
  }
  const resolveAssignment = (raw: unknown): string | null | undefined => {
    if (raw === undefined) return undefined;
    if (raw === null) return null;
    const key = codeIdentityKey(raw);
    if (!key || ambiguousKeys.has(key)) return null;
    return droneKeyToId.get(key) ?? null;
  };
  return { drones, hasFleetField, resolveAssignment };
}
