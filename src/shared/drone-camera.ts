import { DEFAULT_BEAM_CAMERA_PROFILE, normalizeCameraProfiles, type DroneCameraProfile } from "@/domain/drone-camera";
import { STORAGE_KEYS, STORAGE_VERSIONS } from "@/shared/storage-keys";
import catalog from "./data/drones.json";
import type { StudioMission } from "@/domain/mission-model";

interface SeedDroneCameraEntry {
  id: string;
  displayName: string;
  cameraProfiles?: unknown[];
}

const seedDrones = (catalog as { drones: SeedDroneCameraEntry[] }).drones;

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
    if (parsed.version !== STORAGE_VERSIONS.droneProfiles || !Array.isArray(parsed.profiles)) {
      return [];
    }
    return parsed.profiles;
  } catch {
    return [];
  }
}

/** Resolve primary camera payload profile by droneId or vehicle display name. */
export function resolveDroneCameraProfile(droneId?: string, vehicleName?: string): DroneCameraProfile {
  const normalizedName = vehicleName?.trim().toLocaleLowerCase() ?? "";
  for (const stored of readStoredDroneProfiles()) {
    const matches =
      (droneId && stored.id === droneId) || (normalizedName && stored.name?.toLocaleLowerCase() === normalizedName);
    if (!matches) continue;
    const storedProfile = normalizeCameraProfiles(stored.cameraProfiles)[0];
    if (storedProfile && !storedProfile.sourceNote?.includes("Locked 39.6x21.5 deg beam seed profile")) {
      return storedProfile;
    }
  }
  for (const seed of seedDrones) {
    const matches =
      (droneId && seed.id === droneId) || (normalizedName && seed.displayName.toLocaleLowerCase() === normalizedName);
    if (!matches) continue;
    const seedProfile = normalizeCameraProfiles(seed.cameraProfiles)[0];
    if (seedProfile) return seedProfile;
  }
  return DEFAULT_BEAM_CAMERA_PROFILE;
}

/** Resolve the saved camera payload for a Route or Area's assigned drone. */
export function resolveMissionBlockCameraProfile(
  mission: Pick<StudioMission, "drones" | "droneId" | "vehicle">,
  assignedDroneId?: string | null,
): DroneCameraProfile {
  const drone = mission.drones?.find((entry) => entry.id === assignedDroneId) ?? mission.drones?.[0];
  return resolveDroneCameraProfile(drone?.profileId ?? mission.droneId, drone?.name ?? mission.vehicle);
}
