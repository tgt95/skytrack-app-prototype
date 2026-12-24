/* Compact numeric text draft for sequence metadata (target speed).
   Keeps the stateful external-value sync used by the previous
   `sequence-controls.tsx` implementation. */

import { useLayoutEffect, useRef, useState } from "react";
import { NumberField, NumberFieldInput } from "skytrack-ui/number-field";

export function CompactAxisField({
  label,
  short,
  suffix,
  value,
  min,
  max,
  step,
  inputSize = "xs",
  inputWidth = "flex",
  className,
  inputClassName,
  underlineOnHover = true,
  disabled = false,
  onChange,
}: {
  label: string;
  short: string;
  suffix?: string;
  value: number;
  min: number;
  max: number;
  step: number;
  inputSize?: "compact" | "xs";
  inputWidth?: "flex" | "fixed" | "content";
  className?: string;
  inputClassName?: string;
  underlineOnHover?: boolean;
  disabled?: boolean;
  onChange: (v: number) => void;
}) {
  const [text, setText] = useState<string | null>(null);
  const [isFocused, setIsFocused] = useState(false);
  const suffixRef = useRef<HTMLSpanElement>(null);
  const [suffixWidth, setSuffixWidth] = useState(0);
  // Render-phase sync: an external value change (undo, reorder, reset) drops
  // any in-progress text so the field never shows a stale edit.
  const [syncedValue, setSyncedValue] = useState(value);
  if (syncedValue !== value) {
    setSyncedValue(value);
    setText(null);
  }
  const display = text ?? String(value);
  useLayoutEffect(() => {
    setSuffixWidth(suffixRef.current?.getBoundingClientRect().width ?? 0);
  }, [suffix]);
  const commit = (v: number) => {
    if (Number.isFinite(v)) onChange(Math.min(max, Math.max(min, v)));
  };
  return (
    <label className={["ms-axis-compact flex items-baseline gap-1 min-w-0", className].filter(Boolean).join(" ")}>
      {short ? (
        <span
          className="ms-axis grow-0 shrink-0 basis-3 whitespace-nowrap text-[0.6875rem] tracking-wider text-muted-foreground/75 flex-[0_0_auto]"
          aria-hidden="true"
        >
          {short}
        </span>
      ) : null}
      <span className={underlineOnHover ? "group/inline-edit relative inline-flex" : "contents"}>
        <NumberField
          disabled={disabled}
          value={value}
          min={min}
          max={max}
          step={step}
          className={`relative min-w-0 gap-0 ${underlineOnHover || inputWidth === "content" ? "w-fit shrink-0 flex-none" : inputWidth === "fixed" ? "w-16 shrink-0 flex-none" : "basis-16 flex-[1_1_auto]"}`}
          onValueChange={(next) => {
            if (typeof next === "number" && Number.isFinite(next)) {
              setText(String(next));
              commit(next);
            }
          }}
          data-testid="ms-axis-number-field"
        >
          <NumberFieldInput
            disabled={disabled}
            className={`${underlineOnHover || inputWidth === "content" ? "w-auto" : "w-full"} min-w-0 px-0 border-0 not-[focus-visible]:bg-transparent focus-visible:px-2 transition-all ${inputClassName ?? ""}`}
            style={
              underlineOnHover || inputWidth === "content"
                ? {
                    width: suffix
                      ? `calc(${Math.max(display.length, 1) + 0.5 + (underlineOnHover && isFocused ? 4 : 0)}ch + ${suffixWidth}px)`
                      : `${Math.max(display.length, 1) + 0.5 + (underlineOnHover && isFocused ? 4 : 0)}ch`,
                    ...(suffix && isFocused ? { paddingRight: `calc(${suffixWidth}px + 0.5rem)` } : {}),
                  }
                : undefined
            }
            size={inputSize}
            aria-label={label}
            value={display}
            onFocus={() => setIsFocused(true)}
            onChange={(event) => {
              setText(event.target.value);
              commit(Number.parseFloat(event.currentTarget.value));
            }}
            onBlur={(event) => {
              setIsFocused(false);
              setText(null);
              const v = Number.parseFloat(event.currentTarget.value);
              if (Number.isFinite(v)) {
                const clamped = Math.min(max, Math.max(min, v));
                if (clamped !== value) onChange(clamped);
              }
            }}
          />
          {suffix ? (
            <span
              ref={suffixRef}
              className={`pointer-events-none absolute ${isFocused ? "right-2" : "right-0"} top-1/2 -translate-y-1/2 text-xs text-muted-foreground`}
              aria-hidden="true"
            >
              {suffix}
            </span>
          ) : null}
          {underlineOnHover && !disabled && !isFocused ? (
            <span
              className="pointer-events-none absolute left-0 bottom-0.5 border-b border-border-strong/90 transition-colors group-hover/inline-edit:border-primary group-hover/inline-edit:border-opacity-100"
              style={{
                width: suffix
                  ? `calc(${Math.max(display.length, 1) + 0.5}ch + ${suffixWidth}px)`
                  : `${Math.max(display.length, 1) + 0.5}ch`,
              }}
              aria-hidden="true"
            />
          ) : null}
        </NumberField>
      </span>
    </label>
  );
}
