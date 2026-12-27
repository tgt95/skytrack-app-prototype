import { AppSelect } from "@/ui/components/app-select";
import { FieldLabel, FieldRoot } from "skytrack-ui/field";
import { LabeledNumberField, LabeledTextField } from "@/ui/components/labeled-field";

export function optionalNumber(value: string): number | null {
  if (value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? Number(parsed.toFixed(6)) : null;
}

export function TextField({
  id,
  label,
  value,
  placeholder,
  onChange,
  type = "text",
  disabled = false,
}: {
  id?: string;
  label: string;
  value: string;
  placeholder?: string;
  onChange: (value: string) => void;
  type?: string;
  disabled?: boolean;
}) {
  return (
    <LabeledTextField
      id={id}
      label={label}
      value={value}
      placeholder={placeholder}
      type={type}
      onValueChange={onChange}
      disabled={disabled}
    />
  );
}

export function SelectField<T extends string>({
  label,
  value,
  options,
  formatOption = (option) => (option === "Unspecified" ? "Not specified" : option),
  onChange,
  disabled = false,
}: {
  label: string;
  value: T;
  options: readonly T[];
  formatOption?: (value: T) => string;
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  return (
    <FieldRoot orientation="vertical" className="ms-field flex flex-col gap-1">
      <FieldLabel>{label}</FieldLabel>
      <AppSelect<T>
        items={options.map((option) => ({ value: option, label: formatOption(option) }))}
        value={value}
        onValueChange={onChange}
        ariaLabel={label}
        disabled={disabled}
      />
    </FieldRoot>
  );
}

export function NumberField({
  label,
  value,
  unit,
  onChange,
  disabled = false,
}: {
  label: string;
  value: number | null;
  unit: string;
  onChange: (value: number | null) => void;
  disabled?: boolean;
}) {
  return (
    <LabeledNumberField
      label={label}
      value={value}
      unit={unit}
      min={0}
      step={0.000001}
      placeholder="Not specified"
      disabled={disabled}
      onValueChange={(next) => onChange(next === null ? null : optionalNumber(String(next)))}
    />
  );
}
