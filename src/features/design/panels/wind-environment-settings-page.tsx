import type { RefObject } from "react";
import type { CameraViewSource } from "@/shared/camera-view-basis";
import { useState } from "react";
import { Button } from "skytrack-ui/button";
import { InputAdornment } from "skytrack-ui/input";
import { NumberField, NumberFieldGroup, NumberFieldInput } from "skytrack-ui/number-field";
import { AppSelect } from "@/ui/components/app-select";
import { Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack } from "skytrack-ui/slider";
import { InspectorField } from "@/features/design/controls/inspector-field";
import {
  equivalentWindSpeedFromForce,
  enuPushToAzimuthToMeteorologicalFrom,
  meteorologicalFromAzimuthToEnuPushTo,
  WIND_AIR_DENSITY_KG_M3,
  WIND_CD_AREA_M2,
  type WindControlMode,
  type WindEnvironmentSettings,
} from "@/domain/mission-model";
import { WindDirectionPreview } from "./wind-direction-preview";
import { WIND_VISUALIZATION_MODES, type WindVisualizationMode } from "@/features/simulation/wind-visualization";
import { InspectorSubpageFooter, InspectorSubpageLayout } from "@/ui/layout/inspector-subpage-layout";

interface WindEnvironmentSettingsPageProps {
  sceneRef: RefObject<CameraViewSource | null>;
  value: WindEnvironmentSettings;
  onChange: (value: WindEnvironmentSettings) => void;
  onCancel: () => void;
  onApply: () => void;
  visualizationMode: WindVisualizationMode;
  onVisualizationModeChange: (mode: WindVisualizationMode) => void;
}

const CONTROL_MODES: { value: WindControlMode; label: string }[] = [
  { value: "force", label: "Force (N)" },
  { value: "equivalent-speed", label: "Equivalent speed (m/s)" },
];

function RangeControl({
  value,
  min,
  max,
  step,
  label,
  unit,
  marks = [],
  onChange,
}: {
  value: number;
  min: number;
  max: number;
  step: number;
  label: string;
  unit: string;
  marks?: number[];
  onChange: (value: number) => void;
}) {
  return (
    <div className="grid w-full min-w-0 grid-cols-[minmax(0,1fr)_6rem] items-center gap-x-2 gap-y-1">
      <Slider
        className="col-start-1 row-start-1 w-full min-w-0"
        value={value}
        min={min}
        max={max}
        step={step}
        onValueChange={(next: number | readonly number[]) => {
          const first = typeof next === "number" ? next : next[0];
          if (typeof first === "number") onChange(first);
        }}
      >
        <SliderControl>
          <SliderTrack className="relative">
            <SliderIndicator />
            {marks.map((mark) => (
              <span
                key={`tick-${mark}`}
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 z-0 h-2 w-px -translate-x-1/2 -translate-y-1/2 bg-foreground/50"
                style={{ left: `${((mark - min) / (max - min)) * 100}%` }}
              />
            ))}
            <SliderThumb className="relative z-10" aria-label={label} />
          </SliderTrack>
        </SliderControl>
      </Slider>
      {marks.length > 0 ? (
        <div className="relative col-start-1 row-start-2 h-4 w-full select-none" aria-hidden="true">
          {marks.map((mark) => (
            <span
              key={`label-${mark}`}
              className="absolute -translate-x-1/2 text-xs leading-none whitespace-nowrap text-muted-foreground"
              style={{ left: `${((mark - min) / (max - min)) * 100}%` }}
            >
              {mark}
            </span>
          ))}
        </div>
      ) : null}
      <NumberField
        className="col-start-2 row-start-1 w-full shrink-0"
        value={value}
        min={min}
        max={max}
        step={step}
        onValueChange={(next: number | null) => {
          if (next !== null && Number.isFinite(next)) onChange(next);
        }}
      >
        <NumberFieldGroup
          size="sm"
          className="w-full overflow-hidden rounded-(--radius) border border-input bg-background focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50"
        >
          <NumberFieldInput
            size="sm"
            className="w-0 min-w-0 flex-1 rounded-none border-0 bg-transparent text-right shadow-none focus-visible:border-transparent focus-visible:ring-0"
            aria-label={label}
          />
          <InputAdornment position="end" className="px-2 text-xs">
            {unit}
          </InputAdornment>
        </NumberFieldGroup>
      </NumberField>
    </div>
  );
}

