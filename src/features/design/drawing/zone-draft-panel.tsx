import { useId } from "react";
import { Button } from "skytrack-ui/button";
import { FieldLabel, FieldRoot } from "skytrack-ui/field";
import { NumberField, NumberFieldGroup, NumberFieldInput } from "skytrack-ui/number-field";
import { Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack } from "skytrack-ui/slider";
import { Tabs, TabsList, TabsTab } from "skytrack-ui/tabs";
import { AreaIcon, AvoidZoneIcon } from "@/ui/components/icons";
import { distanceFromDisplay, distanceToDisplay, distanceUnit, useMeasurementSystem } from "@/shared/measurement-units";
import { InspectorSubpageFooter, InspectorSubpageLayout } from "@/ui/layout/inspector-subpage-layout";
const ZONE_LABELS = {
  area: ["Area", "New area", "area"],
  avoid: ["Exclusion zone", "New exclusion zone", "exclusion zone"],
  inclusion: ["Inclusion zone", "New inclusion zone", "inclusion zone"],
  noLanding: ["No landing zone", "New no landing zone", "no landing zone"],
} as const;

export interface ZoneDraftPanelProps {
  className?: string;
  kind: "area" | "avoid" | "inclusion" | "noLanding";
  shape: "polygon" | "cylinder";
  pointCount: number;
  canCommit: boolean;
  area: { lineSpacingM: number; orientationDeg: number; paddingM: number };
  avoid: { type: "obstacle" | "privacy"; heightM: number; clearanceM: number };
  onAreaChange: (next: ZoneDraftPanelProps["area"]) => void;
  onAvoidChange: (next: ZoneDraftPanelProps["avoid"]) => void;
  onShapeChange: (shape: ZoneDraftPanelProps["shape"]) => void;
  onCommit: () => void;
  onCancel: () => void;
}

