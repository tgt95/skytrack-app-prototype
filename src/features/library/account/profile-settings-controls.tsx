import { AppSelect } from "@/ui/components/app-select";
import { LabeledNumberField, LabeledTextField } from "@/ui/components/labeled-field";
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
    <LabeledTextField
      label={label}
      value={value}
      readOnly={readOnly}
      maxLength={80}
      onValueChange={onValueChange}
      onBlur={onBlur}
      onKeyDown={(event) => {
        if (event.key === "Enter") onEnter?.();
      }}
      className="flex min-w-0 flex-col gap-1.5"
      inputClassName="h-10 w-full min-w-0 rounded-(--radius) border border-input bg-background px-3 text-foreground shadow-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--ring) read-only:cursor-default"
    />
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
  return (
    <div
      className={`flex min-h-[3.5rem] items-center justify-between gap-4 px-3.5 py-2.5 ${last ? "" : "border-b border-border"}`}
    >
      <span className="min-w-0">{label}</span>
      <AppSelect<T>
        value={value}
        items={options}
        ariaLabel={label}
        onValueChange={onChange}
        triggerClassName="w-[min(12.5rem,45vw)] shrink-0 justify-between"
        side="bottom"
        align="end"
        positionerClassName="z-[2147483647]"
      />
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
      <div className="w-[min(12.5rem,45vw)] shrink-0">
        <LabeledNumberField
          label={label}
          value={value}
          unit={unit}
          step={1}
          onValueChange={(next) => {
            if (next !== null) onChange(next);
          }}
          className="min-w-0"
          labelClassName="sr-only"
          inputClassName="pr-12"
          id={`ms-profile-${label.toLowerCase().replace(/[^a-z0-9]+/gu, "-")}`}
        />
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