export function WindEnvironmentSettingsPage({
  sceneRef,
  value,
  onChange,
  onCancel,
  onApply,
  visualizationMode,
  onVisualizationModeChange,
}: WindEnvironmentSettingsPageProps) {
  const [useEnuFrame, setUseEnuFrame] = useState(false);
  const forceMode = value.controlBy === "force";
  const particleSpeedMS = forceMode ? equivalentWindSpeedFromForce(value.forceN) : value.speedMS;
  const windFromDeg = enuPushToAzimuthToMeteorologicalFrom(value.azimuthDeg);
  const displayedAzimuthDeg = useEnuFrame ? meteorologicalFromAzimuthToEnuPushTo(windFromDeg) : windFromDeg;

  return (
    <InspectorSubpageLayout
      aria-label="Wind environment settings"
      data-testid="ms-wind-settings-page"
      title={<h2 className="m-0 text-lg font-semibold">Wind environment settings</h2>}
      onCancel={onCancel}
      footer={
        <InspectorSubpageFooter>
          <Button size="default" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button size="default" onClick={onApply}>
            Apply
          </Button>
        </InspectorSubpageFooter>
      }
    >
      <InspectorField
        label="Wind visualization"
        labelId="ms-wind-visualization-label"
        className="flex w-full min-w-0 flex-col items-stretch gap-2"
        labelClassName="w-full"
      >
        <AppSelect<WindVisualizationMode>
          items={WIND_VISUALIZATION_MODES}
          value={visualizationMode}
          onValueChange={onVisualizationModeChange}
          ariaLabel="Wind visualization"
          triggerClassName="w-full"
          triggerTestId="ms-wind-visualization-select"
          align="end"
        />
      </InspectorField>

      <InspectorField
        label="Control by"
        labelId="ms-wind-control-label"
        className="flex w-full min-w-0 flex-col items-stretch gap-2"
        labelClassName="w-full"
      >
        <AppSelect<WindControlMode>
          items={CONTROL_MODES}
          value={value.controlBy}
          onValueChange={(controlBy) => onChange({ ...value, controlBy })}
          ariaLabel="Control by"
          triggerClassName="w-full"
          triggerTestId="ms-wind-control-select"
          align="end"
        />
      </InspectorField>

      <InspectorField
        label={forceMode ? "Force" : "Equivalent speed"}
        labelId="ms-wind-magnitude-label"
        className="flex w-full min-w-0 flex-col items-stretch gap-2"
        labelClassName="w-full"
      >
        <RangeControl
          value={forceMode ? value.forceN : value.speedMS}
          min={0}
          max={20}
          step={forceMode ? 0.05 : 0.1}
          label={forceMode ? "Force" : "Equivalent speed"}
          unit={forceMode ? "N" : "m/s"}
          onChange={(next) =>
            onChange({
              ...value,
              ...(forceMode ? { forceN: next } : { speedMS: next }),
            })
          }
        />
      </InspectorField>

      {forceMode ? (
        <section
          className="box-border flex w-full min-w-0 flex-col gap-1 rounded-(--radius) border border-border bg-muted p-3"
          aria-label="Derived particle speed"
        >
          <div className="m-0 text-sm font-medium">Equivalent particle speed</div>
          <p className="m-0 text-base font-semibold" data-testid="ms-wind-derived-speed">
            {particleSpeedMS.toFixed(1)} m/s
            <span className="ml-2 text-sm font-normal text-muted-foreground">Calculated</span>
          </p>
          <p className="m-0 text-sm text-muted-foreground">
            Uses air density {WIND_AIR_DENSITY_KG_M3} kg/m³ and CdA {WIND_CD_AREA_M2} m².
          </p>
        </section>
      ) : null}

      <InspectorField
        label={useEnuFrame ? "Wind direction (ENU TO, 0° East)" : "Wind direction (FROM true North)"}
        labelId="ms-wind-azimuth-label"
        className="flex w-full min-w-0 flex-col items-stretch gap-2"
        labelClassName="w-full"
      >
        <RangeControl
          value={displayedAzimuthDeg}
          min={0}
          max={360}
          step={5}
          label={
            useEnuFrame
              ? "Wind direction toward, counter-clockwise from East"
              : "Wind direction from true North, clockwise"
          }
          unit="°"
          marks={[0, 90, 180, 270, 360]}
          onChange={(next) =>
            onChange({
              ...value,
              azimuthDeg: useEnuFrame ? ((next % 360) + 360) % 360 : meteorologicalFromAzimuthToEnuPushTo(next),
            })
          }
        />
      </InspectorField>

      <InspectorField
        label="Flow elevation"
        labelId="ms-wind-elevation-label"
        className="flex w-full min-w-0 flex-col items-stretch gap-2"
        labelClassName="w-full"
      >
        <RangeControl
          value={value.elevationDeg}
          min={-90}
          max={90}
          step={1}
          label="Flow elevation"
          unit="°"
          marks={[-90, -45, 0, 45, 90]}
          onChange={(next) => onChange({ ...value, elevationDeg: next })}
        />
      </InspectorField>

      <WindDirectionPreview
        sceneRef={sceneRef}
        windFromDeg={windFromDeg}
        elevationDeg={value.elevationDeg}
        speedMS={particleSpeedMS}
        useEnuFrame={useEnuFrame}
        onUseEnuFrameChange={setUseEnuFrame}
      />
    </InspectorSubpageLayout>
  );
}
