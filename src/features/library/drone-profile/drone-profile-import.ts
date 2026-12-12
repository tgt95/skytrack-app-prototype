import { validateDroneGeometry, isDroneGeometry, type DroneGeometry } from "@/domain/drone-geometry";
import { DRONE_CAMERA_SLOTS, DRONE_SENSOR_TYPES, type DroneOnboardingData } from "@/domain/drone-onboarding";
import { DEFAULT_DRONE_PID_GAINS } from "@/domain/drone-tuning";

export interface ImportedDroneProfileData {
  displayName: string;
  geometry: DroneGeometry;
  onboarding?: DroneOnboardingData;
}

const MAX_PROFILE_FILE_BYTES = 1_000_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isOptionalFiniteNumber(value: unknown): boolean {
  return value === null || (typeof value === "number" && Number.isFinite(value));
}

function isOnboardingData(value: unknown): value is DroneOnboardingData {
  if (!isRecord(value)) return false;
  const { sensors, sensorNoise, calibration, appearance, manualPid } = value;
  if (
    !Array.isArray(sensors) ||
    !isRecord(sensorNoise) ||
    !isRecord(calibration) ||
    !isRecord(appearance) ||
    !isRecord(manualPid)
  )
    return false;
  const sensorFields = [
    "frequencyHz",
    "positionX",
    "positionY",
    "positionZ",
    "yawDeg",
    "pitchDeg",
    "fovDeg",
    "nearM",
    "farM",
  ];
  if (
    !sensors.every(
      (item) =>
        isRecord(item) &&
        typeof item.id === "string" &&
        DRONE_SENSOR_TYPES.includes(item.sensorType as (typeof DRONE_SENSOR_TYPES)[number]) &&
        DRONE_CAMERA_SLOTS.includes(item.cameraSlot as (typeof DRONE_CAMERA_SLOTS)[number]) &&
        typeof item.enabled === "boolean" &&
        sensorFields.every((field) => typeof item[field] === "number" && Number.isFinite(item[field])),
    )
  )
    return false;
  if (!["imuNoiseBiasDrift", "gpsErrorMargin", "systemLatency"].every((key) => typeof sensorNoise[key] === "string"))
    return false;
  if (
    (calibration.source !== "derived" && calibration.source !== "measured") ||
    !["centerOfMassX", "centerOfMassY", "centerOfMassZ", "ixx", "iyy", "izz"].every((key) =>
      isOptionalFiniteNumber(calibration[key]),
    ) ||
    typeof calibration.measuredOn !== "string"
  )
    return false;
  if (
    (appearance.modelType !== "generated" && appearance.modelType !== "imported") ||
    (appearance.sizing !== "match-profile" && appearance.sizing !== "custom") ||
    ![appearance.widthM, appearance.lengthM, appearance.heightM].every(
      (number) => typeof number === "number" && Number.isFinite(number),
    )
  )
    return false;
  const pidKeys = Object.keys(DEFAULT_DRONE_PID_GAINS);
  return pidKeys.every((key) => typeof manualPid[key] === "number" && Number.isFinite(manualPid[key]));
}

export function parseDroneProfileImport(text: string): ImportedDroneProfileData {
  if (new TextEncoder().encode(text).byteLength > MAX_PROFILE_FILE_BYTES) {
    throw new Error("Profile file is too large. Choose a JSON file under 1 MB.");
  }

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("This file is not valid JSON.");
  }

  if (
    !isRecord(data) ||
    data.format !== "skytrack-drone-profile" ||
    data.schemaVersion !== 1 ||
    !isRecord(data.profile)
  ) {
    throw new Error("Unsupported profile file. Use the SkyTrack drone profile JSON format, version 1.");
  }

  const profile = data.profile;
  if (typeof profile.displayName !== "string" || !profile.displayName.trim() || profile.displayName.length > 120) {
    throw new Error("The profile needs a displayName of 1 to 120 characters.");
  }
  if (!isDroneGeometry(profile.geometry)) {
    throw new Error("The profile geometry is missing or has an unsupported structure.");
  }
  if (Object.keys(validateDroneGeometry(profile.geometry)).length > 0) {
    throw new Error("The profile contains invalid geometry values.");
  }
  if (profile.onboarding !== undefined && !isOnboardingData(profile.onboarding)) {
    throw new Error("The profile onboarding data is invalid or incomplete.");
  }

  return {
    displayName: profile.displayName.trim(),
    geometry: profile.geometry,
    ...(profile.onboarding ? { onboarding: profile.onboarding } : {}),
  };
}

export async function readDroneProfileImport(file: File): Promise<ImportedDroneProfileData> {
  if (!file.name.toLowerCase().endsWith(".json") && file.type !== "application/json") {
    throw new Error("Choose a SkyTrack profile JSON file (.json).");
  }
  if (file.size > MAX_PROFILE_FILE_BYTES) {
    throw new Error("Profile file is too large. Choose a JSON file under 1 MB.");
  }
  return parseDroneProfileImport(await file.text());
}
