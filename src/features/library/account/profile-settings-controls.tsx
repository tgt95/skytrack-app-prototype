import { AppSelect } from "@/ui/components/app-select";
import { LabeledNumberField, LabeledTextField } from "@/ui/components/labeled-field";
import { FieldLabel, FieldRoot } from "skytrack-ui/field";
import { Switch, SwitchThumb } from "skytrack-ui/switch";
import { Toggle } from "skytrack-ui/toggle";
import { ToggleGroup } from "skytrack-ui/toggle-group";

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
  const fieldId = `ms-profile-select-${label.toLowerCase().replace(/[^a-z0-9]+/gu, "-")}`;
  const labelId = `${fieldId}-label`;
  const useToggles = options.length >= 2 && options.length <= 3;
  return (
    <FieldRoot
      name={fieldId}
      orientation="horizontal"
      className={`min-h-14 px-3.5 py-2.5 ${last ? "" : "border-b border-border"}`}
    >
      <FieldLabel id={labelId} htmlFor={useToggles ? undefined : fieldId} className="min-w-0">
        {label}
      </FieldLabel>
      {useToggles ? (
        <ToggleGroup
          value={[value]}
          onValueChange={(next) => {
            const selected = options.find((option) => option.value === next[0]);
            if (selected) onChange(selected.value);
          }}
          variant="segmented"
          size="default"
          aria-labelledby={labelId}
          className="max-w-full justify-self-end"
        >
          {options.map((option) => (
            <Toggle key={option.value} value={option.value}>
              {option.label}
            </Toggle>
          ))}
        </ToggleGroup>
      ) : (
        <AppSelect<T>
          id={fieldId}
          value={value}
          items={options}
          ariaLabel={label}
          onValueChange={onChange}
          triggerClassName="w-[min(12.5rem,45vw)] shrink-0 justify-self-end justify-between"
          side="bottom"
          align="end"
          positionerClassName="z-[2147483647]"
        />
      )}
    </FieldRoot>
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
    <LabeledNumberField
      label={label}
      value={value}
      unit={unit}
      step={1}
      onValueChange={(next) => {
        if (next !== null) onChange(next);
      }}
      orientation="horizontal"
      className="min-h-14 border-b border-border px-3.5 py-2.5"
      controlClassName="w-[min(12.5rem,45vw)] shrink-0 justify-self-end"
      id={`ms-profile-${label.toLowerCase().replace(/[^a-z0-9]+/gu, "-")}`}
    />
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
    <FieldRoot
      name={id}
      orientation="horizontal"
      className={`min-h-14 px-3.5 py-3 ${last ? "" : "border-b border-border"}`}
    >
      <FieldLabel htmlFor={id} className="min-w-0 cursor-pointer">
        <span className="block">{label}</span>
        {description ? <span className="mt-1 block font-normal text-muted-foreground">{description}</span> : null}
      </FieldLabel>
      <Switch id={id} checked={checked} onCheckedChange={onChange} aria-label={label} className="justify-self-end">
        <SwitchThumb />
      </Switch>
    </FieldRoot>
  );
}
