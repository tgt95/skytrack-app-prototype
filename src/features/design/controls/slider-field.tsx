import { useId, type ReactNode } from "react";
import { NumberField, NumberFieldGroup, NumberFieldInput } from "skytrack-ui/number-field";
import { Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack } from "skytrack-ui/slider";
import { InspectorField } from "./inspector-field";

export interface SliderFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  description?: ReactNode;
  onChange: (value: number) => void;
  onCommit?: () => void;
}

export default function SliderField({
  label,
  value,
  min,
  max,
  step,
  unit,
  description,
  onChange,
  onCommit,
}: SliderFieldProps) {
  const labelId = useId();

  return (
    <div data-testid="ms-slider-field">
      <InspectorField
        label={label}
        labelId={labelId}
        labelTestId="ms-slider-label"
        labelClassName="text-sm font-medium text-foreground"
        orientation="vertical"
        description={description}
        className="flex flex-col gap-1 mb-2"
      >
        <div className="flex items-center gap-2 w-full" data-testid="ms-slider-row">
          <div className="flex-[1_1_auto] flex items-center min-w-0" data-testid="ms-slider-track-wrap">
            <Slider
              value={value}
              min={min}
              max={max}
              step={step}
              onValueCommitted={onCommit}
              onValueChange={(next) => {
                const first = typeof next === "number" ? next : next[0];
                if (typeof first === "number") onChange(first);
              }}
            >
              <SliderControl>
                <SliderTrack>
                  <SliderIndicator />
                  <SliderThumb aria-labelledby={labelId} />
                </SliderTrack>
              </SliderControl>
            </Slider>
          </div>
          <div className="grow-0 shrink-0 basis-22" data-testid="ms-slider-val-box">
            <NumberField
              value={value}
              min={min}
              max={max}
              step={step}
              className="w-full"
              onValueChange={(next) => {
                if (typeof next === "number" && Number.isFinite(next)) onChange(Math.min(max, Math.max(min, next)));
              }}
            >
              <NumberFieldGroup
                showSteppers={false}
                className="items-center gap-1 pr-2.5 focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50"
              >
                <NumberFieldInput
                  aria-labelledby={labelId}
                  aria-label={`${label} (${unit})`}
                  className="w-full border-0 shadow-none pr-0 text-right tabular-nums focus-visible:!ring-0 focus-visible:border-transparent"
                  onBlur={onCommit}
                />
                <span aria-hidden="true" className="shrink-0 select-none text-xs text-muted-foreground">
                  {unit}
                </span>
              </NumberFieldGroup>
            </NumberField>
          </div>
        </div>
      </InspectorField>
    </div>
  );
}
