import { PlusIcon, TrashIcon } from "@phosphor-icons/react";
import { Button } from "skytrack-ui/button";
import { LabeledNumberField } from "@/ui/components/labeled-field";
import {
  getDronePayloads,
  validateDroneGeometry,
  type DroneGeometry,
  type DronePayloadGeometryKey,
} from "@/domain/drone-geometry";
import { DroneDataEntry, DroneDataGrid, DroneInspectorSection } from "./drone-inspector-section";
import { TextField } from "./drone-profile-fields";

function formatNumber(value: number, unit: string) {
  return `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 4 }).format(value)} ${unit}`;
}

export function DronePayloadFields({
  geometry,
  errors,
  onAddPayload,
  onRemovePayload,
  onPatchPayload,
  readOnly = false,
}: {
  geometry: DroneGeometry;
  errors: ReturnType<typeof validateDroneGeometry>;
  onAddPayload: () => void;
  onRemovePayload: (index: number) => void;
  onPatchPayload: (index: number, patch: Partial<NonNullable<DroneGeometry["payload"]>>) => void;
  readOnly?: boolean;
}) {
  const payloads = getDronePayloads(geometry);
  const addButton = (
    <Button type="button" variant="outline" disabled={readOnly} onClick={onAddPayload}>
      <PlusIcon aria-hidden="true" /> Add fixed payload (+0.2 kg total)
    </Button>
  );

  return (
    <div className="flex flex-col gap-0">
      <DroneInspectorSection title="Payloads">
        {payloads.length === 0 ? (
          <>
            {readOnly ? <p className="m-0 text-sm text-muted-foreground">No payloads configured.</p> : null}
            {addButton}
          </>
        ) : (
          <div className="grid gap-5">
            {!readOnly ? (
              <p className="m-0 text-sm text-muted-foreground">
                Payload mass is included in total mass. Positions are measured from the unloaded body centre.
              </p>
            ) : null}
            {payloads.map((payload, index) => (
              <section
                key={payload.id ?? `payload-${index}`}
                className="grid gap-4 rounded-(--radius) bg-card-nested p-4"
              >
                <div className="flex items-center justify-between gap-4">
                  <div className="text-base font-medium text-foreground">
                    {payload.name?.trim() || `Payload ${index + 1}`}
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    disabled={readOnly}
                    aria-label={`Remove payload ${index + 1}`}
                    onClick={() => onRemovePayload(index)}
                  >
                    <TrashIcon />
                  </Button>
                </div>
                {readOnly ? (
                  <DroneDataGrid>
                    <DroneDataEntry label="Name" value={payload.name ?? `Payload ${index + 1}`} />
                    <DroneDataEntry label="Description" value={payload.description || "—"} />
                    <DroneDataEntry label="Payload mass" value={formatNumber(payload.massKg, "kg")} numeric />
                    {(["boxX", "boxY", "boxZ", "positionX", "positionY", "positionZ"] as const).map((key) => (
                      <DroneDataEntry
                        key={key}
                        label={key.replace(/([A-Z])/g, " $1").replace(/^./, (char) => char.toUpperCase())}
                        value={formatNumber(payload[key], "m")}
                        numeric
                      />
                    ))}
                  </DroneDataGrid>
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-4">
                      <TextField
                        label="Name"
                        value={payload.name ?? `Payload ${index + 1}`}
                        onChange={(name) => onPatchPayload(index, { name })}
                        placeholder={`Payload ${index + 1}`}
                      />
                      <TextField
                        label="Description"
                        value={payload.description ?? ""}
                        onChange={(description) => onPatchPayload(index, { description })}
                        placeholder="e.g. Downward camera, spray tank"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      {(
                        ["massKg", "boxX", "boxY", "boxZ", "positionX", "positionY", "positionZ"] as Exclude<
                          DronePayloadGeometryKey,
                          "id" | "name" | "description"
                        >[]
                      ).map((key) => {
                        const meta =
                          key === "massKg"
                            ? { label: "Payload mass", unit: "kg", step: 0.1 }
                            : {
                                label: key.replace(/([A-Z])/g, " $1").replace(/^./, (char) => char.toUpperCase()),
                                unit: "m",
                                step: 0.01,
                              };
                        return (
                          <LabeledNumberField
                            key={key}
                            id={`geometry-payload-${index}-${key}`}
                            label={meta.label}
                            value={payload[key]}
                            unit={meta.unit}
                            step={meta.step}
                            error={errors[`payload.${index}.${key}`]}
                            onValueChange={(value) => value !== null && onPatchPayload(index, { [key]: value })}
                          />
                        );
                      })}
                    </div>
                  </>
                )}
              </section>
            ))}
            {addButton}
          </div>
        )}
      </DroneInspectorSection>
    </div>
  );
}
