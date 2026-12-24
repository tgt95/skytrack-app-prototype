import { FieldError, FieldLabel, FieldRoot } from "skytrack-ui/field";
import { NumberField, NumberFieldGroup, NumberFieldInput } from "skytrack-ui/number-field";
import { Switch, SwitchThumb } from "skytrack-ui/switch";
import { Toggle } from "skytrack-ui/toggle";
import { ToggleGroup } from "skytrack-ui/toggle-group";
import type { MissionDesignPreferences } from "@/shared/mission-design-preferences";
import {
  distanceFromDisplay,
  distanceToDisplay,
  distanceUnit,
  speedFromDisplay,
  speedToDisplay,
  speedUnit,
  useMeasurementSystem,
} from "@/shared/measurement-units";

export function MissionDesignPreferencesContent({
  preferences,
  onChange,
}: {
  preferences: MissionDesignPreferences;
  onChange: (next: MissionDesignPreferences) => void;
}) {
  const unitSystem = useMeasurementSystem();
  return (
    <div className="flex min-w-0 flex-col" data-testid="ms-lib-account-preferences-content">
      <MissionPreferenceSelect
        label="Render quality"
        name="map-render-quality"
        value={preferences.mapRenderQuality}
        options={["performance", "balanced", "high"] as const}
        formatOption={(value) => (value === "performance" ? "Performance" : value === "high" ? "High" : "Balanced")}
        onChange={(mapRenderQuality) => onChange({ ...preferences, mapRenderQuality })}
      />
      <MissionPreferenceSelect
        label="Wheel direction"
        name="wheel-direction"
        value={preferences.zoomDirection}
        options={["normal", "reversed"] as const}
        formatOption={(value) => (value === "normal" ? "Normal" : "Reversed")}
        onChange={(zoomDirection) => onChange({ ...preferences, zoomDirection })}
      />
      <MissionPreferenceSelect
        label="Zoom anchor"
        name="zoom-anchor"
        value={preferences.zoomAnchor}
        options={["cursor", "center"] as const}
        formatOption={(value) => (value === "cursor" ? "Cursor" : "Map center")}
        onChange={(zoomAnchor) => onChange({ ...preferences, zoomAnchor })}
      />
      <MissionPreferenceSelect
        label="Measurement units"
        name="measurement-units"
        value={preferences.unitSystem}
        options={["metric", "imperial"] as const}
        formatOption={(value) => (value === "metric" ? "Metric" : "Imperial")}
        onChange={(unitSystem) => onChange({ ...preferences, unitSystem })}
      />
      <MissionPreferenceNumber
        label="Default target speed"
        name="default-target-speed"
        unit={speedUnit(unitSystem)}
        value={speedToDisplay(preferences.targetSpeedMS, unitSystem)}
        min={speedToDisplay(0.1, unitSystem)}
        max={speedToDisplay(30, unitSystem)}
        onChange={(value) =>
          onChange({
            ...preferences,
            targetSpeedMS: speedFromDisplay(value, unitSystem),
          })
        }
      />
      <MissionPreferenceNumber
        label="Default take-off altitude"
        name="default-take-off-altitude"
        unit={distanceUnit(unitSystem)}
        value={distanceToDisplay(preferences.takeoffAltitudeM, unitSystem)}
        min={distanceToDisplay(0, unitSystem)}
        max={distanceToDisplay(500, unitSystem)}
        onChange={(value) =>
          onChange({
            ...preferences,
            takeoffAltitudeM: distanceFromDisplay(value, unitSystem),
          })
        }
      />
      <MissionPreferenceNumber
        label="Default area line spacing"
        name="default-area-line-spacing"
        unit={distanceUnit(unitSystem)}
        value={distanceToDisplay(preferences.areaLineSpacingM, unitSystem)}
        min={distanceToDisplay(0.1, unitSystem)}
        max={distanceToDisplay(100, unitSystem)}
        onChange={(value) =>
          onChange({
            ...preferences,
            areaLineSpacingM: distanceFromDisplay(value, unitSystem),
          })
        }
      />
      <PreferenceRow
        title="Waypoint labels"
        checked={preferences.showWaypointLabels}
        onCheckedChange={(showWaypointLabels) => onChange({ ...preferences, showWaypointLabels })}
      />
      <PreferenceRow
        title="Route distances"
        checked={preferences.showRouteDistances}
        onCheckedChange={(showRouteDistances) => onChange({ ...preferences, showRouteDistances })}
      />
      <PreferenceRow
        title="Area scan lanes"
        checked={preferences.showAreaScanLanes}
        onCheckedChange={(showAreaScanLanes) => onChange({ ...preferences, showAreaScanLanes })}
      />
      <PreferenceRow
        title="Area waypoint ground guides"
        checked={preferences.showAreaWaypointGroundGuides}
        onCheckedChange={(showAreaWaypointGroundGuides) => onChange({ ...preferences, showAreaWaypointGroundGuides })}
        last
      />
    </div>
  );
}

