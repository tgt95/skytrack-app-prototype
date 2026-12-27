import { useEffect, useId, useRef, useState } from "react";
import type { GimbalAngles } from "@/domain/mission-model";
import { NumberField, NumberFieldInput } from "skytrack-ui/number-field";
import { Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack } from "skytrack-ui/slider";
import { InspectorField } from "@/features/design/controls/inspector-field";
import { GimbalBlueprintCanvas } from "./gimbal-blueprint-canvas";

const AXES = [
  { key: "roll", label: "Roll", min: -45, max: 45 },
  { key: "pitch", label: "Pitch", min: -90, max: 45 },
  { key: "yaw", label: "Yaw", min: -180, max: 180 },
] as const;

export function GimbalAngleCard({
  angles,
  onFocus,
  onPreview,
  onCommit,
}: {
  angles: GimbalAngles;
  onFocus?: () => void;
  onPreview: (angles: GimbalAngles) => void;
  onCommit: (angles: GimbalAngles) => void;
}) {
  const inputId = useId();
  const [draft, setDraft] = useState(angles);
  const draftRef = useRef(draft);
  useEffect(() => {
    draftRef.current = angles;
    setDraft(angles);
  }, [angles.roll, angles.pitch, angles.yaw]);

  const setAxis = (key: keyof GimbalAngles, value: number) => {
    const axis = AXES.find((item) => item.key === key)!;
    const next = {
      ...draftRef.current,
      [key]: Math.round(Math.min(axis.max, Math.max(axis.min, value))),
    };
    draftRef.current = next;
    setDraft(next);
    onFocus?.();
    onPreview(next);
  };
  const commit = () => onCommit(draftRef.current);

  return (
    <div
      className="mx-2 mb-2 rounded-(--radius) bg-card"
      data-testid="ms-gimbal-angle-card"
      onPointerDown={() => onFocus?.()}
      onFocusCapture={() => onFocus?.()}
    >
      <div className="grid grid-cols-[minmax(8rem,0.85fr)_minmax(0,1.5fr)] items-center gap-3 max-sm:grid-cols-1">
        <div className="aspect-[0.82] min-h-36 overflow-hidden rounded-(--radius) bg-card">
          <GimbalBlueprintCanvas angles={draft} />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          {AXES.map((axis) => (
            <InspectorField
              key={axis.key}
              label={axis.label}
              labelId={`${inputId}-${axis.key}`}
              orientation="vertical"
              labelClassName="text-muted-foreground"
              className="gap-1.5 max-sm:gap-0.5"
            >
              <div className="flex w-full min-w-0 flex-row items-center gap-3">
                <Slider
                  className="min-w-0 flex-1"
                  value={draft[axis.key]}
                  min={axis.min}
                  max={axis.max}
                  step={1}
                  onValueChange={(value) => {
                    const next = Array.isArray(value) ? value[0] : value;
                    if (typeof next === "number") setAxis(axis.key, next);
                  }}
                  onValueCommitted={commit}
                >
                  <SliderControl>
                    <SliderTrack>
                      <SliderIndicator />
                      <SliderThumb aria-label={`${axis.label} angle`} />
                    </SliderTrack>
                  </SliderControl>
                </Slider>
                <NumberField
                  value={draft[axis.key]}
                  min={axis.min}
                  max={axis.max}
                  step={1}
                  onValueChange={(value) => {
                    if (typeof value === "number" && Number.isFinite(value)) setAxis(axis.key, value);
                  }}
                >
                  <div className="relative flex items-center">
                    <NumberFieldInput
                      id={`${inputId}-${axis.key}`}
                      className="h-9 w-18 pr-5 text-right"
                      aria-label={`${axis.label} angle in degrees`}
                      onBlur={commit}
                    />
                    <span
                      className="pointer-events-none absolute right-2 z-20 text-xs text-muted-foreground"
                      aria-hidden="true"
                    >
                      °
                    </span>
                  </div>
                </NumberField>
              </div>
            </InspectorField>
          ))}
        </div>
      </div>
      <p className="mb-2 px-3 pt-3 text-sm text-muted-foreground">
        Applies to following mission actions until another Gimbal angle step.
      </p>
    </div>
  );
}
