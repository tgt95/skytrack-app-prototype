import { useId } from "react";
import { Button } from "skytrack-ui/button";
import { FieldLabel, FieldRoot } from "skytrack-ui/field";
import { NumberField, NumberFieldGroup, NumberFieldInput } from "skytrack-ui/number-field";
import { Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack } from "skytrack-ui/slider";
import { AreaIcon } from "@/ui/components/icons";
import { getAreaScanSpacingM, type MissionArea, type ReconCameraProfile } from "@/domain/mission-model";
import { distanceFromDisplay, distanceToDisplay, distanceUnit, useMeasurementSystem } from "@/shared/measurement-units";
import { InspectorSubpageFooter, InspectorSubpageLayout } from "@/ui/layout/inspector-subpage-layout";

interface AreaEditPanelProps {
  draft: MissionArea;
  cameraProfile?: ReconCameraProfile;
  onDraftChange: (draft: MissionArea) => void;
  onCancel: () => void;
  onCommit: () => void;
}

export function AreaEditPanel({ draft, cameraProfile, onDraftChange, onCancel, onCommit }: AreaEditPanelProps) {
  const unitSystem = useMeasurementSystem();
  const fieldId = useId();
  const lineSpacingLabelId = `${fieldId}-line-spacing`;
  const orientationLabelId = `${fieldId}-orientation`;
  const scanPaddingLabelId = `${fieldId}-scan-padding`;
  const updateDistance = (key: "lineSpacingM" | "paddingM", value: number, min: number, max: number) => {
    onDraftChange({
      ...draft,
      [key]: distanceFromDisplay(
        Math.min(distanceToDisplay(max, unitSystem), Math.max(distanceToDisplay(min, unitSystem), value)),
        unitSystem,
      ),
    });
  };

  return (
    <InspectorSubpageLayout
      as="form"
      aria-label={`Edit ${draft.label} area settings`}
      onCancel={onCancel}
      title={
        <h2 className="m-0 flex items-center gap-2 text-lg font-semibold">
          <AreaIcon aria-hidden="true" className="ms-route-icon w-4 h-4 text-foreground shrink-0" />
          Edit area
        </h2>
      }
      headerExtra={<p className="m-0 mt-1 text-sm text-muted-foreground">{draft.label}</p>}
      footer={
        <InspectorSubpageFooter>
          <Button type="button" size="default" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" size="default" variant="default">
            Save changes
          </Button>
        </InspectorSubpageFooter>
      }
      onSubmit={(event) => {
        event.preventDefault();
        onCommit();
      }}
    >
      {draft.reconnaissance?.enabled ? (
        <p className="m-0 text-sm text-muted-foreground leading-[1.5]">
          Lane spacing follows Side overlap (
          {distanceToDisplay(getAreaScanSpacingM(draft, cameraProfile), unitSystem).toFixed(1)}{" "}
          {distanceUnit(unitSystem)}) while Recon is on. Turn Recon off to edit manual line spacing.
        </p>
      ) : (
        <FieldRoot data-testid="ms-slider-field">
          <FieldLabel id={lineSpacingLabelId} data-testid="ms-slider-label">
            Line spacing <span className="sr-only">({distanceUnit(unitSystem)})</span>
          </FieldLabel>
          <div className="flex w-full items-center gap-2">
            <div className="flex-[1_1_auto] flex items-center min-w-0">
              <Slider
                value={distanceToDisplay(draft.lineSpacingM ?? 6, unitSystem)}
                min={distanceToDisplay(0.25, unitSystem)}
                max={distanceToDisplay(20, unitSystem)}
                step={unitSystem === "imperial" ? 0.5 : 0.25}
                onValueChange={(next) => {
                  const value = typeof next === "number" ? next : next[0];
                  if (typeof value === "number") updateDistance("lineSpacingM", value, 0.25, 20);
                }}
              >
                <SliderControl>
                  <SliderTrack>
                    <SliderIndicator />
                    <SliderThumb aria-labelledby={lineSpacingLabelId} />
                  </SliderTrack>
                </SliderControl>
              </Slider>
            </div>
            <div className="grow-0 shrink-0 basis-22">
              <NumberField
                size="sm"
                value={distanceToDisplay(draft.lineSpacingM ?? 6, unitSystem)}
                min={distanceToDisplay(0.25, unitSystem)}
                max={distanceToDisplay(20, unitSystem)}
                step={unitSystem === "imperial" ? 0.5 : 0.25}
                className="w-full"
                onValueChange={(value) => {
                  if (typeof value === "number" && Number.isFinite(value))
                    updateDistance("lineSpacingM", value, 0.25, 20);
                }}
              >
                <NumberFieldGroup
                  showSteppers={false}
                  className="items-center gap-1 pr-2.5 focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50"
                >
                  <NumberFieldInput
                    aria-labelledby={lineSpacingLabelId}
                    className="w-full border-0 shadow-none pr-0 text-right focus-visible:!ring-0 focus-visible:border-transparent"
                  />
                  <span aria-hidden="true" className="shrink-0 select-none text-xs text-muted-foreground">
                    {distanceUnit(unitSystem)}
                  </span>
                </NumberFieldGroup>
              </NumberField>
            </div>
          </div>
        </FieldRoot>
      )}
      <FieldRoot data-testid="ms-slider-field">
        <FieldLabel id={orientationLabelId} data-testid="ms-slider-label">
          Orientation <span className="sr-only">(degrees)</span>
        </FieldLabel>
        <div className="flex w-full items-center gap-2">
          <div className="flex-[1_1_auto] flex items-center min-w-0">
            <Slider
              value={draft.orientationDeg ?? 0}
              min={-180}
              max={180}
              step={1}
              onValueChange={(next) => {
                const value = typeof next === "number" ? next : next[0];
                if (typeof value === "number") onDraftChange({ ...draft, orientationDeg: value });
              }}
            >
              <SliderControl>
                <SliderTrack>
                  <SliderIndicator />
                  <SliderThumb aria-labelledby={orientationLabelId} />
                </SliderTrack>
              </SliderControl>
            </Slider>
          </div>
          <div className="grow-0 shrink-0 basis-22">
            <NumberField
              size="sm"
              value={draft.orientationDeg ?? 0}
              min={-180}
              max={180}
              step={1}
              className="w-full"
              onValueChange={(value) => {
                if (typeof value === "number" && Number.isFinite(value))
                  onDraftChange({
                    ...draft,
                    orientationDeg: Math.min(180, Math.max(-180, value)),
                  });
              }}
            >
              <NumberFieldGroup
                showSteppers={false}
                className="items-center gap-1 pr-2.5 focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50"
              >
                <NumberFieldInput
                  aria-labelledby={orientationLabelId}
                  className="w-full border-0 shadow-none pr-0 text-right focus-visible:!ring-0 focus-visible:border-transparent"
                />
                <span aria-hidden="true" className="shrink-0 select-none text-xs text-muted-foreground">
                  °
                </span>
              </NumberFieldGroup>
            </NumberField>
          </div>
        </div>
      </FieldRoot>
      <FieldRoot data-testid="ms-slider-field">
        <FieldLabel id={scanPaddingLabelId} data-testid="ms-slider-label">
          Scan padding <span className="sr-only">({distanceUnit(unitSystem)})</span>
        </FieldLabel>
        <div className="flex w-full items-center gap-2">
          <div className="flex-[1_1_auto] flex items-center min-w-0">
            <Slider
              value={distanceToDisplay(draft.paddingM ?? 0, unitSystem)}
              min={distanceToDisplay(0, unitSystem)}
              max={distanceToDisplay(20, unitSystem)}
              step={unitSystem === "imperial" ? 1 : 0.5}
              onValueChange={(next) => {
                const value = typeof next === "number" ? next : next[0];
                if (typeof value === "number") updateDistance("paddingM", value, 0, 20);
              }}
            >
              <SliderControl>
                <SliderTrack>
                  <SliderIndicator />
                  <SliderThumb aria-labelledby={scanPaddingLabelId} />
                </SliderTrack>
              </SliderControl>
            </Slider>
          </div>
          <div className="grow-0 shrink-0 basis-22">
            <NumberField
              size="sm"
              value={distanceToDisplay(draft.paddingM ?? 0, unitSystem)}
              min={distanceToDisplay(0, unitSystem)}
              max={distanceToDisplay(20, unitSystem)}
              step={unitSystem === "imperial" ? 1 : 0.5}
              className="w-full"
              onValueChange={(value) => {
                if (typeof value === "number" && Number.isFinite(value)) updateDistance("paddingM", value, 0, 20);
              }}
            >
              <NumberFieldGroup
                showSteppers={false}
                className="items-center gap-1 pr-2.5 focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50"
              >
                <NumberFieldInput
                  aria-labelledby={scanPaddingLabelId}
                  className="w-full border-0 shadow-none pr-0 text-right focus-visible:!ring-0 focus-visible:border-transparent"
                />
                <span aria-hidden="true" className="shrink-0 select-none text-xs text-muted-foreground">
                  {distanceUnit(unitSystem)}
                </span>
              </NumberFieldGroup>
            </NumberField>
          </div>
        </div>
      </FieldRoot>
    </InspectorSubpageLayout>
  );
}
