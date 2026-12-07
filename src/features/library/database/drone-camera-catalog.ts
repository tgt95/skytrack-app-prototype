import { STORAGE_KEYS, STORAGE_VERSIONS } from "@/shared/storage-keys";
import catalog from "./seeds/drones.json";
import type { DroneCameraProfile } from "./drone-store-types";

interface SeedDroneCameraEntry {
  id: string;
  displayName: string;
  cameraProfiles?: unknown[];
}

const seedDrones = (catalog as { drones: SeedDroneCameraEntry[] }).drones;

/** Locked default camera profile matching the 39.6 x 21.5 deg beam preview. */
export const DEFAULT_BEAM_CAMERA_PROFILE: DroneCameraProfile = {
  id: "default-beam-camera",
  name: "Default Survey Camera (beam hardcoded)",
  sensorWidthMm: 17.3,
  sensorHeightMm: 9.13,
  focalLengthMm: 24.03,
  resolutionWidthPx: 5280,
  resolutionHeightPx: 2786,
};

export function isDroneCameraProfile(
  value: unknown,
): value is DroneCameraProfile {
  if (typeof value !== "object" || value === null) return false;
  const item = value as Partial<DroneCameraProfile>;
  return (
    typeof item.id === "string" &&
    typeof item.name === "string" &&
    typeof item.sensorWidthMm === "number" &&
    Number.isFinite(item.sensorWidthMm) &&
    item.sensorWidthMm > 0 &&
    typeof item.sensorHeightMm === "number" &&
    Number.isFinite(item.sensorHeightMm) &&
    item.sensorHeightMm > 0 &&
    typeof item.focalLengthMm === "number" &&
    Number.isFinite(item.focalLengthMm) &&
    item.focalLengthMm > 0
  );
}

export function normalizeCameraProfiles(value: unknown): DroneCameraProfile[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isDroneCameraProfile);
}

function readStoredDroneProfiles(): Array<{
  id?: string;
  name?: string;
  cameraProfiles?: unknown[];
}> {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.droneProfiles);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as {
      version?: number;
      profiles?: Array<{
        id?: string;
        name?: string;
        cameraProfiles?: unknown[];
      }>;
    };
    if (
      parsed.version !== STORAGE_VERSIONS.droneProfiles ||
      !Array.isArray(parsed.profiles)
    ) {
      return [];
    }
    return parsed.profiles;
  } catch {
    return [];
  }
}

/** Resolve primary camera payload profile by droneId or vehicle display name. */
export function resolveDroneCameraProfile(
  droneId?: string,
  vehicleName?: string,
): DroneCameraProfile {
  const normalizedName = vehicleName?.trim().toLocaleLowerCase() ?? "";
  for (const stored of readStoredDroneProfiles()) {
    const matches =
      (droneId && stored.id === droneId) ||
      (normalizedName && stored.name?.toLocaleLowerCase() === normalizedName);
    if (!matches) continue;
    const storedProfile = normalizeCameraProfiles(stored.cameraProfiles)[0];
    if (
      storedProfile &&
      !storedProfile.sourceNote?.includes("Locked 39.6x21.5 deg beam seed profile")
    ) {
      return storedProfile;
    }
  }
  for (const seed of seedDrones) {
    const matches =
      (droneId && seed.id === droneId) ||
      (normalizedName && seed.displayName.toLocaleLowerCase() === normalizedName);
    if (!matches) continue;
    const seedProfile = normalizeCameraProfiles(seed.cameraProfiles)[0];
    if (seedProfile) return seedProfile;
  }
  return DEFAULT_BEAM_CAMERA_PROFILE;
}

/** Convert camera sensor + focal specs to frustum tangent half-angles. */
export function computeCameraBeamTanHalfFov(
  profile: Pick<
    DroneCameraProfile,
    "sensorWidthMm" | "sensorHeightMm" | "focalLengthMm"
  >,
) {
  const safeFocal =
    Number.isFinite(profile.focalLengthMm) && profile.focalLengthMm > 0.1
      ? profile.focalLengthMm
      : DEFAULT_BEAM_CAMERA_PROFILE.focalLengthMm;
  const safeW =
    Number.isFinite(profile.sensorWidthMm) && profile.sensorWidthMm > 0.1
      ? profile.sensorWidthMm
      : DEFAULT_BEAM_CAMERA_PROFILE.sensorWidthMm;
  const safeH =
    Number.isFinite(profile.sensorHeightMm) && profile.sensorHeightMm > 0.1
      ? profile.sensorHeightMm
      : DEFAULT_BEAM_CAMERA_PROFILE.sensorHeightMm;
  return {
    tanHalfHfov: safeW / (2 * safeFocal),
    tanHalfVfov: safeH / (2 * safeFocal),
  };
}
