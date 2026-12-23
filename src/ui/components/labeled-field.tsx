import type { ComponentProps, KeyboardEvent, ReactNode } from "react";
import { FieldControl, FieldDescription, FieldError, FieldLabel, FieldRoot } from "skytrack-ui/field";
import { NumberField, NumberFieldGroup, NumberFieldInput } from "skytrack-ui/number-field";
import { Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack } from "skytrack-ui/slider";
import { RequiredMarker } from "./required-marker";

function FieldMessages({ description, error, id }: { description?: ReactNode; error?: ReactNode; id?: string }) {
  return (
    <>
      {description ? <FieldDescription>{description}</FieldDescription> : null}
      {error ? (
        <FieldError id={id ? `${id}-error` : undefined} match={Boolean(error)}>
          {error}
        </FieldError>
      ) : null}
    </>
  );
}

export function LabeledTextField({
  label,
  value,
  description,
  error,
  required = false,
  readOnly = false,
  type = "text",
  id,
  onChange,
  onValueChange,
  onBlur,
  onKeyDown,
  className,
  inputClassName,
  "data-testid": testId,
  ...inputProps
}: {
  label: ReactNode;
  value: string;
  description?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  readOnly?: boolean;
  type?: string;
  id?: string;
  onChange?: (value: string) => void;
  onValueChange?: (value: string) => void;
  onBlur?: ComponentProps<typeof FieldControl>["onBlur"];
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void;
  className?: string;
  inputClassName?: string;
  "data-testid"?: string;
} & Omit<
  ComponentProps<typeof FieldControl>,
  "value" | "onValueChange" | "type" | "id" | "onBlur" | "onKeyDown" | "className"
>) {
  return (
    <FieldRoot orientation="vertical" className={className ?? "ms-field flex flex-col gap-1"} invalid={Boolean(error)}>
      <FieldLabel htmlFor={id}>
        {label}
        {required ? (
          <>
            {" "}
            <RequiredMarker />
          </>
        ) : null}
      </FieldLabel>
      <FieldControl
        {...inputProps}
        value={value}
        id={id}
        type={type}
        readOnly={readOnly}
        aria-required={required || undefined}
        aria-invalid={Boolean(error)}
        aria-describedby={error && id ? `${id}-error` : undefined}
        onValueChange={(next: unknown) => {
          const value = String(next);
          onValueChange?.(value);
          onChange?.(value);
        }}
        onBlur={onBlur}
        onKeyDown={onKeyDown}
        className={inputClassName}
        data-testid={testId}
      />
      <FieldMessages description={description} error={error} id={id} />
    </FieldRoot>
  );
}

export function LabeledNumberField({
  label,
  value,
  onValueChange,
  unit,
  min,
  max,
  step,
  placeholder,
  description,
  error,
  disabled,
  readOnly,
  id,
  orientation = "vertical",
  className,
  labelClassName,
  controlClassName,
  inputClassName,
  inputTitle,
  "data-testid": testId,
}: {
  label: ReactNode;
  value: number | null;
  onValueChange: (value: number | null) => void;
  unit?: ReactNode;
  min?: number;
  max?: number;
  step?: number;
  placeholder?: string;
  description?: ReactNode;
  error?: ReactNode;
  disabled?: boolean;
  readOnly?: boolean;
  id?: string;
  orientation?: "vertical" | "horizontal";
  className?: string;
  labelClassName?: string;
  controlClassName?: string;
  inputClassName?: string;
  inputTitle?: string;
  "data-testid"?: string;
}) {
  return (
    <FieldRoot
      orientation={orientation}
      className={className ?? "ms-field flex flex-col gap-1"}
      invalid={Boolean(error)}
    >
      <FieldLabel htmlFor={id} className={labelClassName}>
        {label}
        {unit != null ? <span className="sr-only"> ({unit})</span> : null}
      </FieldLabel>
      <NumberField
        value={value}
        onValueChange={(next) => onValueChange(typeof next === "number" && Number.isFinite(next) ? next : null)}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        readOnly={readOnly}
        className={controlClassName ?? "w-full"}
      >
        <NumberFieldGroup
          showSteppers={unit != null ? false : undefined}
          className={
            unit != null
              ? "w-full items-center gap-1 pr-2.5 focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50"
              : "w-full"
          }
        >
          <NumberFieldInput
            id={id}
            placeholder={placeholder}
            title={inputTitle}
            aria-invalid={Boolean(error)}
            aria-describedby={error && id ? `${id}-error` : undefined}
            className={`w-full min-w-0 flex-1 ${unit != null ? "border-0 shadow-none pr-0 focus-visible:!ring-0 focus-visible:border-transparent" : ""} ${inputClassName ?? ""}`}
            data-testid={testId}
          />
          {unit != null ? (
            <span aria-hidden="true" className="shrink-0 select-none text-xs text-muted-foreground">
              {unit}
            </span>
          ) : null}
        </NumberFieldGroup>
      </NumberField>
      <FieldMessages description={description} error={error} id={id} />
    </FieldRoot>
  );
}

export function SliderNumberField({
  label,
  value,
  min,
  max,
  step,
  unit,
  description,
  disabled = false,
  onValueChange,
  className,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  description?: ReactNode;
  disabled?: boolean;
  onValueChange: (value: number) => void;
  className?: string;
}) {
  const safeValue = Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));
  const ariaLabel = unit ? `${label} (${unit})` : label;
  return (
    <FieldRoot orientation="vertical" className={className ?? "ms-field flex flex-col gap-1"}>
      <FieldLabel>{label}</FieldLabel>
      <div className="flex min-w-0 items-center gap-3">
        <Slider
          className="min-w-0 flex-1"
          value={[safeValue]}
          min={min}
          max={max}
          step={step}
          disabled={disabled}
          aria-label={ariaLabel}
          onValueChange={(next) => {
            const value = typeof next === "number" ? next : next[0];
            if (typeof value === "number") onValueChange(value);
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
          value={safeValue}
          min={min}
          max={max}
          step={step}
          disabled={disabled}
          className="w-22 shrink-0"
          onValueChange={(next) => {
            if (typeof next === "number" && Number.isFinite(next)) onValueChange(next);
          }}
        >
          <NumberFieldGroup showSteppers={false}>
            <NumberFieldInput aria-label={ariaLabel} className="w-full" />
            <span aria-hidden="true" className="shrink-0 text-xs text-muted-foreground">
              {unit}
            </span>
          </NumberFieldGroup>
        </NumberField>
      </div>
      {description ? <FieldDescription>{description}</FieldDescription> : null}
    </FieldRoot>
  );
}