function MissionPreferenceSelect<T extends string>({
  name,
  label,
  value,
  options,
  formatOption,
  onChange,
}: {
  name: string;
  label: string;
  value: T;
  options: readonly T[];
  formatOption: (value: T) => string;
  onChange: (value: T) => void;
}) {
  const labelId = `${name}-label`;

  return (
    <FieldRoot
      name={name}
      orientation="horizontal"
      className="min-h-14 grid-cols-[minmax(0,1fr)_auto] gap-x-4 py-2.5 not-last:border-b border-border"
    >
      <FieldLabel id={labelId} nativeLabel={false} render={<span />} className="min-w-0">
        {label}
      </FieldLabel>
      <ToggleGroup
        value={[value]}
        onValueChange={(next) => {
          const selected = options.find((option) => option === next[0]);
          if (selected) onChange(selected);
        }}
        variant="segmented"
        size="default"
        aria-labelledby={labelId}
        className="max-w-full justify-self-end"
      >
        {options.map((option) => (
          <Toggle key={option} value={option}>
            {formatOption(option)}
          </Toggle>
        ))}
      </ToggleGroup>
    </FieldRoot>
  );
}

function MissionPreferenceNumber({
  name,
  label,
  unit,
  value,
  min,
  max,
  onChange,
}: {
  name: string;
  label: string;
  unit: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  const inputId = `${name}-input`;
  const errorId = `${name}-range-error`;
  const error = !Number.isFinite(value) || value < min || value > max ? `Enter a value from ${min} to ${max}.` : null;

  return (
    <FieldRoot
      name={name}
      orientation="horizontal"
      invalid={Boolean(error)}
      className="min-h-14 grid-cols-[minmax(0,1fr)_auto] gap-x-4 py-2.5 not-last:border-b border-border"
    >
      <FieldLabel htmlFor={inputId} className="min-w-0">
        {label}
        <span className="sr-only"> ({unit})</span>
      </FieldLabel>
      <NumberField
        value={value}
        min={min}
        max={max}
        step="any"
        className="h-10 w-[min(12.5rem,45vw)] shrink-0 justify-self-end"
        onValueChange={(next) => {
          if (typeof next === "number" && Number.isFinite(next)) onChange(next);
        }}
      >
        <NumberFieldGroup
          showSteppers={false}
          className={`w-full items-center gap-1 pr-2.5 focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50 ${error ? "border-destructive" : ""}`}
        >
          <NumberFieldInput
            id={inputId}
            inputMode="decimal"
            aria-label={`${label} (${unit})`}
            aria-errormessage={errorId}
            aria-invalid={Boolean(error)}
            className="w-full min-w-0 flex-1 border-0 shadow-none pr-0 focus-visible:!ring-0 focus-visible:border-transparent"
          />
          <span aria-hidden="true" className="shrink-0 select-none text-xs text-muted-foreground">
            {unit}
          </span>
        </NumberFieldGroup>
      </NumberField>
      <FieldError id={errorId} match={Boolean(error)} className="text-xs">
        {error}
      </FieldError>
    </FieldRoot>
  );
}

function PreferenceRow({
  title,
  checked,
  onCheckedChange,
  last = false,
}: {
  title: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  last?: boolean;
}) {
  const id = `mission-pref-${title.toLowerCase().replace(/[^a-z0-9]+/gu, "-")}`;
  return (
    <FieldRoot
      name={id}
      orientation="horizontal"
      className={`min-h-14 grid-cols-[minmax(0,1fr)_auto] gap-x-4 py-3 ${last ? "" : "border-b border-border"}`}
    >
      <FieldLabel htmlFor={id} className="min-w-0 cursor-pointer">
        {title}
      </FieldLabel>
      <Switch
        id={id}
        checked={checked}
        onCheckedChange={onCheckedChange}
        aria-label={title}
        className="justify-self-end"
      >
        <SwitchThumb />
      </Switch>
    </FieldRoot>
  );
}
