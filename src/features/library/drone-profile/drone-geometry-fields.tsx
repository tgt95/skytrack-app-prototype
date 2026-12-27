import { PlusIcon } from "@phosphor-icons/react";
import { useRef, useState } from "react";
import { Button } from "skytrack-ui/button";
import { CheckboxRoot } from "skytrack-ui/checkbox";
import { ChoiceButton, ChoiceGroup } from "skytrack-ui/choice-button";
import { FieldLabel, FieldRoot } from "skytrack-ui/field";
import { Switch, SwitchThumb } from "skytrack-ui/switch";
import { Tabs, TabsList, TabsPanel, TabsTab } from "skytrack-ui/tabs";
import { LabeledNumberField } from "@/ui/components/labeled-field";
import {
  DRONE_GEOMETRY_FIELDS,
  droneGeometryMass,
  getDronePayloads,
  validateDroneGeometry,
  type DroneGeometry,
  type DroneGeometryKey,
} from "@/domain/drone-geometry";
import { DroneDataEntry, DroneDataGrid, DroneInspectorSection } from "./drone-inspector-section";
import { TextField } from "./drone-profile-fields";
import { QUAD_DRONE_ARCHETYPES, type QuadArchetypeId } from "./quad-drone-archetypes";

export { DronePayloadFields } from "./drone-payload-fields";
export type DroneProfileSource = "custom" | "class" | "catalog";
export type DroneSizeClass = "small" | "medium" | "large";

const DEFAULT_ADVANCED_MOTOR = {
  enabled: true,
  fixedMotorMassKg: 0.03,
  rotatingMassKg: 0.02,
  rotorInertiaKgM2: 1.44e-4,
  motorSpinUpS: 0.0125,
  motorSpinDownS: 0.025,
  reactionTorquePerThrust: 0.05,
};
const ADVANCED_FIELDS = [
  ["fixedMotorMassKg", "Fixed motor mass / rotor", "kg", 0.001],
  ["rotatingMassKg", "Rotating mass / rotor", "kg", 0.001],
  ["rotorInertiaKgM2", "Rotor inertia Jr", "kg·m²", 0.000001],
  ["motorSpinUpS", "Motor spin-up time constant", "s", 0.001],
  ["motorSpinDownS", "Motor spin-down time constant", "s", 0.001],
  ["reactionTorquePerThrust", "Reaction torque / thrust", "m", 0.01],
] as const;

function displayNumber(value: number, unit: string) {
  const maximumFractionDigits = unit === "RPM" ? 0 : 4;
  return `${new Intl.NumberFormat("en-US", { maximumFractionDigits }).format(value)} ${unit}`;
}

function GeometryField({
  id,
  label,
  value,
  unit,
  step,
  error,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  unit: string;
  step: number;
  error?: string;
  onChange: (value: number) => void;
}) {
  return (
    <LabeledNumberField
      id={id}
      label={label}
      value={Number.isFinite(value) ? value : null}
      onValueChange={(next) => onChange(next ?? Number.NaN)}
      unit={unit}
      step={step}
      error={error}
    />
  );
}

