const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const ts = require("typescript");
require("./register-typescript.cjs");

const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "@phosphor-icons/react") return { PlusIcon: () => null, TrashIcon: () => null };
  return originalLoad.call(this, request, parent, isMain);
};

require.extensions[".tsx"] = (module, filename) => {
  const output = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
      jsx: ts.JsxEmit.ReactJSX,
    },
    fileName: filename,
  }).outputText;
  module._compile(output, filename);
};

const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { DEFAULT_DRONE_GEOMETRY, validateDroneGeometry } = require("../src/domain/drone-geometry.ts");
const { DEFAULT_DRONE_ONBOARDING_DATA } = require("../src/domain/drone-onboarding.ts");
const {
  DroneGeometryFields,
  DronePayloadFields,
} = require("../src/features/library/drone-profile/drone-geometry-fields.tsx");
const { DroneOnboardingFields } = require("../src/features/library/drone-profile/drone-onboarding-fields.tsx");
const { DroneAppearanceFields } = require("../src/features/library/drone-profile/drone-appearance-fields.tsx");

const render = (Component, props) => renderToStaticMarkup(React.createElement(Component, props));
const callbacks = {
  onPatch() {},
  onPatchProfile() {},
  onAddPayload() {},
  onRemovePayload() {},
  onPatchPayload() {},
  onPatchSensor() {},
  onAddSensor() {},
  onRemoveSensor() {},
  onModeChange() {},
  onImport() {},
  onRotationChange() {},
};
const geometry = {
  ...DEFAULT_DRONE_GEOMETRY,
  payload: {
    id: "payload-a",
    name: "Camera",
    description: "Nadir camera",
    massKg: 0.4,
    boxX: 0.1,
    boxY: 0.08,
    boxZ: 0.03,
    positionX: 0,
    positionY: 0,
    positionZ: -0.1,
  },
  advancedMotor: {
    enabled: true,
    fixedMotorMassKg: 0.03,
    rotatingMassKg: 0.02,
    rotorInertiaKgM2: 0.000144,
    motorSpinUpS: 0.0125,
    motorSpinDownS: 0.025,
    reactionTorquePerThrust: 0.05,
  },
};

test("read-only drone details render values as data lists and lock controls", () => {
  const geometryMarkup = render(DroneGeometryFields, {
    geometry,
    displayName: "Survey Quad",
    errors: validateDroneGeometry(geometry),
    readOnly: true,
    ...callbacks,
  });
  assert.match(geometryMarkup, /<dl/);
  for (const label of ["Display name", "Total mass incl. payloads", "Body X", "Fixed motor mass"])
    assert.match(geometryMarkup, new RegExp(label));
  assert.match(geometryMarkup, /10,000 RPM/);
  assert.doesNotMatch(geometryMarkup, /id="geometry-bodyX"/);
  assert.match(geometryMarkup, /disabled/);
  const payloadMarkup = render(DronePayloadFields, {
    geometry,
    errors: validateDroneGeometry(geometry),
    readOnly: true,
    ...callbacks,
  });
  assert.match(payloadMarkup, /Payload mass/);
  assert.match(payloadMarkup, /Remove payload/);
  assert.doesNotMatch(payloadMarkup, /geometry-payload-0-massKg/);

  const sensors = render(DroneOnboardingFields, {
    section: "sensors",
    data: DEFAULT_DRONE_ONBOARDING_DATA,
    totalMassKg: 2.4,
    readOnly: true,
    ...callbacks,
  });
  assert.match(sensors, /<dl/);
  for (const label of ["Frequency", "Position X", "Yaw", "FOV", "Far", "IMU noise", "Not set"])
    assert.match(sensors, new RegExp(label));
  assert.match(sensors, /Add sensor/);
  assert.match(sensors, /disabled/);
  assert.doesNotMatch(sensors, /sensor-sensor-1-frequency/);

  const calibrationData = {
    ...DEFAULT_DRONE_ONBOARDING_DATA,
    calibration: { ...DEFAULT_DRONE_ONBOARDING_DATA.calibration, source: "measured", measuredOn: "2026-12-27" },
  };
  const calibration = render(DroneOnboardingFields, {
    section: "calibration",
    data: calibrationData,
    totalMassKg: 2.4,
    readOnly: true,
    ...callbacks,
  });
  assert.match(calibration, /Measured on/);
  assert.match(calibration, /2026-12-27/);
  assert.doesNotMatch(calibration, /type="date"/);

  const appearance = render(DroneAppearanceFields, {
    mode: "imported-glb",
    rotationDegrees: 45,
    glbSourceBytes: new Uint8Array([1]),
    readOnly: true,
    ...callbacks,
  });
  assert.match(appearance, /Choose GLB model/);
  assert.match(appearance, /disabled/);
  assert.match(appearance, /Rotate preview clockwise 45 degrees/);
});

test("editable drone details retain form inputs and enabled controls", () => {
  const geometryMarkup = render(DroneGeometryFields, {
    geometry,
    displayName: "Survey Quad",
    errors: validateDroneGeometry(geometry),
    readOnly: false,
    ...callbacks,
  });
  assert.match(geometryMarkup, /Survey Quad/);
  assert.match(geometryMarkup, /geometry-bodyX/);
  assert.doesNotMatch(geometryMarkup, /<dl/);
  assert.doesNotMatch(geometryMarkup, /\sdisabled(?:=""|="true")?(?:\s|>)/);

  const sensors = render(DroneOnboardingFields, {
    section: "sensors",
    data: DEFAULT_DRONE_ONBOARDING_DATA,
    totalMassKg: 2.4,
    readOnly: false,
    ...callbacks,
  });
  assert.match(sensors, /sensor-sensor-1-frequency/);
  assert.match(sensors, /Add sensor/);
  assert.doesNotMatch(sensors, /<dl/);

  const appearance = render(DroneAppearanceFields, {
    mode: "imported-glb",
    rotationDegrees: 45,
    glbSourceBytes: new Uint8Array([1]),
    readOnly: false,
    ...callbacks,
  });
  assert.match(appearance, /Choose GLB model/);
  assert.doesNotMatch(appearance, /\sdisabled(?:=""|="true")?(?:\s|>)/);
});
