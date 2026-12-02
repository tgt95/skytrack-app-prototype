export interface DroneGeometry {
  baseMassKg: number;
  bodyX: number;
  bodyY: number;
  bodyZ: number;
  hubX: number;
  hubY: number;
  rotorZ: number;
  propellerDiameter: number;
  maxRpm: number;
  thrustPerRotorN: number;
  gearX: number;
  gearY: number;
  gearZ: number;
  skidSpacing: number;
  payload: {
    id?: string;
    name?: string;
    description?: string;
    massKg: number;
    boxX: number;
    boxY: number;
    boxZ: number;
    positionX: number;
    positionY: number;
    positionZ: number;
  } | null;
  additionalPayloads?: Array<NonNullable<DroneGeometry["payload"]>>;
  advancedMotor?: {
    enabled: boolean;
    fixedMotorMassKg: number;
    rotatingMassKg: number;
    rotorInertiaKgM2: number;
    motorSpinUpS: number;
    motorSpinDownS: number;
    reactionTorquePerThrust: number;
  } | null;
}

export const DEFAULT_DRONE_GEOMETRY: DroneGeometry = {
  baseMassKg: 2,
  bodyX: 0.18,
  bodyY: 0.18,
  bodyZ: 0.1,
  hubX: 0.22,
  hubY: 0.22,
  rotorZ: 0.08,
  propellerDiameter: 0.24,
  maxRpm: 10000,
  thrustPerRotorN: 12,
  gearX: 0.3,
  gearY: 0.02,
  gearZ: 0.02,
  skidSpacing: 0.24,
  payload: null,
  additionalPayloads: [],
  advancedMotor: null,
};

/** Starter geometry for a new blank FPV freestyle quadcopter. */
export const DEFAULT_BLANK_QUADCOPTER_GEOMETRY: DroneGeometry = {
  ...DEFAULT_DRONE_GEOMETRY,
  // Match FPVBuilder's 300 mm 5-inch freestyle configuration.
  bodyX: 0.108,
  bodyY: 0.081,
  bodyZ: 0.034,
  // Motor-to-motor diagonal is 300 mm, with symmetric X/Y hub offsets.
  hubX: 0.106066,
  hubY: 0.106066,
  // Preserve the source's low motor stance while meeting Mission Studio's
  // minimum 24 mm rotor-plane clearance from the body datum.
  rotorZ: 0.024,
  propellerDiameter: 0.127,
  // Match the source Matrice runner, 10 mm tube, 120 mm lift, and spacing.
  gearX: 0.2376,
  gearY: 0.01,
  gearZ: 0.12,
  skidSpacing: 0.171,
};

export type DronePayloadGeometry = NonNullable<DroneGeometry["payload"]>;

export function getDronePayloads(
  geometry: DroneGeometry,
): DronePayloadGeometry[] {
  return [
    ...(geometry.payload ? [geometry.payload] : []),
    ...(geometry.additionalPayloads ?? []),
  ];
}

export function withDronePayloads(
  geometry: DroneGeometry,
  payloads: DronePayloadGeometry[],
): DroneGeometry {
  const [payload = null, ...additionalPayloads] = payloads;
  return { ...geometry, payload, additionalPayloads };
}

export type DroneGeometryKey = Exclude<
  keyof DroneGeometry,
  "payload" | "additionalPayloads" | "advancedMotor"
>;
export type DronePayloadGeometryKey = keyof NonNullable<
  DroneGeometry["payload"]
>;

export const DRONE_GEOMETRY_FIELDS: Record<
  DroneGeometryKey,
  {
    label: string;
    unit: string;
    step: number;
    min?: number;
    max?: number;
  }
> = {
  baseMassKg: { label: "Total mass", unit: "kg", step: 0.05, min: 0.01 },
  bodyX: { label: "Body X", unit: "m", step: 0.005, min: 0.01, max: 2 },
  bodyY: { label: "Body Y", unit: "m", step: 0.005, min: 0.01, max: 2 },
  bodyZ: { label: "Body Z", unit: "m", step: 0.005, min: 0.005, max: 2 },
  hubX: {
    label: "Hub ±X from body datum",
    unit: "m",
    step: 0.005,
    min: 0.01,
    max: 5,
  },
  hubY: {
    label: "Hub ±Y from body datum",
    unit: "m",
    step: 0.005,
    min: 0.01,
    max: 5,
  },
  rotorZ: {
    label: "Rotor plane Z from body datum",
    unit: "m",
    step: 0.005,
    min: -2,
    max: 2,
  },
  propellerDiameter: {
    label: "Propeller diameter",
    unit: "m",
    step: 0.005,
    min: 0.02,
    max: 3,
  },
  maxRpm: {
    label: "Maximum rotor RPM",
    unit: "RPM",
    step: 100,
    min: 1,
    max: 100000,
  },
  thrustPerRotorN: {
    label: "Max thrust / rotor",
    unit: "N",
    step: 0.5,
    min: 0.1,
    max: 10000,
  },
  gearX: { label: "Gear X", unit: "m", step: 0.005, min: 0.01, max: 3 },
  gearY: { label: "Gear Y", unit: "m", step: 0.001, min: 0.001, max: 1 },
  gearZ: { label: "Gear Z", unit: "m", step: 0.001, min: 0.001, max: 1 },
  skidSpacing: {
    label: "Skid center spacing",
    unit: "m",
    step: 0.005,
    min: 0.01,
    max: 3,
  },
};

