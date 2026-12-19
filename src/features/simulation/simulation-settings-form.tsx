import { Button } from "skytrack-ui/button";
import {
  NumberField,
  NumberFieldDecrement,
  NumberFieldGroup,
  NumberFieldIncrement,
  NumberFieldInput,
} from "skytrack-ui/number-field";
import { Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack } from "skytrack-ui/slider";
import { Switch, SwitchThumb } from "skytrack-ui/switch";
import {
  Select,
  SelectIcon,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectList,
  SelectPopup,
  SelectPortal,
  SelectPositioner,
  SelectTrigger,
  SelectValue,
} from "skytrack-ui/select";
import type { SimSettings } from "./simulation-types";
import { InspectorField } from "@/features/design/controls/inspector-field";
import { useSimulationDebugControls } from "@/shared/dev-scenario-state";

export interface SimulationSettingsFormProps {
  settings: SimSettings;
  onChange: (settings: SimSettings) => void;
  onClose?: () => void;
  /** Waypoint count used to bound the mock-failure field. Defaults when rendered without mission context. */
  maxSeq?: number;
  droneChoices?: { id: string; name: string }[];
}

export function SimulationSettingsForm({
  settings,
  onChange,
  onClose,
  maxSeq = 99,
  droneChoices = [],
}: SimulationSettingsFormProps) {
  const { enabled: showDebugControls } = useSimulationDebugControls();
  const selectedFailureDroneIndex = Math.max(
    0,
    droneChoices.findIndex((drone) => drone.id === settings.mockFailureDroneId),
  );

  return (
    <div className="flex flex-col gap-4">
      <InspectorField label="Run times" labelId="ms-sim-run-times-label">
        <div className="flex w-full max-w-50 flex-col gap-1.5">
          <NumberField
            value={settings.runTimes}
            min={1}
            max={20}
            step={1}
            onValueChange={(v: number | null) => {
              if (v !== null)
                onChange({
                  ...settings,
                  runTimes: Math.min(20, Math.max(1, Math.round(v))),
                });
            }}
          >
            <NumberFieldGroup layout="vertical" className="w-full">
              <NumberFieldDecrement aria-label="Decrease run times" />
              <NumberFieldInput aria-label="Run times" />
              <NumberFieldIncrement aria-label="Increase run times" />
            </NumberFieldGroup>
          </NumberField>
        </div>
      </InspectorField>
      {showDebugControls ? (
        <InspectorField
          label={`Playback speed — ${settings.speedFactor.toFixed(1)}×`}
          labelId="ms-sim-playback-speed-label"
        >
          <Slider
            className="w-full max-w-50"
            value={settings.speedFactor}
            min={0.25}
            max={4}
            step={0.25}
            onValueChange={(v: number | readonly number[]) => {
              const first = typeof v === "number" ? v : v[0];
              if (typeof first === "number") onChange({ ...settings, speedFactor: first });
            }}
          >
            <SliderControl>
              <SliderTrack>
                <SliderIndicator />
                <SliderThumb aria-label="Playback speed" />
              </SliderTrack>
            </SliderControl>
          </Slider>
        </InspectorField>
      ) : null}
      {showDebugControls ? (
        <InspectorField label="Reduced motion" labelId="ms-sim-reduced-motion-label">
          <label
            className="flex w-full max-w-50 items-baseline gap-2 text-sm cursor-pointer"
            data-testid="ms-switchrow"
          >
            <Switch
              checked={settings.reducedMotion}
              size="sm"
              onCheckedChange={(v: boolean) => onChange({ ...settings, reducedMotion: v })}
              aria-label="Reduced motion"
            >
              <SwitchThumb />
            </Switch>
            Step vehicle, no camera glide
          </label>
        </InspectorField>
      ) : null}
      {showDebugControls ? (
        <InspectorField label="Inject failure at waypoint (0 = none)" labelId="ms-sim-failure-label">
          <div className="w-full">
            <NumberField
              value={settings.mockFailureAtSeq}
              min={0}
              max={maxSeq}
              step={1}
              onValueChange={(v: number | null) => {
                if (v !== null)
                  onChange({
                    ...settings,
                    mockFailureAtSeq: Math.min(maxSeq, Math.max(0, Math.round(v))),
                  });
              }}
            >
              <NumberFieldGroup layout="vertical" className="w-full">
                <NumberFieldDecrement aria-label="Decrease value" />
                <NumberFieldInput aria-label="Failure waypoint" />
                <NumberFieldIncrement aria-label="Increase value" />
              </NumberFieldGroup>
              {/* <NumberFieldGroup size="sm" className="w-full">
              <NumberFieldDecrement aria-label="Decrease failure waypoint">−</NumberFieldDecrement>
              <NumberFieldIncrement aria-label="Increase failure waypoint">+</NumberFieldIncrement>
            </NumberFieldGroup> */}
            </NumberField>
          </div>
        </InspectorField>
      ) : null}
      {showDebugControls && droneChoices.length > 1 ? (
        <InspectorField label="Failure drone" labelId="ms-sim-failure-drone-label">
          <Select<string>
            items={droneChoices.map((drone, index) => ({ value: `drone-${index}`, label: drone.name }))}
            value={`drone-${selectedFailureDroneIndex}`}
            onValueChange={(value: unknown) => {
              const index = Number(String(value).replace("drone-", ""));
              onChange({
                ...settings,
                mockFailureDroneId: index > 0 ? (droneChoices[index]?.id ?? null) : null,
              });
            }}
          >
            <SelectTrigger size="sm" className="w-full" aria-label="Failure drone" data-testid="ms-sim-failure-drone">
              <SelectValue />
              <SelectIcon />
            </SelectTrigger>
            <SelectPortal>
              <SelectPositioner side="bottom" align="start" sideOffset={4}>
                <SelectPopup>
                  <SelectList>
                    {droneChoices.map((drone, index) => (
                      <SelectItem key={drone.id} value={`drone-${index}`}>
                        <SelectItemIndicator />
                        <SelectItemText>{drone.name}</SelectItemText>
                      </SelectItem>
                    ))}
                  </SelectList>
                </SelectPopup>
              </SelectPositioner>
            </SelectPortal>
          </Select>
        </InspectorField>
      ) : null}
      {onClose ? (
        <Button size="sm" variant="ghost" onClick={onClose}>
          Close
        </Button>
      ) : null}
    </div>
  );
}
