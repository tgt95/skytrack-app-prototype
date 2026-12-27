import { DEFAULT_DRONE_GEOMETRY, withDronePayloads } from "@/domain/drone-geometry";
import { DEFAULT_DRONE_ONBOARDING_DATA } from "@/domain/drone-onboarding";
import { DEFAULT_WORKSPACE_ID } from "@/features/library/workspace/workspace-data";
import matrice4eThumbnail from "@/assets/drones/dji-matrice-4e-seed.webp?inline";
import catalog from "@/shared/data/drones.json";
import { normalizeCameraProfiles } from "@/domain/drone-camera";
import { bundledDroneAssetForDroneId } from "./bundled-drone-assets";
import type { DroneDataSourceType, WorkspaceDroneProfile } from "./drone-store-types";

interface CatalogDrone {
  id: string;
  workspaceId?: string;
  ownerName?: string;
  ownerAvatar?: string;
  displayName: string;
  thumbnailAsset?: string;
  manufacturer: string | null;
  model: string;
  dataStatus: string;
  platformType: string;
  aircraft: {
    weightG: number | null;
    maxTakeoffWeightG?: number;
    maxFlightTimeMin: number | null;
    maxSpeedMps: number | null;
    sourceUrls?: string[];
  };
  payloads: Array<{
    id: string;
    type: string;
    manufacturer: string;
    model: string;
    weightG: number | null;
    dimensionsMm?: { length: number; width: number; height: number };
    sourceUrls?: string[];
  }>;
  cameraProfiles?: unknown[];
  notes: string[];
}

const drones = (catalog as { drones: CatalogDrone[] }).drones;

function getSourceType(drone: CatalogDrone): DroneDataSourceType {
  switch (drone.dataStatus) {
    case "OWNER_PROVIDED":
      return "Owner provided";
    case "SOURCE_BACKED_WITH_PLANNER_ESTIMATES":
      return "Manufacturer specification";
    case "MOCK_REFERENCE":
      return "Estimated";
    default:
      return "Unverified";
  }
}

function getSourceUrl(drone: CatalogDrone): string {
  return drone.aircraft.sourceUrls?.[0] ?? drone.payloads.flatMap((payload) => payload.sourceUrls ?? [])[0] ?? "";
}

function toProfile(drone: CatalogDrone): WorkspaceDroneProfile {
  const payloads = drone.payloads.map((payload) => ({
    id: payload.id,
    name: [payload.manufacturer, payload.model].filter(Boolean).join(" "),
    description: `${payload.type} payload`,
    massKg: (payload.weightG ?? 0) / 1000,
    boxX: (payload.dimensionsMm?.length ?? 40) / 1000,
    boxY: (payload.dimensionsMm?.width ?? 40) / 1000,
    boxZ: (payload.dimensionsMm?.height ?? 30) / 1000,
    positionX: 0,
    positionY: 0,
    positionZ: -((payload.dimensionsMm?.height ?? 30) / 2000),
  }));
  const geometry = withDronePayloads(
    {
      ...DEFAULT_DRONE_GEOMETRY,
      ...(drone.aircraft.weightG != null ? { baseMassKg: drone.aircraft.weightG / 1000 } : {}),
    },
    payloads,
  );
  const sourceType = getSourceType(drone);
  const bundledAppearance = bundledDroneAssetForDroneId(drone.id);

  return {
    id: drone.id,
    workspaceId: drone.workspaceId ?? DEFAULT_WORKSPACE_ID,
    ...(drone.ownerName ? { ownerName: drone.ownerName } : {}),
    ...(drone.ownerAvatar ? { ownerAvatar: drone.ownerAvatar } : {}),
    name: drone.displayName,
    ...(drone.thumbnailAsset === "dji-matrice-4e" ? { thumbnailDataUrl: matrice4eThumbnail } : {}),
    manufacturer: drone.manufacturer ?? "",
    model: drone.model,
    profileCode: "blank-legacy",
    missionUseCase: "",
    profileSourceType: sourceType,
    profileSourceLabel:
      drone.dataStatus === "OWNER_PROVIDED"
        ? "Owner-provided drone profile"
        : drone.dataStatus === "SOURCE_BACKED_WITH_PLANNER_ESTIMATES"
          ? "Manufacturer specifications; selected planner fields are estimates"
          : drone.dataStatus === "MOCK_REFERENCE"
            ? "Estimated reference profile"
            : "Partial catalog data",
    profileSourceUrl: getSourceUrl(drone),
    profileSourceDate: "",
    firmwareFamily: drone.manufacturer === "DJI" ? "DJI" : "Unspecified",
    flightControllerModel: "",
    firmwareVersion: "",
    airframe: drone.platformType,
    frameSizeMm: null,
    maxPropDiameterIn: null,
    motorMountPatternMm: "",
    stackMountPatternMm: "",
    frameWeightG: drone.aircraft.weightG,
    maxFlightTimeMin: drone.aircraft.maxFlightTimeMin,
    maxSpeedMps: drone.aircraft.maxSpeedMps,
    maxTakeoffWeightKg: drone.aircraft.maxTakeoffWeightG == null ? null : drone.aircraft.maxTakeoffWeightG / 1000,
    maxPayloadKg: null,
    referenceBuildNote: drone.notes.join(" "),
    legacyLabels: [],
    components: [],
    cameraProfiles: normalizeCameraProfiles(drone.cameraProfiles),
    ...(bundledAppearance
      ? {
          appearanceMode: "imported-glb" as const,
          appearanceGlbAssetId: bundledAppearance.id,
          appearanceGlbFileName: bundledAppearance.fileName,
          appearanceGlbRotationDegrees: bundledAppearance.defaultRotationDegrees,
        }
      : {}),
    geometry,
    onboarding: structuredClone(DEFAULT_DRONE_ONBOARDING_DATA),
  };
}

export function seedDroneCatalogProfiles(): WorkspaceDroneProfile[] {
  return drones.map(toProfile);
}
