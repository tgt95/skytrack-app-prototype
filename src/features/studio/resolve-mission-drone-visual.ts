import type { StudioMission } from "@/domain/mission-model";
import { bundledDroneAssetById, FALLBACK_FPV_DRONE_URL } from "@/features/library/database/bundled-drone-assets";
import { loadDroneGlbAssetBlob } from "@/features/library/database/drone-glb-assets";
import type { WorkspaceDroneProfile } from "@/features/library/database/drone-store-types";
import type { MissionDroneVisualSpec } from "@/features/scene/mission-scene-types";

export const FALLBACK_FPV_VISUAL_SPEC: MissionDroneVisualSpec = {
  key: "fpv",
  url: FALLBACK_FPV_DRONE_URL,
  scale: 0.01,
  headingOffsetRad: 0,
  autoNormalizeCustomScale: false,
};

function normalizeRotationDegrees(value: number | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  return ((value % 360) + 360) % 360;
}

function matchWorkspaceDroneProfile(
  availableDrones: readonly WorkspaceDroneProfile[],
  profileId?: string,
  label?: string,
): WorkspaceDroneProfile | undefined {
  if (profileId) {
    const byId = availableDrones.find((profile) => profile.id === profileId);
    if (byId) return byId;
  }
  const normalizedLabel = label?.trim().toLocaleLowerCase();
  if (!normalizedLabel) return undefined;
  return availableDrones.find(
    (profile) =>
      profile.name.trim().toLocaleLowerCase() === normalizedLabel ||
      profile.legacyLabels.some((legacy) => legacy.trim().toLocaleLowerCase() === normalizedLabel),
  );
}

/**
 * Resolves the Cesium visual specification for a single mission drone from the
 * active workspace's drone profiles, falling back to `mission-fpv-drone.glb`.
 *
 * Rotation convention: `appearanceGlbRotationDegrees` is the model's front
 * azimuth in Y-up glTF coordinates from +X toward +Z (`0°` = +X forward).
 * Cesium `HeadingPitchRoll` rotates clockwise from North, so aligning that
 * front azimuth to forward flight requires `headingOffsetRad = -(deg * PI) / 180`.
 */
export function resolveMissionDroneVisual({
  profileId,
  label,
  availableDrones,
}: {
  profileId?: string;
  label?: string;
  availableDrones: readonly WorkspaceDroneProfile[];
}): MissionDroneVisualSpec {
  const profile = matchWorkspaceDroneProfile(availableDrones, profileId, label);
  if (!profile || profile.appearanceMode !== "imported-glb" || !profile.appearanceGlbAssetId) {
    return FALLBACK_FPV_VISUAL_SPEC;
  }

  const assetId = profile.appearanceGlbAssetId;
  const rotationDeg = normalizeRotationDegrees(profile.appearanceGlbRotationDegrees);
  const headingOffsetRad = rotationDeg === 0 ? 0 : -(rotationDeg * Math.PI) / 180;
  const bundled = bundledDroneAssetById(assetId);
  if (bundled) {
    return {
      key: `${bundled.id}:${rotationDeg}`,
      url: bundled.url,
      scale: bundled.scale,
      headingOffsetRad,
      autoNormalizeCustomScale: false,
    };
  }

  return {
    key: `${assetId}:${rotationDeg}`,
    assetId,
    loadBlob: () => loadDroneGlbAssetBlob(assetId),
    scale: 1,
    headingOffsetRad,
    autoNormalizeCustomScale: true,
  };
}

/** Resolves primary and secondary fleet drone visual specs keyed by `MissionDroneEntry.id`. */
export function resolveMissionDroneVisuals(
  mission: Pick<StudioMission, "droneId" | "vehicle" | "drones">,
  availableDrones: readonly WorkspaceDroneProfile[],
): {
  primaryDroneVisual: MissionDroneVisualSpec;
  fleetDroneVisuals: Record<string, MissionDroneVisualSpec>;
} {
  const primaryEntry = mission.drones?.[0];
  const primaryDroneVisual = resolveMissionDroneVisual({
    profileId: primaryEntry?.profileId ?? mission.droneId,
    label: primaryEntry?.name ?? mission.vehicle,
    availableDrones,
  });

  const fleetDroneVisuals: Record<string, MissionDroneVisualSpec> = {};
  for (const fleetDrone of (mission.drones ?? []).slice(1)) {
    fleetDroneVisuals[fleetDrone.id] = resolveMissionDroneVisual({
      profileId: fleetDrone.profileId,
      label: fleetDrone.name,
      availableDrones,
    });
  }

  return { primaryDroneVisual, fleetDroneVisuals };
}