export function ZoneDraftPanel({
  className,
  kind,
  shape,
  pointCount,
  canCommit,
  area,
  avoid,
  onAreaChange,
  onAvoidChange,
  onShapeChange,
  onCommit,
  onCancel,
}: ZoneDraftPanelProps) {
  const unitSystem = useMeasurementSystem(),
    fieldId = useId();
  const footprintShapeLabelId = `${fieldId}-footprint-shape`;
  const lineSpacingLabelId = `${fieldId}-line-spacing`;
  const orientationLabelId = `${fieldId}-orientation`;
  const scanPaddingLabelId = `${fieldId}-scan-padding`;
  const distanceFormat: Intl.NumberFormatOptions = { maximumFractionDigits: 2 };
  const ZoneIcon = kind === "area" ? AreaIcon : AvoidZoneIcon;
  return (
    <InspectorSubpageLayout
      className={className}
      aria-label={`${ZONE_LABELS[kind][0]} drawing settings`}
      data-testid="ms-zone-draft-panel"
      title={
        <h2 className="m-0 flex items-center gap-2 text-lg font-semibold">
          <ZoneIcon aria-hidden="true" className="ms-route-icon w-4 h-4 text-foreground shrink-0" />
          {ZONE_LABELS[kind][1]}
        </h2>
      }
      onCancel={onCancel}
      footer={
        <InspectorSubpageFooter>
          <Button size="default" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button size="default" variant="default" onClick={onCommit} disabled={!canCommit}>
            Add
          </Button>
        </InspectorSubpageFooter>
      }
    >
      {kind === "area" ? (
        <>
          <p className="ms-hint m-0 text-sm text-muted-foreground leading-[1.5]" role="status" aria-live="polite">
            {shape === "cylinder"
              ? pointCount === 0
                ? "Choose Cylinder, then click the map to place its center."
                : "Move the pointer to set the radius, then add the area."
              : pointCount === 0
                ? "Choose Polygon, then click the map to draw the area outline."
                : `${pointCount} point${pointCount === 1 ? "" : "s"} placed. Add the area when the outline is valid.`}
          </p>
          <FieldRoot className="gap-1.5">
            <FieldLabel id={footprintShapeLabelId}>Footprint shape</FieldLabel>
            <Tabs
              value={shape}
              onValueChange={(value) => {
                if (value === "polygon" || value === "cylinder") onShapeChange(value);
              }}
              className="w-full"
            >
              <TabsList variant="filled" size="sm" width="full" aria-labelledby={footprintShapeLabelId}>
                <TabsTab value="polygon" disabled={pointCount > 0}>
                  Polygon
                </TabsTab>
                <TabsTab value="cylinder" disabled={pointCount > 0}>
                  Cylinder
                </TabsTab>
              </TabsList>
            </Tabs>
          </FieldRoot>
          <FieldRoot data-testid="ms-slider-field">
            <FieldLabel id={lineSpacingLabelId} data-testid="ms-slider-label">
              Line spacing <span className="sr-only">({distanceUnit(unitSystem)})</span>
            </FieldLabel>
            <div className="flex w-full items-center gap-2" data-testid="ms-slider-row">
              <div className="flex-[1_1_auto] flex items-center min-w-0" data-testid="ms-slider-track-wrap">
                <Slider
                  value={distanceToDisplay(area.lineSpacingM, unitSystem)}
                  min={distanceToDisplay(0.25, unitSystem)}
                  max={distanceToDisplay(20, unitSystem)}
                  step={unitSystem === "imperial" ? 0.5 : 0.25}
                  onValueChange={(next) => {
                    const value = typeof next === "number" ? next : next[0];
                    if (typeof value === "number") {
                      onAreaChange({
                        ...area,
                        lineSpacingM: distanceFromDisplay(value, unitSystem),
                      });
                    }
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
              <div className="grow-0 shrink-0 basis-22" data-testid="ms-slider-val-box">
                <NumberField
                  format={distanceFormat}
                  value={distanceToDisplay(area.lineSpacingM, unitSystem)}
                  min={distanceToDisplay(0.25, unitSystem)}
                  max={distanceToDisplay(20, unitSystem)}
                  step={unitSystem === "imperial" ? 0.5 : 0.25}
                  className="w-full"
                  onValueChange={(value) => {
                    if (typeof value === "number" && Number.isFinite(value)) {
                      onAreaChange({
                        ...area,
                        lineSpacingM: distanceFromDisplay(
                          Math.min(
                            distanceToDisplay(20, unitSystem),
                            Math.max(distanceToDisplay(0.25, unitSystem), value),
                          ),
                          unitSystem,
                        ),
                      });
                    }
                  }}
                >
                  <NumberFieldGroup
                    showSteppers={false}
                    className="items-center gap-1 pr-2.5 focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50"
                  >
                    <NumberFieldInput
                      className="w-full border-0 shadow-none pr-0 focus-visible:!ring-0 focus-visible:border-transparent"
                      aria-labelledby={lineSpacingLabelId}
                    />
                    <span aria-hidden="true" className="shrink-0 select-none text-xs text-muted-foreground">
                      {distanceUnit(unitSystem)}
                    </span>
                  </NumberFieldGroup>
                </NumberField>
              </div>
            </div>
          </FieldRoot>
          <FieldRoot data-testid="ms-slider-field">
            <FieldLabel id={orientationLabelId} data-testid="ms-slider-label">
              Orientation <span className="sr-only">(degrees)</span>
            </FieldLabel>
            <div className="flex w-full items-center gap-2" data-testid="ms-slider-row">
              <div className="flex-[1_1_auto] flex items-center min-w-0" data-testid="ms-slider-track-wrap">
                <Slider
                  value={area.orientationDeg}
                  min={-180}
                  max={180}
                  step={1}
                  onValueChange={(next) => {
                    const value = typeof next === "number" ? next : next[0];
                    if (typeof value === "number") onAreaChange({ ...area, orientationDeg: value });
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
              <div className="grow-0 shrink-0 basis-22" data-testid="ms-slider-val-box">
                <NumberField
                  value={area.orientationDeg}
                  min={-180}
                  max={180}
                  step={1}
                  className="w-full"
                  onValueChange={(value) => {
                    if (typeof value === "number" && Number.isFinite(value))
                      onAreaChange({
                        ...area,
                        orientationDeg: Math.min(180, Math.max(-180, value)),
                      });
                  }}
                >
                  <NumberFieldGroup
                    showSteppers={false}
                    className="items-center gap-1 pr-2.5 focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50"
                  >
                    <NumberFieldInput
                      className="w-full border-0 shadow-none pr-0 focus-visible:!ring-0 focus-visible:border-transparent"
                      aria-labelledby={orientationLabelId}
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
            <div className="flex w-full items-center gap-2" data-testid="ms-slider-row">
              <div className="flex-[1_1_auto] flex items-center min-w-0" data-testid="ms-slider-track-wrap">
                <Slider
                  value={distanceToDisplay(area.paddingM, unitSystem)}
                  min={distanceToDisplay(0, unitSystem)}
                  max={distanceToDisplay(20, unitSystem)}
                  step={unitSystem === "imperial" ? 1 : 0.5}
                  onValueChange={(next) => {
                    const value = typeof next === "number" ? next : next[0];
                    if (typeof value === "number")
                      onAreaChange({
                        ...area,
                        paddingM: distanceFromDisplay(value, unitSystem),
                      });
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
              <div className="grow-0 shrink-0 basis-22" data-testid="ms-slider-val-box">
                <NumberField
                  format={distanceFormat}
                  value={distanceToDisplay(area.paddingM, unitSystem)}
                  min={distanceToDisplay(0, unitSystem)}
                  max={distanceToDisplay(20, unitSystem)}
                  step={unitSystem === "imperial" ? 1 : 0.5}
                  className="w-full"
                  onValueChange={(value) => {
                    if (typeof value === "number" && Number.isFinite(value))
                      onAreaChange({
                        ...area,
                        paddingM: distanceFromDisplay(
                          Math.min(distanceToDisplay(20, unitSystem), Math.max(0, value)),
                          unitSystem,
                        ),
                      });
                  }}
                >
                  <NumberFieldGroup
                    showSteppers={false}
                    className="items-center gap-1 pr-2.5 focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50"
                  >
                    <NumberFieldInput
                      className="w-full border-0 shadow-none pr-0 focus-visible:!ring-0 focus-visible:border-transparent"
                      aria-labelledby={scanPaddingLabelId}
                    />
                    <span aria-hidden="true" className="shrink-0 select-none text-xs text-muted-foreground">
                      {distanceUnit(unitSystem)}
                    </span>
                  </NumberFieldGroup>
                </NumberField>
              </div>
            </div>
          </FieldRoot>
        </>
      ) : kind === "avoid" ? (
        <>
          <Tabs
            value={avoid.type}
            onValueChange={(value) => {
              if (value === "obstacle" || value === "privacy") onAvoidChange({ ...avoid, type: value });
            }}
            className="w-full"
          >
            <TabsList variant="filled" size="sm" width="full" aria-label="Exclusion zone type">
              <TabsTab value="obstacle">Obstacle</TabsTab>
              <TabsTab value="privacy">People / Privacy</TabsTab>
            </TabsList>
          </Tabs>
          <FieldRoot data-testid="ms-slider-field">
            <FieldLabel id={`${fieldId}-zone-height`} data-testid="ms-slider-label">
              Zone height <span className="sr-only">({distanceUnit(unitSystem)})</span>
            </FieldLabel>
            <div className="flex w-full items-center gap-2" data-testid="ms-slider-row">
              <div className="flex-[1_1_auto] flex items-center min-w-0" data-testid="ms-slider-track-wrap">
                <Slider
                  value={distanceToDisplay(avoid.heightM, unitSystem)}
                  min={distanceToDisplay(1, unitSystem)}
                  max={distanceToDisplay(150, unitSystem)}
                  step={unitSystem === "imperial" ? 1 : 0.5}
                  onValueChange={(next) => {
                    const value = typeof next === "number" ? next : next[0];
                    if (typeof value === "number")
                      onAvoidChange({
                        ...avoid,
                        heightM: Math.max(1, distanceFromDisplay(value, unitSystem)),
                      });
                  }}
                >
                  <SliderControl>
                    <SliderTrack>
                      <SliderIndicator />
                      <SliderThumb aria-labelledby={`${fieldId}-zone-height`} />
                    </SliderTrack>
                  </SliderControl>
                </Slider>
              </div>
              <div className="grow-0 shrink-0 basis-22" data-testid="ms-slider-val-box">
                <NumberField
                  format={distanceFormat}
                  value={distanceToDisplay(avoid.heightM, unitSystem)}
                  min={distanceToDisplay(1, unitSystem)}
                  max={distanceToDisplay(150, unitSystem)}
                  step={unitSystem === "imperial" ? 1 : 0.5}
                  className="w-full"
                  onValueChange={(value) => {
                    if (typeof value === "number" && Number.isFinite(value)) {
                      onAvoidChange({
                        ...avoid,
                        heightM: Math.max(
                          1,
                          distanceFromDisplay(
                            Math.min(
                              distanceToDisplay(150, unitSystem),
                              Math.max(distanceToDisplay(1, unitSystem), value),
                            ),
                            unitSystem,
                          ),
                        ),
                      });
                    }
                  }}
                >
                  <NumberFieldGroup
                    showSteppers={false}
                    className="items-center gap-1 pr-2.5 focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50"
                  >
                    <NumberFieldInput
                      className="w-full border-0 shadow-none pr-0 text-right focus-visible:!ring-0 focus-visible:border-transparent"
                      aria-labelledby={`${fieldId}-zone-height`}
                    />
                    <span aria-hidden="true" className="shrink-0 select-none text-xs text-muted-foreground">
                      {distanceUnit(unitSystem)}
                    </span>
                  </NumberFieldGroup>
                </NumberField>
              </div>
            </div>
          </FieldRoot>
          <FieldRoot data-testid="ms-slider-field">
            <FieldLabel id={`${fieldId}-flight-clearance`} data-testid="ms-slider-label">
              Flight clearance <span className="sr-only">({distanceUnit(unitSystem)})</span>
            </FieldLabel>
            <div className="flex w-full items-center gap-2" data-testid="ms-slider-row">
              <div className="flex-[1_1_auto] flex items-center min-w-0" data-testid="ms-slider-track-wrap">
                <Slider
                  value={distanceToDisplay(avoid.clearanceM, unitSystem)}
                  min={distanceToDisplay(0, unitSystem)}
                  max={distanceToDisplay(50, unitSystem)}
                  step={unitSystem === "imperial" ? 1 : 0.5}
                  onValueChange={(next) => {
                    const value = typeof next === "number" ? next : next[0];
                    if (typeof value === "number")
                      onAvoidChange({
                        ...avoid,
                        clearanceM: Math.max(0, distanceFromDisplay(value, unitSystem)),
                      });
                  }}
                >
                  <SliderControl>
                    <SliderTrack>
                      <SliderIndicator />
                      <SliderThumb aria-labelledby={`${fieldId}-flight-clearance`} />
                    </SliderTrack>
                  </SliderControl>
                </Slider>
              </div>
              <div className="grow-0 shrink-0 basis-22" data-testid="ms-slider-val-box">
                <NumberField
                  format={distanceFormat}
                  value={distanceToDisplay(avoid.clearanceM, unitSystem)}
                  min={distanceToDisplay(0, unitSystem)}
                  max={distanceToDisplay(50, unitSystem)}
                  step={unitSystem === "imperial" ? 1 : 0.5}
                  className="w-full"
                  onValueChange={(value) => {
                    if (typeof value === "number" && Number.isFinite(value)) {
                      onAvoidChange({
                        ...avoid,
                        clearanceM: Math.max(
                          0,
                          distanceFromDisplay(
                            Math.min(
                              distanceToDisplay(50, unitSystem),
                              Math.max(distanceToDisplay(0, unitSystem), value),
                            ),
                            unitSystem,
                          ),
                        ),
                      });
                    }
                  }}
                >
                  <NumberFieldGroup
                    showSteppers={false}
                    className="items-center gap-1 pr-2.5 focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50"
                  >
                    <NumberFieldInput
                      className="w-full border-0 shadow-none pr-0 text-right focus-visible:!ring-0 focus-visible:border-transparent"
                      aria-labelledby={`${fieldId}-flight-clearance`}
                    />
                    <span aria-hidden="true" className="shrink-0 select-none text-xs text-muted-foreground">
                      {distanceUnit(unitSystem)}
                    </span>
                  </NumberFieldGroup>
                </NumberField>
              </div>
            </div>
          </FieldRoot>
        </>
      ) : (
        <p className="m-0 text-sm text-muted-foreground leading-[1.5]">
          {kind === "inclusion"
            ? "The drone must stay inside this boundary for the full mission."
            : "The drone may fly over this boundary, but cannot land inside it."}{" "}
          {pointCount} point{pointCount === 1 ? "" : "s"} placed. Close and commit the polygon when it is valid.
        </p>
      )}
    </InspectorSubpageLayout>
  );
}
