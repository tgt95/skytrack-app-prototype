import { Field } from "skytrack-ui/field";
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
import { Switch, SwitchThumb } from "skytrack-ui/switch";

export function ProfileTextField({
  label,
  value,
  readOnly = false,
  onValueChange,
  onBlur,
  onEnter,
}: {
  label: string;
  value: string;
  readOnly?: boolean;
  onValueChange?: (value: string) => void;
  onBlur?: () => void;
  onEnter?: () => void;
}) {
  return (
    <Field.Root className="flex min-w-0 flex-col gap-1.5">
      <Field.Label className="text-sm font-medium text-muted-foreground">{label}</Field.Label>
      <Field.Control
        value={value}
        readOnly={readOnly}
        maxLength={80}
        onValueChange={(next) => onValueChange?.(next)}
        onBlur={onBlur}
        onKeyDown={(event) => {
          if (event.key === "Enter") onEnter?.();
        }}
        className="h-10 w-full min-w-0 rounded-(--radius) border border-input bg-background px-3 text-foreground shadow-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--ring) read-only:cursor-default"
      />
    </Field.Root>
  );
}

export function ProfileDetail({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="text-sm font-medium text-muted-foreground">{label}</span>
      <span className="truncate">{value}</span>
    </div>
  );
}

export function ProfileSelectRow<T extends string>({
  label,
  value,
  options,
  onChange,
  last = false,
}: {
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (value: T) => void;
  last?: boolean;
}) {
  const selectedLabel = options.find((option) => option.value === value)?.label ?? value;
  return (
    <div
      className={`flex min-h-[3.5rem] items-center justify-between gap-4 px-3.5 py-2.5 ${last ? "" : "border-b border-border"}`}
    >
      <span className="min-w-0">{label}</span>
      <Select<T>
        value={value}
        items={options}
        aria-label={label}
        onValueChange={(next) => {
          if (typeof next === "string") onChange(next);
        }}
      >
        <SelectTrigger size="default" className="w-[min(12.5rem,45vw)] shrink-0 justify-between">
          <SelectValue>{selectedLabel}</SelectValue>
          <SelectIcon />
        </SelectTrigger>
        <SelectPortal>
          <SelectPositioner side="bottom" align="end" sideOffset={4} className="z-[2147483647]">
            <SelectPopup>
              <SelectList>
                {options.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    <SelectItemIndicator />
                    <SelectItemText>{option.label}</SelectItemText>
                  </SelectItem>
                ))}
              </SelectList>
            </SelectPopup>
          </SelectPositioner>
        </SelectPortal>
      </Select>
    </div>
  );
}

export function ProfileNumberRow({
  label,
  value,
  unit,
  onChange,
}: {
  label: string;
  value: number;
  unit: string;
  onChange: (value: number) => void;
}) {
  return (
    <div className="flex min-h-[3.5rem] items-center justify-between gap-4 border-b border-border px-3.5 py-2.5">
      <span className="min-w-0">{label}</span>
      <div className="relative w-[min(12.5rem,45vw)] shrink-0">
        <Field.Root className="min-w-0">
          <Field.Label className="sr-only">{label}</Field.Label>
          <Field.Control
            id={`ms-profile-${label.toLowerCase().replace(/[^a-z0-9]+/gu, "-")}`}
            type="number"
            step="any"
            value={String(value)}
            onValueChange={(next) => {
              const numeric = Number(next);
              if (next.trim() && Number.isFinite(numeric)) onChange(numeric);
            }}
            className="h-10 w-full rounded-(--radius) border border-input bg-background px-3 pr-12 text-foreground shadow-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--ring)"
          />
        </Field.Root>
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">
          {unit}
        </span>
      </div>
    </div>
  );
}

export function ProfileSwitchRow({
  label,
  description,
  checked,
  onChange,
  last = false,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  last?: boolean;
}) {
  const id = `ms-profile-switch-${label.toLowerCase().replace(/[^a-z0-9]+/gu, "-")}`;
  return (
    <div
      className={`flex min-h-[3.5rem] items-center justify-between gap-4 py-3 ${last ? "" : "border-b border-border"}`}
    >
      <label className="min-w-0 cursor-pointer" htmlFor={id}>
        <span className="block">{label}</span>
        {description ? <span className="mt-1 block text-sm text-muted-foreground">{description}</span> : null}
      </label>
      <Switch id={id} checked={checked} onCheckedChange={onChange} aria-label={label}>
        <SwitchThumb />
      </Switch>
    </div>
  );
}
