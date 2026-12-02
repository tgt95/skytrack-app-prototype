import {
  DEFAULT_DRONE_GEOMETRY,
  type DroneGeometry,
} from "@/domain/drone-geometry";
import type { WorkspaceDroneProfile } from "@/features/library/database/drone-store";

export const QUAD_ARCHETYPE_OPTIONS = ["custom", "blank-legacy"] as const;

export type QuadArchetypeId = (typeof QUAD_ARCHETYPE_OPTIONS)[number];
export type QuadArchetypeShape = Exclude<QuadArchetypeId, "custom">;

export interface QuadDroneArchetype {
  id: QuadArchetypeShape;
  name: string;
  frameSizeMm: number;
  propDiameterIn: number;
  geometry: DroneGeometry;
}

export const QUAD_DRONE_ARCHETYPES: readonly QuadDroneArchetype[] = [
  {
    id: "blank-legacy",
    name: "Blank quadcopter",
    frameSizeMm: 622,
    propDiameterIn: 240 / 25.4,
    geometry: structuredClone(DEFAULT_DRONE_GEOMETRY),
  },
];

export const QUAD_ARCHETYPE_LABELS: Record<QuadArchetypeId, string> = {
  custom: "Blank quadcopter",
  "blank-legacy": "Blank quadcopter",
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
    profileCode: archetype.id,
    frameSizeMm: archetype.frameSizeMm,
    maxPropDiameterIn: archetype.propDiameterIn,
    airframe: "Quadcopter",
    geometry: structuredClone(archetype.geometry),
  };
}

/** All drone profiles use the Blank quadcopter preview, driven by their form values. */
export function resolveQuadArchetypeShape(
  _profileCode: string | null | undefined,
): QuadArchetypeShape {
  return "blank-legacy";
}
