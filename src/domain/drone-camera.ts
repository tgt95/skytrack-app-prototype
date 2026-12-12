export interface DroneCameraProfile {
  id: string;
  name: string;
  sensorFormat?: string;
  effectivePixelsMp?: number;
  sensorWidthMm: number;
  sensorHeightMm: number;
  focalLengthMm: number;
  equivalentFocalLength35mm?: number;
  fovDeg?: {
    diagonal?: number;
    horizontal?: number;
    vertical?: number;
  };
  aperture?: string;
  shutter?: string;
  maxDigitalZoom?: number;
  resolutionWidthPx?: number;
  resolutionHeightPx?: number;
  dataStatus?: string;
  sourceNote?: string;
  sourceUrls?: string[];
}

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

export function isDroneCameraProfile(value: unknown): value is DroneCameraProfile {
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

/** Convert camera sensor + focal specs to frustum tangent half-angles. */
export function computeCameraBeamTanHalfFov(
  profile: Pick<DroneCameraProfile, "sensorWidthMm" | "sensorHeightMm" | "focalLengthMm">,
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
