import { useEffect, useState, type ReactNode } from "react";
import type { WorldVec3 } from "@/domain/world-management";
import { Button } from "skytrack-ui/button";
import { FieldControl, FieldLabel, FieldRoot } from "skytrack-ui/field";
import { Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack } from "skytrack-ui/slider";

export function InspectorGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-lg font-medium text-(--foreground)">{title}</h3>
      {children}
    </section>
  );
}

export function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-border pb-1.5 last:border-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="m-0 min-w-0 max-w-[65%] truncate text-right">{value}</dd>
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
  onChange,
}: {
  label: string;
  value: number;
  step?: string;
  onChange: (value: number) => void;
}) {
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
      <FieldLabel>{label}</FieldLabel>
      <FieldControl
        type="number"
        step={step}
        value={draft}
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
  step,
  unit,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  onChange: (value: number) => void;
}) {
  const safeValue = Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));
  return (
    <div className="grid grid-cols-[1fr_92px] items-end gap-x-3 gap-y-2">
      <div className="col-span-2 flex items-center justify-between text-sm">
        <span>{label}</span>
        <span className="text-muted-foreground">
          {safeValue.toFixed(unit === "m" ? 2 : 1)} {unit}
        </span>
      </div>
      <Slider
        aria-label={label}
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
      <NumericField label={`${label} (${unit})`} value={value} step={String(step)} onChange={onChange} />
    </div>
  );
}
