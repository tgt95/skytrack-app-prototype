import type { QuadArchetypeShape } from "../quad-drone-archetypes";

export type QuadLandingStyle =
  | "dual-skids"
  | "whoop-feet"
  | "cinewhoop-ducts"
  | "fpv-skid-pads"
  | "tall-skids"
  | "delivery-frame"
  | "minipro-legs";

export type QuadGpsMastStyle = "top-deck" | "rear-leaning";

/**
 * Archetype-specific visual structure for the Mission Studio Three.js preview.
 *
 * Shape cues are adapted (not copied) from the user-owned `drone-engineer-design`
 * source engine (`src/engine/drone-engine.js`, Fig. 01-07). All craft stay
 * quadcopters; only silhouette and accessory structure vary. Dimensions always
 * come from the live `DroneGeometry`, so form edits update the selected shape.
 */
export interface QuadArchetypeVisuals {
  /** Ring duct around every rotor (source: ducted whoop / cinewhoop frames). */
  ducts: boolean;
  /** Low rounded canopy over the body (source: whoop TPU/poly canopy). */
  canopy: boolean;
  /** Nose FPV camera tilted up, optional protective cage (source FPV cameras). */
  fpvCamera: { tiltDeg: number; cage: boolean } | null;
  /** Propeller blade count (source prop tables). */
  propBlades: number;
  /** LED strip segments on rear arms (source: racing LED strips). */
  ledStrips: boolean;
  /** 2-axis gimbal camera under the nose (source: GPS camera gimbal). */
  gimbalCamera: boolean;
  /** Taller, wider landing gear with diagonal legs (source: GPS camera gear). */
  extendedLandingGear: boolean;
  /** Landing gear archetype style (compact feet, ducts, FPV pads, tall skids, delivery frame). */
  landingStyle: QuadLandingStyle;
  /** Fuselage construction style (solid enclosed shell vs open carbon sandwich plates + standoffs). */
  frameStyle: "solid-box" | "carbon-sandwich";
  /** Motor rendering style (standard two-piece vs detailed FPV outrunner bell + locknut + phase wires). */
  motorStyle: "standard" | "fpv-outrunner";
  /** Semi-transparent polycarbonate propeller blades. */
  translucentProps: boolean;
  /** Translucent volumetric clearance envelope for LiPo battery. */
  batteryGhost: boolean;
  /** Proportionate cargo bay rails around the payload (source: delivery cargo bay). */
  cargoBay: boolean;
  /** GPS antenna mast and puck style (source: Fig. 04 rear-leaning, Fig. 06 top-deck). */
  gpsMast: QuadGpsMastStyle | null;
  /** Forward dual stereo depth camera bar (60mm baseline IMX219 sensors, source: MiniPro V6). */
  stereoCamera: boolean;
  /** Downward optical flow / rangefinder sensor under belly (source: MiniPro V6). */
  opticalFlow: boolean;
  /** Top UWB positioning module on deck (source: MiniPro V6). */
  uwbBoard: boolean;
  /** Companion computer Jetson Orin Nano with extruded cooling heatsink and fan on top deck (source: MiniPro V6). */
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

/**
 * Per-archetype kits. Source references (drone-engineer-design):
 * - whoop Fig.02 "Tiny Whoop 65 mm": 65 mm ducted frame, canopy, 4-blade 31 mm props, nano FPV cam.
 * - cinewhoop Fig.03 "3-inch cinewhoop": printed ducts + bumpers, 3" props, 147 mm wheelbase.
 * - freestyle-5 Fig.01 "5-inch freestyle quad": true-X carbon, 225 mm, analog FPV cam ~30°, 3-blade.
 * - racing-5 Fig.05 "5-inch racing quad": low stretched-X, nano cam ~48°, LED rear arms, 3-blade.
 * - long-range-7 Fig.04 "7-inch long range": 315 mm true-X, 6 mm arms, FPV cam ~15-20°, 2-blade.
 * - gps-camera Fig.06 "GPS camera drone": F450/X500 class, 450 mm, 2-axis gimbal under nose,
 *   GPS+compass mast, tall 4-leg + 2-skid landing gear, 10" 2-blade.
 * - delivery Fig.07 "Delivery drone": 690 mm folding frame, cargo bay + winch + parcel, 15" 2-blade.
 */
export const QUAD_ARCHETYPE_VISUALS: Record<
  QuadArchetypeShape,
  Partial<QuadArchetypeVisuals>
> = {
  whoop: {
    ducts: true,
    canopy: true,
    fpvCamera: { tiltDeg: 20, cage: false },
    propBlades: 4,
    landingStyle: "whoop-feet",
  },
  cinewhoop: {
    ducts: true,
    propBlades: 3,
    landingStyle: "cinewhoop-ducts",
    fpvCamera: { tiltDeg: 25, cage: false },
  },
  "freestyle-5": {
    fpvCamera: { tiltDeg: 30, cage: true },
    propBlades: 3,
    landingStyle: "fpv-skid-pads",
    frameStyle: "carbon-sandwich",
    motorStyle: "fpv-outrunner",
    translucentProps: true,
    batteryGhost: true,
  },
  "racing-5": {
    fpvCamera: { tiltDeg: 48, cage: false },
    propBlades: 3,
    ledStrips: true,
    landingStyle: "fpv-skid-pads",
  },
  "long-range-7": {
    fpvCamera: { tiltDeg: 18, cage: false },
    propBlades: 2,
    landingStyle: "fpv-skid-pads",
    gpsMast: "rear-leaning",
  },
  "gps-camera": {
    gimbalCamera: true,
    extendedLandingGear: true,
    propBlades: 2,
    landingStyle: "tall-skids",
    gpsMast: "top-deck",
  },
  delivery: {
    cargoBay: true,
    propBlades: 2,
    landingStyle: "delivery-frame",
    gpsMast: "top-deck",
  },
  "minipro-v6": {
    ducts: true,
    gimbalCamera: true,
    propBlades: 2,
    landingStyle: "minipro-legs",
    frameStyle: "carbon-sandwich",
    motorStyle: "fpv-outrunner",
    translucentProps: false,
    batteryGhost: false,
    stereoCamera: true,
    opticalFlow: true,
    uwbBoard: true,
    jetsonHeatsink: true,
  },
};

export function resolveArchetypeVisuals(
  archetype: QuadArchetypeShape | null,
): QuadArchetypeVisuals {
  if (!archetype) return DEFAULT_ARCHETYPE_VISUALS;
  return { ...DEFAULT_ARCHETYPE_VISUALS, ...QUAD_ARCHETYPE_VISUALS[archetype] };
}

/** Duct outer wall thickness; keeps ducted framing margins consistent. */
export function ductWallForDiameter(diameter: number): number {
  return Math.max(0.001, diameter * 0.02);
}
