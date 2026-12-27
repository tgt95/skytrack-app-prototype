import { PlusIcon, TrashIcon } from "@phosphor-icons/react";
import { Button } from "skytrack-ui/button";
import { CheckboxRoot } from "skytrack-ui/checkbox";
import { FieldLabel, FieldRoot } from "skytrack-ui/field";
import { LabeledNumberField } from "@/ui/components/labeled-field";
import {
  DRONE_CAMERA_SLOTS,
  DRONE_SENSOR_TYPES,
  type DroneOnboardingData,
  type DroneSensorProfile,
} from "@/domain/drone-onboarding";
import { DroneDataEntry, DroneDataGrid, DroneInspectorSection } from "./drone-inspector-section";
import { SelectField, TextField } from "./drone-profile-fields";
import { DEFAULT_GLB_ROTATION_DEGREES, DroneAppearanceFields } from "./drone-appearance-fields";
import type { DroneAppearanceMode } from "@/features/library/database/drone-store";

const formatValue = (value: number | null, unit: string) =>
  value === null ? "Not set" : `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 4 }).format(value)} ${unit}`;

function DataNumberField({
  id,
  label,
  value,
  unit,
  step = 0.01,
  onChange,
}: {
  id: string;
  label: string;
  value: number | null;
  unit: string;
  step?: number;
  onChange: (value: number | null) => void;
}) {
  return <LabeledNumberField id={id} label={label} value={value} onValueChange={onChange} unit={unit} step={step} />;
}

function SensorRow({
  sensor,
  index,
  onChange,
  onRemove,
  readOnly,
}: {
  sensor: DroneSensorProfile;
  index: number;
  onChange: (sensor: DroneSensorProfile) => void;
  onRemove: () => void;
  readOnly: boolean;
}) {
  const patch = (values: Partial<DroneSensorProfile>) => onChange({ ...sensor, ...values });
  const fields = [
    ["positionX", "Position X", "m"],
    ["positionY", "Position Y", "m"],
    ["positionZ", "Position Z", "m"],
    ["yawDeg", "Yaw", "°"],
    ["pitchDeg", "Pitch", "°"],
    ["fovDeg", "FOV", "°"],
    ["nearM", "Near", "m"],
    ["farM", "Far", "m"],
  ] as const;
  return (
    <section className="grid gap-4 rounded-(--radius) bg-card-nested p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="text-base font-medium text-foreground">{sensor.sensorType}</div>
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          aria-label={`Remove sensor ${index + 1}`}
          disabled={readOnly}
          onClick={onRemove}
        >
          <TrashIcon />
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <SelectField
          label="Sensor type"
          value={sensor.sensorType}
          options={DRONE_SENSOR_TYPES}
          disabled={readOnly}
          onChange={(sensorType) => patch({ sensorType })}
        />
        <SelectField
          label="Camera slot"
          value={sensor.cameraSlot}
          options={DRONE_CAMERA_SLOTS}
          disabled={readOnly}
          onChange={(cameraSlot) => patch({ cameraSlot })}
        />
        <FieldRoot className="flex flex-row items-center gap-2">
          <FieldLabel className="flex items-center gap-2 font-normal">
            <CheckboxRoot
              checked={sensor.enabled}
              disabled={readOnly}
              onCheckedChange={(checked) => patch({ enabled: checked === true })}
            />
            Sensor on
          </FieldLabel>
        </FieldRoot>
        {readOnly ? (
          <DroneDataGrid>
            <DroneDataEntry label="Frequency" value={formatValue(sensor.frequencyHz, "Hz")} numeric />
          </DroneDataGrid>
        ) : (
          <DataNumberField
            id={`sensor-${sensor.id}-frequency`}
            label="Frequency"
            value={sensor.frequencyHz}
            unit="Hz"
            step={1}
            onChange={(frequencyHz) => frequencyHz !== null && patch({ frequencyHz })}
          />
        )}
      </div>
      {readOnly ? (
        <DroneDataGrid>
          {fields.map(([key, label, unit]) => (
            <DroneDataEntry key={key} label={label} value={formatValue(sensor[key], unit)} numeric />
          ))}
        </DroneDataGrid>
      ) : (
        <div className="grid grid-cols-2 gap-4">
          {fields.map(([key, label, unit]) => (
            <DataNumberField
              key={key}
              id={`sensor-${sensor.id}-${key}`}
              label={label}
              value={sensor[key]}
              unit={unit}
              onChange={(value) => value !== null && patch({ [key]: value })}
            />
          ))}
        </div>
      )}
    </section>
  );
}