export function DroneGeometryFields({
  geometry,
  displayName,
  archetypeId,
  profileSource,
  classSize,
  errors,
  onPatch,
  onPatchProfile,
  onProfileSourceChange,
  onArchetypeChange,
  onClassSizeChange,
  onImportProfile,
  readOnly = false,
}: {
  geometry: DroneGeometry;
  displayName: string;
  archetypeId?: QuadArchetypeId;
  classSize?: DroneSizeClass;
  profileSource?: DroneProfileSource;
  errors: ReturnType<typeof validateDroneGeometry>;
  onPatch: (patch: Partial<DroneGeometry>) => void;
  onPatchProfile: (patch: { name?: string }) => void;
  onProfileSourceChange?: (source: DroneProfileSource) => void;
  onArchetypeChange?: (archetypeId: QuadArchetypeId) => void;
  onClassSizeChange?: (sizeClass: DroneSizeClass) => void;
  onImportProfile?: (file: File) => Promise<void>;
  readOnly?: boolean;
}) {
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [importError, setImportError] = useState("");
  const [importStatus, setImportStatus] = useState("");
  const importInputRef = useRef<HTMLInputElement>(null);
  const groups: { title: string; fields: DroneGeometryKey[] }[] = [
    { title: "Body box", fields: ["bodyX", "bodyY", "bodyZ"] },
    {
      title: "Rotor hubs and motor",
      fields: ["hubX", "hubY", "rotorZ", "propellerDiameter", "maxRpm", "thrustPerRotorN"],
    },
    { title: "Landing gear · two box skids", fields: ["gearX", "gearY", "gearZ", "skidSpacing"] },
  ];
  const advancedVisible = readOnly ? Boolean(geometry.advancedMotor?.enabled) : advancedOpen;

  return (
    <div className="flex flex-col gap-0">
      <DroneInspectorSection title="Profile">
        {archetypeId !== undefined && profileSource !== undefined && onProfileSourceChange && onArchetypeChange ? (
          <FieldRoot className="flex min-w-0 flex-col gap-2">
            <FieldLabel id="drone-profile-source-label">Source</FieldLabel>
            <Tabs
              value={profileSource}
              onValueChange={(next) => onProfileSourceChange(String(next) as DroneProfileSource)}
              className="min-w-0 gap-2"
            >
              <TabsList aria-labelledby="drone-profile-source-label" variant="filled" size="default" width="full">
                <TabsTab value="custom" disabled={readOnly}>
                  Custom
                </TabsTab>
                <TabsTab value="class" disabled={readOnly}>
                  Class
                </TabsTab>
                <TabsTab value="catalog" disabled={readOnly}>
                  SkyTrack Catalog
                </TabsTab>
              </TabsList>
              <TabsPanel value="class">
                <ChoiceGroup
                  disabled={readOnly}
                  value={classSize ?? "large"}
                  onValueChange={(next: unknown) => onClassSizeChange?.(String(next) as DroneSizeClass)}
                  className="flex flex-wrap gap-2"
                >
                  {(["small", "medium", "large"] as const).map((size) => (
                    <ChoiceButton
                      key={size}
                      value={size}
                      disabled={readOnly}
                      size="sm"
                      selectedVariant="subtle"
                      showCheckmark={false}
                    >
                      {size === "small" ? "Small" : size === "medium" ? "Medium" : "Large"}
                    </ChoiceButton>
                  ))}
                </ChoiceGroup>
              </TabsPanel>
              <TabsPanel value="catalog">
                <ChoiceGroup
                  disabled={readOnly}
                  value={QUAD_DRONE_ARCHETYPES.some((item) => item.id === archetypeId) ? archetypeId : ""}
                  onValueChange={(next: unknown) => onArchetypeChange(String(next) as QuadArchetypeId)}
                  className="grid grid-cols-1 gap-2 sm:grid-cols-2"
                >
                  {QUAD_DRONE_ARCHETYPES.map((item) => (
                    <ChoiceButton
                      key={item.id}
                      value={item.id}
                      disabled={readOnly}
                      size="sm"
                      selectedVariant="subtle"
                      showCheckmark={false}
                      className="h-auto min-h-16 w-full items-start justify-start whitespace-normal py-2 text-start"
                    >
                      {item.name}
                    </ChoiceButton>
                  ))}
                </ChoiceGroup>
              </TabsPanel>
            </Tabs>
          </FieldRoot>
        ) : null}
        {readOnly ? (
          <DroneDataGrid>
            <DroneDataEntry label="Display name" value={displayName} />
            <DroneDataEntry
              label="Total mass incl. payloads"
              value={displayNumber(droneGeometryMass(geometry), "kg")}
              numeric
            />
          </DroneDataGrid>
        ) : (
          <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
            <TextField
              id="ms-drone-name"
              label="Display name"
              value={displayName}
              onChange={(name) => onPatchProfile({ name })}
              placeholder="e.g. My quad-X"
            />
            <GeometryField
              id="geometry-base-mass"
              label="Total mass incl. payloads"
              value={droneGeometryMass(geometry)}
              unit="kg"
              step={0.1}
              error={errors.baseMassKg}
              onChange={(value) =>
                onPatch({
                  baseMassKg: value - getDronePayloads(geometry).reduce((sum, payload) => sum + payload.massKg, 0),
                })
              }
            />
          </div>
        )}
        {profileSource === "custom" && onImportProfile && !readOnly ? (
          <div className="flex flex-col items-start gap-1">
            <input
              ref={importInputRef}
              type="file"
              accept=".json,application/json"
              tabIndex={-1}
              aria-hidden="true"
              className="hidden"
              onChange={async (event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (!file) return;
                setImportError("");
                setImportStatus("");
                try {
                  await onImportProfile(file);
                  setImportStatus(`Imported ${file.name}.`);
                } catch (cause) {
                  setImportError(cause instanceof Error ? cause.message : "Profile could not be imported.");
                }
              }}
            />
            <Button type="button" variant="outline" disabled={readOnly} onClick={() => importInputRef.current?.click()}>
              <PlusIcon aria-hidden="true" /> Import profile
            </Button>
            {importError ? (
              <p role="alert" className="m-0 text-sm text-destructive">
                {importError}
              </p>
            ) : null}
            {importStatus ? (
              <p role="status" className="m-0 text-sm text-muted-foreground">
                {importStatus}
              </p>
            ) : null}
          </div>
        ) : null}
      </DroneInspectorSection>
      {groups.map((group) => (
        <DroneInspectorSection key={group.title} title={group.title}>
          {readOnly ? (
            <DroneDataGrid>
              {group.fields.map((key) => {
                const meta = DRONE_GEOMETRY_FIELDS[key];
                return (
                  <DroneDataEntry
                    key={key}
                    label={meta.label}
                    value={displayNumber(geometry[key], key === "maxRpm" ? "RPM" : meta.unit)}
                    numeric
                  />
                );
              })}
            </DroneDataGrid>
          ) : (
            <div className="grid min-w-0 grid-cols-2 gap-4">
              {group.fields.map((key) => {
                const meta = DRONE_GEOMETRY_FIELDS[key];
                return (
                  <GeometryField
                    key={key}
                    id={`geometry-${key}`}
                    label={meta.label}
                    value={geometry[key]}
                    unit={meta.unit}
                    step={meta.step}
                    error={errors[key] ?? (key === "rotorZ" ? errors.rotorClearance : undefined)}
                    onChange={(value) => onPatch({ [key]: value })}
                  />
                );
              })}
            </div>
          )}
          {group.title === "Rotor hubs and motor" ? (
            <section
              aria-labelledby="geometry-advanced-motor-title"
              className="grid gap-4 rounded-(--radius) bg-card-nested p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div id="geometry-advanced-motor-title" className="text-base font-medium text-foreground">
                  Advanced motor / propeller
                </div>
                <Switch
                  checked={advancedVisible}
                  disabled={readOnly}
                  onCheckedChange={(checked) => {
                    setAdvancedOpen(checked);
                    if (checked && geometry.advancedMotor == null)
                      onPatch({ advancedMotor: { ...DEFAULT_ADVANCED_MOTOR } });
                  }}
                  aria-label="Show advanced motor and propeller settings"
                >
                  <SwitchThumb />
                </Switch>
              </div>
              {advancedVisible ? (
                <div className="grid gap-4">
                  <FieldRoot className="flex flex-row items-center gap-2">
                    <FieldLabel className="flex items-center gap-2 font-normal">
                      <CheckboxRoot
                        checked={Boolean(geometry.advancedMotor?.enabled)}
                        disabled={readOnly}
                        onCheckedChange={(checked) =>
                          onPatch({
                            advancedMotor: {
                              ...(geometry.advancedMotor ?? DEFAULT_ADVANCED_MOTOR),
                              enabled: checked === true,
                            },
                          })
                        }
                      />
                      Use component masses and rotor inertia
                    </FieldLabel>
                  </FieldRoot>
                  {geometry.advancedMotor?.enabled ? (
                    readOnly ? (
                      <DroneDataGrid>
                        {ADVANCED_FIELDS.map(([key, label, unit]) => (
                          <DroneDataEntry
                            key={key}
                            label={label}
                            value={displayNumber(geometry.advancedMotor?.[key] ?? 0, unit)}
                            numeric
                          />
                        ))}
                      </DroneDataGrid>
                    ) : (
                      <div className="grid grid-cols-2 gap-4">
                        {ADVANCED_FIELDS.map(([key, label, unit, step]) => (
                          <GeometryField
                            key={key}
                            id={`geometry-advanced-${key}`}
                            label={label}
                            value={geometry.advancedMotor?.[key] ?? 0}
                            unit={unit}
                            step={step}
                            error={errors.advancedMotor}
                            onChange={(value) =>
                              onPatch({
                                advancedMotor: { ...(geometry.advancedMotor ?? DEFAULT_ADVANCED_MOTOR), [key]: value },
                              })
                            }
                          />
                        ))}
                      </div>
                    )
                  ) : null}
                </div>
              ) : null}
            </section>
          ) : null}
        </DroneInspectorSection>
      ))}
    </div>
  );
}
