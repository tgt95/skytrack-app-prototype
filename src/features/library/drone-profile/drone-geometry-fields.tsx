import { PlusIcon, TrashIcon, UploadSimpleIcon } from "@phosphor-icons/react";
import { useRef, useState } from "react";
import { Button } from "skytrack-ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "skytrack-ui/card";
import { FieldError, FieldLabel, FieldRoot } from "skytrack-ui/field";
import { CheckboxRoot } from "skytrack-ui/checkbox";
import { InputAdornment } from "skytrack-ui/input";
import { Switch, SwitchThumb } from "skytrack-ui/switch";
import { ChoiceButton, ChoiceGroup } from "skytrack-ui/choice-button";
import {
  NumberField,
  NumberFieldGroup,
  NumberFieldInput,
} from "skytrack-ui/number-field";
import {
  DRONE_GEOMETRY_FIELDS,
  validateDroneGeometry,
  droneGeometryMass,
  type DroneGeometry,
  type DroneGeometryKey,
  type DronePayloadGeometryKey,
  getDronePayloads,
} from "@/domain/drone-geometry";
import type { DroneSensorProfile } from "@/domain/drone-onboarding";
import { TextField } from "./drone-profile-fields";
import {
  QUAD_DRONE_ARCHETYPES,
  type QuadArchetypeId,
} from "./quad-drone-archetypes";
import { Tabs, TabsList, TabsPanel, TabsTab } from "skytrack-ui/tabs";
import { DroneArchetypeContext, DronePreview } from "./preview/drone-preview";

export type DroneProfileSource = "custom" | "class" | "catalog";
export type DroneSizeClass = "small" | "medium" | "large";

const CATALOG_ARCHETYPES = QUAD_DRONE_ARCHETYPES;

const SIZE_CLASS_OPTIONS: readonly DroneSizeClass[] = [
  "small",
  "medium",
  "large",
];

const SIZE_CLASS_LABELS: Record<DroneSizeClass, string> = {
  small: "Small",
  medium: "Medium",
  large: "Large",
};

const DEFAULT_ADVANCED_MOTOR = {
  enabled: true,
  fixedMotorMassKg: 0.03,
  rotatingMassKg: 0.02,
  rotorInertiaKgM2: 1.44e-4,
  motorSpinUpS: 0.0125,
  motorSpinDownS: 0.025,
  reactionTorquePerThrust: 0.05,
};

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
    <FieldRoot orientation="vertical" invalid={Boolean(error)}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <NumberField
        className="w-full"
        value={Number.isFinite(value) ? value : null}
        onValueChange={(next) => onChange(next ?? Number.NaN)}
        step={step}
      >
        <NumberFieldGroup className="w-full">
          <NumberFieldInput
            id={id}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? `${id}-error` : undefined}
            className="w-full min-w-0 flex-1"
          />
          <InputAdornment
            position="end"
            className="border-s border-input px-2 text-xs"
          >
            {unit}
          </InputAdornment>
        </NumberFieldGroup>
      </NumberField>
      {error && (
        <FieldError id={`${id}-error`} match={Boolean(error)}>
          {error}
        </FieldError>
      )}
    </FieldRoot>
  );
}

function GeometryCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Card as="section">
      <CardHeader>
        <CardTitle as="h2">{title}</CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