export function DroneOnboardingFields({
  section,
  data,
  totalMassKg,
  onPatch,
  onAddSensor,
  onRemoveSensor,
  onPatchSensor,
  appearanceMode = "generated-8-bit",
  appearanceGlbThumbnailDataUrl,
  appearanceGlbFileName,
  appearanceGlbSourceBytes,
  appearanceGlbRotationDegrees = DEFAULT_GLB_ROTATION_DEGREES,
  onAppearanceModeChange,
  onAppearanceGlbImport,
  onAppearanceGlbRotationChange,
  onAppearanceGlbThumbnailChange,
  readOnly = false,
}: {
  section: "sensors" | "calibration" | "appearance";
  data: DroneOnboardingData;
  totalMassKg: number;
  onPatch: (patch: Partial<DroneOnboardingData>) => void;
  onAddSensor: () => void;
  onRemoveSensor: (id: string) => void;
  onPatchSensor: (sensor: DroneSensorProfile) => void;
  appearanceMode?: DroneAppearanceMode;
  appearanceGlbThumbnailDataUrl?: string;
  appearanceGlbFileName?: string;
  appearanceGlbSourceBytes?: Uint8Array | null;
  appearanceGlbRotationDegrees?: number;
  onAppearanceModeChange?: (mode: DroneAppearanceMode) => void;
  onAppearanceGlbImport?: (
    thumbnailDataUrl: string,
    fileName: string,
    sourceBytes: Uint8Array,
    rotationDegrees: number,
  ) => void;
  onAppearanceGlbRotationChange?: (rotationDegrees: number) => void;
  onAppearanceGlbThumbnailChange?: (thumbnailDataUrl: string, rotationDegrees: number) => void;
  readOnly?: boolean;
}) {
  const patchCalibration = (patch: Partial<DroneOnboardingData["calibration"]>) =>
    onPatch({ calibration: { ...data.calibration, ...patch } });
  return (
    <div className="flex flex-col gap-0">
      {section === "sensors" ? (
        <>
          <DroneInspectorSection
            title="Sensors"
            description="Sensor positions and orientation are measured from the unloaded body centre."
          >
            {data.sensors.length ? (
              <div className="grid gap-4">
                {data.sensors.map((sensor, index) => (
                  <SensorRow
                    key={sensor.id}
                    sensor={sensor}
                    index={index}
                    readOnly={readOnly}
                    onChange={onPatchSensor}
                    onRemove={() => onRemoveSensor(sensor.id)}
                  />
                ))}
              </div>
            ) : readOnly ? (
              <p className="m-0 text-sm text-muted-foreground">No sensors configured.</p>
            ) : null}
            <Button type="button" variant="outline" disabled={readOnly} onClick={onAddSensor}>
              <PlusIcon aria-hidden="true" /> Add sensor
            </Button>
          </DroneInspectorSection>
          <DroneInspectorSection title="Sensor noise">
            {readOnly ? (
              <DroneDataGrid>
                <DroneDataEntry
                  label="IMU noise / bias drift"
                  value={data.sensorNoise.imuNoiseBiasDrift || "Not set"}
                />
                <DroneDataEntry label="GPS error margin" value={data.sensorNoise.gpsErrorMargin || "Not set"} />
                <DroneDataEntry label="System latency" value={data.sensorNoise.systemLatency || "Not set"} />
              </DroneDataGrid>
            ) : (
              <div className="grid grid-cols-2 gap-4">
                <TextField
                  label="IMU noise / bias drift"
                  value={data.sensorNoise.imuNoiseBiasDrift}
                  onChange={(imuNoiseBiasDrift) => onPatch({ sensorNoise: { ...data.sensorNoise, imuNoiseBiasDrift } })}
                  placeholder="Not set"
                />
                <TextField
                  label="GPS error margin"
                  value={data.sensorNoise.gpsErrorMargin}
                  onChange={(gpsErrorMargin) => onPatch({ sensorNoise: { ...data.sensorNoise, gpsErrorMargin } })}
                  placeholder="Not set"
                />
                <TextField
                  label="System latency"
                  value={data.sensorNoise.systemLatency}
                  onChange={(systemLatency) => onPatch({ sensorNoise: { ...data.sensorNoise, systemLatency } })}
                  placeholder="Not set"
                />
              </div>
            )}
          </DroneInspectorSection>
        </>
      ) : null}
      {section === "calibration" ? (
        <DroneInspectorSection title="Calibration">
          <SelectField
            label="Calibration source"
            value={data.calibration.source}
            options={["derived", "measured"] as const}
            disabled={readOnly}
            formatOption={(value) => (value === "derived" ? "Derived from geometry" : "Measured")}
            onChange={(source) => patchCalibration({ source })}
          />
          {readOnly ? (
            <DroneDataGrid>
              <DroneDataEntry
                label="Takeoff mass with battery and payload"
                value={`${totalMassKg.toFixed(2)} kg`}
                numeric
              />
              {data.calibration.source === "measured" ? (
                <DroneDataEntry label="Measured on" value={data.calibration.measuredOn || "Not set"} />
              ) : null}
              {(
                [
                  ["centerOfMassX", "CoG X", "m"],
                  ["centerOfMassY", "CoG Y", "m"],
                  ["centerOfMassZ", "CoG Z", "m"],
                  ["ixx", "Ixx", "kg·m²"],
                  ["iyy", "Iyy", "kg·m²"],
                  ["izz", "Izz", "kg·m²"],
                ] as const
              ).map(([key, label, unit]) => (
                <DroneDataEntry
                  key={key}
                  label={label}
                  value={data.calibration.source === "measured" ? formatValue(data.calibration[key], unit) : "—"}
                  numeric
                />
              ))}
            </DroneDataGrid>
          ) : (
            <div className="grid grid-cols-2 gap-4">
              <div className="text-sm text-muted-foreground">Takeoff mass with battery and payload</div>
              <div>{totalMassKg.toFixed(2)} kg</div>
              {data.calibration.source === "measured" ? (
                <TextField
                  label="Measured on"
                  value={data.calibration.measuredOn}
                  type="date"
                  onChange={(measuredOn) => patchCalibration({ measuredOn })}
                />
              ) : null}
              {(
                [
                  ["centerOfMassX", "CoG X", "m"],
                  ["centerOfMassY", "CoG Y", "m"],
                  ["centerOfMassZ", "CoG Z", "m"],
                  ["ixx", "Ixx", "kg·m²"],
                  ["iyy", "Iyy", "kg·m²"],
                  ["izz", "Izz", "kg·m²"],
                ] as const
              ).map(([key, label, unit]) => (
                <DataNumberField
                  key={key}
                  id={`calibration-${key}`}
                  label={label}
                  value={data.calibration[key]}
                  unit={unit}
                  onChange={(value) => patchCalibration({ [key]: value })}
                />
              ))}
            </div>
          )}
        </DroneInspectorSection>
      ) : null}
      {section === "appearance" ? (
        <DroneInspectorSection title="Appearance">
          <DroneAppearanceFields
            mode={appearanceMode}
            thumbnailDataUrl={appearanceGlbThumbnailDataUrl}
            fileName={appearanceGlbFileName}
            glbSourceBytes={appearanceGlbSourceBytes}
            rotationDegrees={appearanceGlbRotationDegrees}
            readOnly={readOnly}
            onModeChange={(mode) => onAppearanceModeChange?.(mode)}
            onImport={(thumbnailDataUrl, fileName, sourceBytes, rotationDegrees) =>
              onAppearanceGlbImport?.(thumbnailDataUrl, fileName, sourceBytes, rotationDegrees)
            }
            onRotationChange={(rotationDegrees) => onAppearanceGlbRotationChange?.(rotationDegrees)}
            onThumbnailChange={(thumbnailDataUrl, rotationDegrees) =>
              onAppearanceGlbThumbnailChange?.(thumbnailDataUrl, rotationDegrees)
            }
          />
        </DroneInspectorSection>
      ) : null}
    </div>
  );
}
