import {
  DEFAULT_DRONE_GEOMETRY,
  type DroneGeometry,
} from "@/domain/drone-geometry";
import type { WorkspaceDroneProfile } from "@/features/library/database/drone-store";

export const QUAD_ARCHETYPE_OPTIONS = [
  "custom",
  "whoop",
  "cinewhoop",
  "freestyle-5",
  "racing-5",
  "long-range-7",
  "gps-camera",
  "delivery",
  "minipro-v6",
] as const;

export type QuadArchetypeId = (typeof QUAD_ARCHETYPE_OPTIONS)[number];

/** A saved archetype that shapes the 3D preview; `custom`/unknown map to the generic quad. */
export type QuadArchetypeShape = Exclude<QuadArchetypeId, "custom">;

export interface QuadDroneArchetype {
  id: QuadArchetypeShape;
  name: string;
  useCase: string;
  frameSizeMm: number;
  propDiameterIn: number;
  geometry: DroneGeometry;
}

function geometry(values: Partial<DroneGeometry>): DroneGeometry {
  return { ...DEFAULT_DRONE_GEOMETRY, ...values };
}

export const QUAD_DRONE_ARCHETYPES: readonly QuadDroneArchetype[] = [
  {
    id: "whoop",
    name: "Tiny Whoop 65 mm",
    useCase: "Indoor FPV",
    frameSizeMm: 65,
    propDiameterIn: 31 / 25.4,
    geometry: geometry({
      baseMassKg: 0.035,
      bodyX: 0.026,
      bodyY: 0.026,
      bodyZ: 0.012,
      hubX: 0.023,
      hubY: 0.023,
      rotorZ: 0.012,
      propellerDiameter: 0.031,
      maxRpm: 92500,
      thrustPerRotorN: 0.26,
      gearX: 0.025,
      gearY: 0.003,
      gearZ: 0.008,
      skidSpacing: 0.02,
    }),
  },
  {
    id: "cinewhoop",
    name: "3-inch cinewhoop",
    useCase: "Smooth video capture",
    frameSizeMm: 147,
    propDiameterIn: 3,
    geometry: geometry({
      baseMassKg: 0.35,
      bodyX: 0.065,
      bodyY: 0.065,
      bodyZ: 0.028,
      hubX: 0.052,
      hubY: 0.052,
      rotorZ: 0.028,
      propellerDiameter: 0.0762,
      maxRpm: 44400,
      thrustPerRotorN: 3,
      gearX: 0.06,
      gearY: 0.008,
      gearZ: 0.012,
      skidSpacing: 0.06,
    }),
  },
  {
    id: "freestyle-5",
    name: "5-inch freestyle quad",
    useCase: "FPV freestyle",
    frameSizeMm: 225,
    propDiameterIn: 5,
    geometry: geometry({
      baseMassKg: 0.514,
      bodyX: 0.112,
      bodyY: 0.046,
      bodyZ: 0.035,
      hubX: 0.0795,
      hubY: 0.0795,
      rotorZ: 0.035,
      propellerDiameter: 0.127,
      maxRpm: 38850,
      thrustPerRotorN: 15.7,
      gearX: 0.1,
      gearY: 0.012,
      gearZ: 0.015,
      skidSpacing: 0.08,
    }),
  },
  {
    id: "racing-5",
    name: "Racing quad",
    useCase: "FPV racing",
    frameSizeMm: 222,
    propDiameterIn: 5,
    geometry: geometry({
      baseMassKg: 0.527,
      bodyX: 0.1,
      bodyY: 0.042,
      bodyZ: 0.03,
      hubX: 0.086,
      hubY: 0.07,
      rotorZ: 0.03,
      propellerDiameter: 0.127,
      maxRpm: 37000,
      thrustPerRotorN: 14.2,
      gearX: 0.09,
      gearY: 0.01,
      gearZ: 0.012,
      skidSpacing: 0.07,
    }),
  },
  {
    id: "long-range-7",
    name: "7-inch long-range quad",
    useCase: "Long-range FPV",
    frameSizeMm: 315,
    propDiameterIn: 7,
    geometry: geometry({
      baseMassKg: 0.9,
      bodyX: 0.13,
      bodyY: 0.08,
      bodyZ: 0.045,
      hubX: 0.1114,
      hubY: 0.1114,
      rotorZ: 0.045,
      propellerDiameter: 0.1778,
      maxRpm: 28860,
      thrustPerRotorN: 8.7,
      gearX: 0.12,
      gearY: 0.015,
      gearZ: 0.018,
      skidSpacing: 0.11,
    }),
  },
  {
    id: "gps-camera",
    name: "GPS camera quad",
    useCase: "Aerial imaging",
    frameSizeMm: 450,
    propDiameterIn: 10,
    geometry: geometry({
      baseMassKg: 1.35,
      bodyX: 0.22,
      bodyY: 0.18,
      bodyZ: 0.07,
      hubX: 0.1591,
      hubY: 0.1591,
      rotorZ: 0.07,
      propellerDiameter: 0.254,
      maxRpm: 13616,
      thrustPerRotorN: 4,
      gearX: 0.3,
      gearY: 0.02,
      gearZ: 0.12,
      skidSpacing: 0.26,
    }),
  },
  {
    id: "delivery",
    name: "Delivery quad",
    useCase: "Parcel delivery",
    frameSizeMm: 690,
    propDiameterIn: 15,
    geometry: geometry({
      baseMassKg: 4.177,
      bodyX: 0.35,
      bodyY: 0.3,
      bodyZ: 0.1,
      hubX: 0.244,
      hubY: 0.244,
      rotorZ: 0.1,
      propellerDiameter: 0.381,
      maxRpm: 8880,
      thrustPerRotorN: 61,
      gearX: 0.48,
      gearY: 0.035,
      gearZ: 0.22,
      skidSpacing: 0.45,
      payload: {
        id: "reference-parcel",
        name: "Parcel",
        description: "Reference payload from the delivery archetype",
        massKg: 1,
        boxX: 0.24,
        boxY: 0.18,
        boxZ: 0.16,
        positionX: 0,
        positionY: 0,
        positionZ: -0.15,
      },
    }),
  },
  {
    id: "minipro-v6",
    name: "MiniPro V6 (PropGuard)",
    useCase: "Autonomous inspection & mapping",
    frameSizeMm: 400,
    propDiameterIn: 8.0,
    geometry: geometry({
      baseMassKg: 1.141,
      bodyX: 0.18,
      bodyY: 0.16,
      bodyZ: 0.08,
      hubX: 0.1414,
      hubY: 0.1414,
      rotorZ: 0.08,
      propellerDiameter: 0.205,
      maxRpm: 16230,
      thrustPerRotorN: 10,
      gearX: 0.22,
      gearY: 0.02,
      gearZ: 0.06,
      skidSpacing: 0.115,
      payload: {
        id: "siyi-a8-mini",
        name: "SIYI A8 Mini 3-Axis Gimbal",
        description: "4K optical zoom camera with 3-axis motorized gimbal",
        massKg: 0.081,
        boxX: 0.026,
        boxY: 0.024,
        boxZ: 0.02,
        positionX: 0.065,
        positionY: 0,
        positionZ: -0.028,
      },
    }),
  },
];

