import type { QuadArchetypeShape } from "@/features/library/drone-profile/quad-drone-archetypes";

export type QuadLandingStyle = "dual-skids";

export type QuadGpsMastStyle = "top-deck" | "rear-leaning";

/** Visual settings for the single Blank quadcopter preview. */
export interface QuadArchetypeVisuals {
  /** Ring duct around every rotor. */
  ducts: boolean;
  /** Low rounded canopy over the body. */
  canopy: boolean;
  /** Nose camera tilt and optional protective cage. */
  fpvCamera: { tiltDeg: number; cage: boolean } | null;
  /** Propeller blade count (source prop tables). */
  propBlades: number;
  /** LED strip segments on rear arms. */
  ledStrips: boolean;
  /** 2-axis gimbal camera under the nose. */
  gimbalCamera: boolean;
  /** Taller, wider landing gear with diagonal legs. */
  extendedLandingGear: boolean;
  /** Landing gear structure. */
  landingStyle: QuadLandingStyle;
  /** Fuselage construction style. */
  frameStyle: "solid-box" | "carbon-sandwich";
  /** Motor rendering style. */
  motorStyle: "standard" | "fpv-outrunner";
  /** Semi-transparent propeller blades. */
  translucentProps: boolean;
  /** Translucent battery clearance envelope. */
  batteryGhost: boolean;
  /** Cargo bay rails around the payload. */
  cargoBay: boolean;
  /** GPS antenna mast and puck style. */
  gpsMast: QuadGpsMastStyle | null;
  /** Forward stereo depth camera bar. */
  stereoCamera: boolean;
  /** Downward optical flow / rangefinder sensor. */
  opticalFlow: boolean;
  /** Top UWB positioning module on deck. */
  uwbBoard: boolean;
  /** Companion computer heatsink and fan on top deck. */
  jetsonHeatsink: boolean;
}

export const DEFAULT_ARCHETYPE_VISUALS: QuadArchetypeVisuals = {
  ducts: false,
  canopy: false,
  fpvCamera: null,
  propBlades: 2,
  ledStrips: false,
  gimbalCamera: false,
  extendedLandingGear: false,
  landingStyle: "dual-skids",
  frameStyle: "solid-box",
  motorStyle: "standard",
  translucentProps: false,
  batteryGhost: false,
  cargoBay: false,
  gpsMast: null,
  stereoCamera: false,
  opticalFlow: false,
  uwbBoard: false,
  jetsonHeatsink: false,
};

export const QUAD_ARCHETYPE_VISUALS: Record<QuadArchetypeShape, Partial<QuadArchetypeVisuals>> = {
  "blank-legacy": {},
};

export function resolveArchetypeVisuals(archetype: QuadArchetypeShape | null): QuadArchetypeVisuals {
  if (!archetype) return DEFAULT_ARCHETYPE_VISUALS;
  return { ...DEFAULT_ARCHETYPE_VISUALS, ...QUAD_ARCHETYPE_VISUALS[archetype] };
}

/** Duct outer wall thickness; keeps ducted framing margins consistent. */
export function ductWallForDiameter(diameter: number): number {
  return Math.max(0.001, diameter * 0.02);
}