export function DroneGeometryFields({
  geometry,
  sensors,
  previewArchetype,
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
}: {
  geometry: DroneGeometry;
  sensors: readonly DroneSensorProfile[];
  previewArchetype: Exclude<QuadArchetypeId, "custom"> | null;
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
}) {
  const [advancedSettingsOpen, setAdvancedSettingsOpen] = useState(false);
  const [importError, setImportError] = useState("");
  const [importStatus, setImportStatus] = useState("");
  const importInputRef = useRef<HTMLInputElement>(null);
  const groups: { title: string; fields: DroneGeometryKey[] }[] = [
    { title: "Body box", fields: ["bodyX", "bodyY", "bodyZ"] },
    {
      title: "Rotor hubs and motor",
      fields: [
        "hubX",
        "hubY",
        "rotorZ",
        "propellerDiameter",
        "maxRpm",
        "thrustPerRotorN",
      ],
    },
    {
      title: "Landing gear · two box skids",
      fields: ["gearX", "gearY", "gearZ", "skidSpacing"],
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <GeometryCard title="Profile">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {archetypeId !== undefined &&
          profileSource !== undefined &&
          onProfileSourceChange &&
          onArchetypeChange ? (
            <div className="flex min-w-0 flex-col gap-2 md:col-span-2">
              <FieldRoot className="flex min-w-0 flex-col gap-2">
                <FieldLabel id="drone-profile-source-label">Source</FieldLabel>
                <Tabs
                  value={profileSource}
                  onValueChange={(next) =>
                    onProfileSourceChange(String(next) as DroneProfileSource)
                  }
                  className="min-w-0 gap-2"
                >
                  <TabsList
                    aria-labelledby="drone-profile-source-label"
                    variant="filled"
                    size="default"
                    width="full"
                  >
                    <TabsTab value="custom">Custom</TabsTab>
                    <TabsTab value="class">Class</TabsTab>
                    <TabsTab value="catalog">SkyTrack Catalog</TabsTab>
                  </TabsList>
                  <TabsPanel value="custom" />
                  <TabsPanel value="class">
                    <FieldRoot className="flex min-w-0 flex-col gap-1">
                      {/* <FieldLabel id='drone-class-size-label'>
                        Class size
                      </FieldLabel> */}
                      <ChoiceGroup
                        aria-labelledby="drone-class-size-label"
                        value={classSize ?? "large"}
                        onValueChange={(next: unknown) => {
                          const nextClass = String(next) as DroneSizeClass;
                          onClassSizeChange?.(nextClass);
                        }}
                        className="flex flex-wrap gap-2"
                      >
                        {SIZE_CLASS_OPTIONS.map((sizeClass) => (
                          <ChoiceButton
                            key={sizeClass}
                            value={sizeClass}
                            aria-label={SIZE_CLASS_LABELS[sizeClass]}
                            size="sm"
                            selectedVariant="subtle"
                            showCheckmark={false}
                          >
                            {SIZE_CLASS_LABELS[sizeClass]}
                          </ChoiceButton>
                        ))}
                      </ChoiceGroup>
                    </FieldRoot>
                  </TabsPanel>
                  <TabsPanel value="catalog">
                    <FieldRoot className="flex min-w-0 flex-col gap-1">
                      {/* <FieldLabel id='drone-catalog-profile-label'>
                        Catalog profile
                      </FieldLabel> */}
                      <ChoiceGroup
                        aria-labelledby="drone-catalog-profile-label"
                        value={
                          CATALOG_ARCHETYPES.some(
                            (item) => item.id === archetypeId,
                          )
                            ? archetypeId
                            : ""
                        }
                        onValueChange={(next: unknown) =>
                          onArchetypeChange(String(next) as QuadArchetypeId)
                        }
                        className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3"
                      >
                        {CATALOG_ARCHETYPES.map((archetype) => (
                          <ChoiceButton
                            key={archetype.id}
                            value={archetype.id}
                            aria-label={`${archetype.name}, ${
                              archetype.frameSizeMm
                            } mm frame, ${archetype.propDiameterIn.toFixed(
                              1,
                            )} inch props`}
                            size="sm"
                            selectedVariant="subtle"
                            showCheckmark={false}
                            className="h-auto min-h-16 w-full items-start justify-start whitespace-normal py-2 text-start"
                          >
                            <span className="flex min-w-0 flex-col items-start gap-1">
                              <span>{archetype.name}</span>
                              <span className="text-xs text-muted-foreground">
                                {archetype.frameSizeMm} mm frame ·{" "}
                                {archetype.propDiameterIn.toFixed(1)} in props
                              </span>
                            </span>
                          </ChoiceButton>
                        ))}
                      </ChoiceGroup>
                    </FieldRoot>
                  </TabsPanel>
                </Tabs>
              </FieldRoot>
              {profileSource === "custom" && onImportProfile && (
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
                        setImportError(
                          cause instanceof Error
                            ? cause.message
                            : "Profile could not be imported.",
                        );
                      }
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => importInputRef.current?.click()}
                  >
                    <PlusIcon aria-hidden="true" />
                    Import profile
                  </Button>
                  {importError && (
                    <p className="m-0 text-sm text-destructive" role="alert">
                      {importError}
                    </p>
                  )}
                  {importStatus && (
                    <p
                      className="m-0 text-sm text-muted-foreground"
                      role="status"
                    >
                      {importStatus}
                    </p>
                  )}
                </div>
              )}
              <p className="m-0 text-sm text-muted-foreground">
                {profileSource === "custom"
                  ? "Blank quadcopter loaded. Adjust its geometry below."
                  : profileSource === "class"
                    ? "Class size changes the specifications while keeping the Blank quadcopter preview."
                    : "Choose a starting profile, then adjust its geometry below."}
              </p>
            </div>
          ) : null}
          <TextField
            id="ms-drone-name"
            label="Display name"
            value={displayName}
            onChange={(name) => onPatchProfile({ name })}
            placeholder="e.g. My quad-X"
          />
          <div className="grid gap-4 md:col-span-1">
            {/* <p className='m-0 text-muted-foreground'>
              Geometry uses metres; mass uses kilograms; motor speed uses RPM.
            </p> */}
            <GeometryField
              id="geometry-base-mass"
              label="Total mass incl. payloads"
              value={droneGeometryMass(geometry)}
              unit="kg"
              step={0.1}
              error={errors.baseMassKg}
              onChange={(value) =>
                onPatch({
                  baseMassKg:
                    value -
                    getDronePayloads(geometry).reduce(
                      (sum, payload) => sum + payload.massKg,
                      0,
                    ),
                })
              }
            />
          </div>
        </div>
      </GeometryCard>
      {groups.map((group) => (
        <GeometryCard key={group.title} title={group.title}>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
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
                  error={
                    errors[key] ??
                    (key === "rotorZ" ? errors.rotorClearance : undefined)
                  }
                  onChange={(value) => onPatch({ [key]: value })}
                />
              );
            })}
          </div>
          {group.title === "Rotor hubs and motor" && (
            <section
              aria-labelledby="geometry-advanced-motor-title"
              className="mt-4 grid gap-4 rounded-(--radius) bg-muted p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="text-base font-medium text-foreground">
                  Advanced motor / propeller
                </div>
                <Switch
                  checked={advancedSettingsOpen}
                  onCheckedChange={(checked) => {
                    setAdvancedSettingsOpen(checked);
                    if (checked && geometry.advancedMotor == null) {
                      onPatch({ advancedMotor: { ...DEFAULT_ADVANCED_MOTOR } });
                    }
                  }}
                  aria-label="Show advanced motor and propeller settings"
                >
                  <SwitchThumb />
                </Switch>
              </div>
              {advancedSettingsOpen && (
                <div className="grid gap-4">
                  <FieldRoot className="flex flex-row items-center gap-2">
                    <FieldLabel className="flex items-center gap-2 font-normal">
                      <CheckboxRoot
                        checked={Boolean(geometry.advancedMotor?.enabled)}
                        onCheckedChange={(checked) =>
                          onPatch({
                            advancedMotor: {
                              ...(geometry.advancedMotor ??
                                DEFAULT_ADVANCED_MOTOR),
                              enabled: checked === true,
                            },
                          })
                        }
                      />
                      Use component masses and rotor inertia
                    </FieldLabel>
                  </FieldRoot>
                  {geometry.advancedMotor?.enabled && (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                      {(
                        [
                          [
                            "fixedMotorMassKg",
                            "Fixed motor mass / rotor",
                            "kg",
                            0.001,
                          ],
                          [
                            "rotatingMassKg",
                            "Rotating mass / rotor",
                            "kg",
                            0.001,
                          ],
                          [
                            "rotorInertiaKgM2",
                            "Rotor inertia Jr",
                            "kg·m²",
                            0.000001,
                          ],
                          [
                            "motorSpinUpS",
                            "Motor spin-up time constant",
                            "s",
                            0.001,
                          ],
                          [
                            "motorSpinDownS",
                            "Motor spin-down time constant",
                            "s",
                            0.001,
                          ],
                          [
                            "reactionTorquePerThrust",
                            "Reaction torque / thrust",
                            "m",
                            0.01,
                          ],
                        ] as const
                      ).map(([key, label, unit, step]) => {
                        const value = geometry.advancedMotor?.[key] ?? 0;
                        return (
                          <GeometryField
                            key={key}
                            id={`geometry-advanced-${key}`}
                            label={label}
                            value={value}
                            unit={unit}
                            step={step}
                            error={
                              !Number.isFinite(value) || value < 0
                                ? errors.advancedMotor
                                : undefined
                            }
                            onChange={(nextValue) =>
                              onPatch({
                                advancedMotor: {
                                  ...(geometry.advancedMotor ??
                                    DEFAULT_ADVANCED_MOTOR),
                                  [key]: nextValue,
                                },
                              })
                            }
                          />
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </section>
          )}
        </GeometryCard>
      ))}
    </div>
  );
}

export function DronePayloadFields({
  geometry,
  errors,
  onAddPayload,
  onRemovePayload,
  onPatchPayload,
}: {
  geometry: DroneGeometry;
  errors: ReturnType<typeof validateDroneGeometry>;
  onAddPayload: () => void;
  onRemovePayload: (index: number) => void;
  onPatchPayload: (
    index: number,
    patch: Partial<NonNullable<DroneGeometry["payload"]>>,
  ) => void;
}) {
  const payloads = getDronePayloads(geometry);
  return (
    <div className="flex flex-col gap-4">
      <GeometryCard title="Payloads">
        {payloads.length > 0 ? (
          <div className="grid gap-6">
            <p className="m-0 text-muted-foreground text-sm">
              Payload mass is included in total mass. Positions are measured
              from the unloaded body centre.
            </p>
            {payloads.map((payload, index) => (
              <section
                key={payload.id ?? `payload-${index}`}
                className="grid gap-4 p-4 bg-muted rounded-(--radius)"
              >
                <div className="flex items-center justify-between gap-4">
                  <div className="text-base font-medium text-foreground">
                    {payload.name?.trim() || `Payload ${index + 1}`}
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    onClick={() => onRemovePayload(index)}
                  >
                    <TrashIcon />
                  </Button>
                </div>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <TextField
                    label="Name"
                    value={payload.name ?? `Payload ${index + 1}`}
                    onChange={(name) => onPatchPayload(index, { name })}
                    placeholder={`Payload ${index + 1}`}
                  />
                  <TextField
                    label="Description"
                    value={payload.description ?? ""}
                    onChange={(description) =>
                      onPatchPayload(index, { description })
                    }
                    placeholder="e.g. Downward camera, spray tank"
                  />
                </div>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {(
                    [
                      "massKg",
                      "boxX",
                      "boxY",
                      "boxZ",
                      "positionX",
                      "positionY",
                      "positionZ",
                    ] as Exclude<
                      DronePayloadGeometryKey,
                      "id" | "name" | "description"
                    >[]
                  ).map((key) => {
                    const meta =
                      key === "massKg"
                        ? { label: "Payload mass", unit: "kg", step: 0.1 }
                        : {
                            label: key
                              .replace(/([A-Z])/g, " $1")
                              .replace(/^./, (char) => char.toUpperCase()),
                            unit: "m",
                            step: 0.01,
                          };
                    return (
                      <GeometryField
                        key={key}
                        id={`geometry-payload-${index}-${key}`}
                        label={meta.label}
                        value={payload[key]}
                        unit={meta.unit}
                        step={meta.step}
                        error={errors[`payload.${index}.${key}`]}
                        onChange={(value) =>
                          onPatchPayload(index, { [key]: value })
                        }
                      />
                    );
                  })}
                </div>
              </section>
            ))}
            <Button type="button" variant="outline" onClick={onAddPayload}>
              <PlusIcon aria-hidden="true" /> Add fixed payload (+0.2 kg total)
            </Button>
          </div>
        ) : (
          <Button type="button" variant="outline" onClick={onAddPayload}>
            <PlusIcon aria-hidden="true" /> Add fixed payload (+0.2 kg total)
          </Button>
        )}
      </GeometryCard>
    </div>
  );
}
