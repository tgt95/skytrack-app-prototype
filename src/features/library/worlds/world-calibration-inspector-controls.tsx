import { useEffect, useId, useState, type ReactNode } from "react";
import type { WorldVec3 } from "@/domain/world-management";
import { Button } from "skytrack-ui/button";
import { Card, CardContent, CardHeader, CardHeading, CardTitle, CardToolbar } from "skytrack-ui/card";
import { FieldDescription, FieldLabel, FieldRoot } from "skytrack-ui/field";
import { Input } from "skytrack-ui/input";
import { NumberField, NumberFieldGroup, NumberFieldInput } from "skytrack-ui/number-field";
import { Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack } from "skytrack-ui/slider";

export function InspectorGroup({
  title,
  action,
  children,
  className = "",
}: {
  title?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const titleId = useId();
  return (
    <Card
      size="md"
      className={`border-x-0! border-t-0! rounded-0! ${className}`}
      aria-labelledby={title ? titleId : undefined}
    >
      {title ? (
        <CardHeader>
          <CardHeading>
            <CardTitle id={titleId} role="heading" aria-level={3} size="h4">
              {title}
            </CardTitle>
            {action != null ? <CardToolbar>{action}</CardToolbar> : null}
          </CardHeading>
        </CardHeader>
      ) : null}
      <CardContent className="flex flex-col gap-4">{children}</CardContent>
    </Card>
  );
}

export function InfoRow({ label, value, className }: { label: string; value: ReactNode; className?: string }) {
  return (
    <div className={`min-w-0 flex flex-col gap-1 ${className ?? ""}`}>
      <div className="text-muted-foreground">{label}</div>
      <div className="text-sm min-w-0 wrap-break-word">{value}</div>
    </div>
  );
}

export function formatPoint(point: WorldVec3) {
  return `X ${point.x.toFixed(2)} · Y ${point.y.toFixed(2)} · Z ${point.z.toFixed(2)} m`;
}

export function PointCard({
  label,
  point,
  active,
  onRepick,
}: {
  label: string;
  point?: WorldVec3;
  active: boolean;
  onRepick: () => void;
}) {
  return (
    <div
      className={`flex items-center justify-between gap-3 rounded-(--radius) border p-3 ${active ? "border-primary bg-primary/5" : "border-border bg-background"}`}
    >
      <div className="min-w-0">
        <p className="m-0 text-sm font-medium">{label}</p>
        <p className="m-0 truncate text-xs text-muted-foreground">{point ? formatPoint(point) : "Not selected"}</p>
      </div>
      <Button size="sm" variant="outline" onClick={onRepick}>
        {point ? "Re-pick" : "Pick"}
      </Button>
    </div>
  );
}

export function NumericField({
  label,
  value,
  step = "any",
  unit,
  placeholder,
  disabled = false,
  onChange,
}: {
  label: string;
  value: number;
  step?: string;
  unit?: string;
  placeholder?: string;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  const inputId = useId();
  const [draft, setDraft] = useState(String(Number.isFinite(value) ? value : 0));
  useEffect(() => setDraft(String(Number.isFinite(value) ? value : 0)), [value]);
  const update = (raw: string) => {
    setDraft(raw);
    if (!raw.trim() || /[.\-+]$/.test(raw)) return;
    const next = Number(raw);
    if (Number.isFinite(next)) onChange(next);
  };
  const commit = () => {
    const next = Number(draft);
    if (draft.trim() && Number.isFinite(next)) onChange(next);
    else setDraft(String(Number.isFinite(value) ? value : 0));
  };
  return (
    <FieldRoot className="flex flex-col gap-1">
      <FieldLabel htmlFor={inputId}>{label}</FieldLabel>
      <Input
        id={inputId}
        type="number"
        disabled={disabled}
        step={step}
        value={draft}
        placeholder={placeholder}
        aria-label={unit ? `${label} (${unit})` : label}
        endAdornment={unit ? <span className="pr-2.5 text-xs select-none">{unit}</span> : undefined}
        onChange={(event) => update(event.currentTarget.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
        }}
      />
    </FieldRoot>
  );
}

export function RangeField({
  label,
  value,
  min,
  max,
  inputMin,
  inputMax,
  step,
  unit,
  description,
  disabled = false,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  inputMin?: number;
  inputMax?: number;
  step: number;
  unit: string;
  description?: ReactNode;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  const safeValue = Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));
  const resolvedInputMin = inputMin ?? min;
  const resolvedInputMax = inputMax ?? max;
  const ariaLabel = `${label} (${unit})`;
  return (
    <FieldRoot orientation="horizontal" className="gap-x-4 gap-y-1.5">
      <FieldLabel className="w-28 shrink-0">{label}</FieldLabel>
      <div className="flex min-w-0 w-full flex-row items-center gap-3">
        <Slider
          className="min-w-0 flex-1"
          disabled={disabled}
          aria-label={ariaLabel}
          min={min}
          max={max}
          step={step}
          value={[safeValue]}
          onValueChange={(values) => {
            const next = typeof values === "number" ? values : values[0];
            if (typeof next === "number") onChange(next);
          }}
        >
          <SliderControl>
            <SliderTrack>
              <SliderIndicator />
              <SliderThumb />
            </SliderTrack>
          </SliderControl>
        </Slider>
        <NumberField
          size="sm"
          disabled={disabled}
          value={Number.isFinite(value) ? value : min}
          min={resolvedInputMin}
          max={resolvedInputMax}
          step={step}
          className="w-22 shrink-0"
          onValueChange={(next) => {
            if (typeof next === "number" && Number.isFinite(next)) onChange(next);
          }}
        >
          <NumberFieldGroup
            showSteppers={false}
            className="items-center gap-1 pr-2.5 focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50"
          >
            <NumberFieldInput aria-label={ariaLabel} className="w-full pr-0 text-right" />
            <span aria-hidden="true" className="shrink-0 select-none text-xs text-muted-foreground">
              {unit}
            </span>
          </NumberFieldGroup>
        </NumberField>
      </div>
      {description ? <FieldDescription className="m-0">{description}</FieldDescription> : null}
    </FieldRoot>
  );
}