export type DroneGeometryErrors = Partial<
  Record<
    | DroneGeometryKey
    | "rotorClearance"
    | "advancedMotor"
    | `payload.${number}.${DronePayloadGeometryKey}`,
    string
  >
>;

export function isDroneGeometry(value: unknown): value is DroneGeometry {
  if (!value || typeof value !== "object") return false;
  const geometry = value as Partial<DroneGeometry>;
  const numericKeys = Object.keys(DRONE_GEOMETRY_FIELDS) as DroneGeometryKey[];
  if (
    !numericKeys.every(
      (key) =>
        typeof geometry[key] === "number" && Number.isFinite(geometry[key]),
    )
  )
    return false;
  const isPayload = (payload: unknown) => {
    if (!payload || typeof payload !== "object") return false;
    const candidate = payload as Partial<DronePayloadGeometry>;
    return [
      "massKg",
      "boxX",
      "boxY",
      "boxZ",
      "positionX",
      "positionY",
      "positionZ",
    ].every((key) => {
      const field = candidate[key as DronePayloadGeometryKey];
      return typeof field === "number" && Number.isFinite(field);
    });
  };
  if (geometry.payload !== null && !isPayload(geometry.payload)) return false;
  if (
    geometry.additionalPayloads !== undefined &&
    (!Array.isArray(geometry.additionalPayloads) ||
      !geometry.additionalPayloads.every(isPayload))
  )
    return false;
  const motor = geometry.advancedMotor;
  return (
    motor === undefined ||
    motor === null ||
    (typeof motor.enabled === "boolean" &&
      [
        motor.fixedMotorMassKg,
        motor.rotatingMassKg,
        motor.rotorInertiaKgM2,
        motor.motorSpinUpS,
        motor.motorSpinDownS,
        motor.reactionTorquePerThrust,
      ].every((value) => typeof value === "number" && Number.isFinite(value)))
  );
}

export function validateDroneGeometry(
  geometry: DroneGeometry,
): DroneGeometryErrors {
  const errors: DroneGeometryErrors = {};
  for (const [key, meta] of Object.entries(DRONE_GEOMETRY_FIELDS) as [
    DroneGeometryKey,
    (typeof DRONE_GEOMETRY_FIELDS)[DroneGeometryKey],
  ][]) {
    const value = geometry[key];
    if (
      !Number.isFinite(value) ||
      (key !== "rotorZ" && value <= 0) ||
      (meta.min !== undefined && value < meta.min) ||
      (meta.max !== undefined && value > meta.max)
    ) {
      errors[key] =
        meta.min !== undefined && meta.max !== undefined
          ? `Enter a value from ${meta.min} to ${meta.max}.`
          : "Enter a valid value.";
    }
  }
  const clearanceMargin = Math.min(
    0.015,
    Math.max(0.002, geometry.bodyZ * 0.2),
  );
  const minimumRotorZ = geometry.bodyZ / 2 + clearanceMargin;
  if (Math.abs(geometry.rotorZ) < minimumRotorZ) {
    errors.rotorClearance = `Rotor plane must be at least ${minimumRotorZ.toFixed(3)} m above or below the body datum.`;
  }
  for (const [index, payload] of getDronePayloads(geometry).entries()) {
    for (const key of ["massKg", "boxX", "boxY", "boxZ"] as const) {
      if (!Number.isFinite(payload[key]) || payload[key] <= 0) {
        errors[`payload.${index}.${key}`] = "Enter a value greater than 0.";
      }
    }
  }
  if (geometry.advancedMotor?.enabled) {
    for (const value of Object.values(geometry.advancedMotor).filter(
      (value): value is number => typeof value === "number",
    )) {
      if (!Number.isFinite(value) || value < 0) {
        errors.advancedMotor = "Enter valid non-negative motor values.";
        break;
      }
    }
  }
  return errors;
}

export function droneGeometryMass(geometry: DroneGeometry): number {
  return (
    geometry.baseMassKg +
    getDronePayloads(geometry).reduce((sum, payload) => sum + payload.massKg, 0)
  );
}

export function droneGeometryThrustRatio(geometry: DroneGeometry): number {
  return (geometry.thrustPerRotorN * 4) / (droneGeometryMass(geometry) * 9.81);
}