export const QUAD_ARCHETYPE_LABELS: Record<QuadArchetypeId, string> = {
  custom: "Blank quadcopter",
  whoop: "Tiny Whoop 65 mm",
  cinewhoop: "3-inch cinewhoop",
  "freestyle-5": "5-inch freestyle quad",
  "racing-5": "Racing quad",
  "long-range-7": "7-inch long-range quad",
  "gps-camera": "GPS camera quad",
  delivery: "Delivery quad",
  "minipro-v6": "MiniPro V6 (PropGuard)",
};

export function applyQuadArchetype(
  profile: WorkspaceDroneProfile,
  archetypeId: QuadArchetypeShape,
): WorkspaceDroneProfile {
  const archetype = QUAD_DRONE_ARCHETYPES.find(
    (item) => item.id === archetypeId,
  );
  if (!archetype) return profile;

  return {
    ...profile,
    name: archetype.name,
    manufacturer: "",
    model: archetype.name,
    profileCode: archetype.id,
    missionUseCase: archetype.useCase,
    profileSourceType: "Estimated",
    profileSourceLabel: "Drone engineer reference archetype",
    profileSourceUrl: "",
    profileSourceDate: "",
    airframe: "Quadcopter",
    frameSizeMm: archetype.frameSizeMm,
    maxPropDiameterIn: archetype.propDiameterIn,
    referenceBuildNote:
      "Starting geometry from a drone engineering archetype; adjust to match this aircraft.",
    geometry: structuredClone(archetype.geometry),
  };
}

/**
 * Resolve a saved `profileCode` to a known quad archetype shape for the 3D preview.
 * Blank, `custom`, or unrecognised codes keep the generic quad model.
 */
export function resolveQuadArchetypeShape(
  profileCode: string | null | undefined,
): QuadArchetypeShape | null {
  const id = (profileCode ?? "").trim();
  if (!id || id === "custom") return null;
  return QUAD_DRONE_ARCHETYPES.some((archetype) => archetype.id === id)
    ? (id as QuadArchetypeShape)
    : null;
}
