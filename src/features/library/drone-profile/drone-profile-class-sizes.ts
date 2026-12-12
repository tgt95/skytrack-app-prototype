import { DEFAULT_DRONE_GEOMETRY, type DroneGeometry } from "@/domain/drone-geometry";
import type { DroneSizeClass } from "./drone-geometry-fields";

const CLASS_SIZE_SPECS: Record<
  DroneSizeClass,
  {
    frameSizeMm: number;
    baseMassKg: number;
    maxRpm: number;
    thrustPerRotorN: number;
    dimensions: Pick<
      DroneGeometry,
      | "bodyX"
      | "bodyY"
      | "bodyZ"
      | "hubX"
      | "hubY"
      | "rotorZ"
      | "propellerDiameter"
      | "gearX"
      | "gearY"
      | "gearZ"
      | "skidSpacing"
    >;
  }
> = {
  small: {
    frameSizeMm: 65,
    baseMassKg: 0.035,
    maxRpm: 92500,
    thrustPerRotorN: 0.26,
    dimensions: {
      bodyX: 0.018803,
      bodyY: 0.018803,
      bodyZ: 0.010446,
      hubX: 0.022981,
      hubY: 0.022981,
      rotorZ: 0.008357,
      propellerDiameter: 0.02507,
      gearX: 0.031338,
      gearY: 0.002089,
      gearZ: 0.002089,
      skidSpacing: 0.02507,
    },
  },
  medium: {
    frameSizeMm: 225,
    baseMassKg: 0.514,
    maxRpm: 38850,
    thrustPerRotorN: 15.7,
    dimensions: {
      bodyX: 0.065086,
      bodyY: 0.065086,
      bodyZ: 0.036159,
      hubX: 0.07955,
      hubY: 0.07955,
      rotorZ: 0.028927,
      propellerDiameter: 0.086781,
      gearX: 0.108477,
      gearY: 0.007232,
      gearZ: 0.007232,
      skidSpacing: 0.086781,
    },
  },
  large: {
    frameSizeMm: 450,
    baseMassKg: 1.35,
    maxRpm: 13616,
    thrustPerRotorN: 4,
    dimensions: {
      bodyX: 0.130172,
      bodyY: 0.130172,
      bodyZ: 0.072318,
      hubX: 0.159099,
      hubY: 0.159099,
      rotorZ: 0.057854,
      propellerDiameter: 0.173563,
      gearX: 0.216953,
      gearY: 0.014464,
      gearZ: 0.014464,
      skidSpacing: 0.173563,
    },
  },
};

export function geometryForBlankClass(sizeClass: DroneSizeClass, currentGeometry: DroneGeometry) {
  const classSpec = CLASS_SIZE_SPECS[sizeClass];

  return {
    classSpec,
    geometry: {
      ...structuredClone(DEFAULT_DRONE_GEOMETRY),
      ...classSpec.dimensions,
      baseMassKg: classSpec.baseMassKg,
      maxRpm: classSpec.maxRpm,
      thrustPerRotorN: classSpec.thrustPerRotorN,
      payload: currentGeometry.payload,
      additionalPayloads: currentGeometry.additionalPayloads,
      advancedMotor: currentGeometry.advancedMotor,
    },
  };
}
