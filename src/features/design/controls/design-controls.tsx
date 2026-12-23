/* Leaf controls for mission design and map interaction. Keep state transitions in the route shell. */

import { SkyTooltip } from "@/ui/components/sky-tooltip";
import { useState } from "react";
import { Toggle } from "skytrack-ui/toggle";
import { ToolbarButton } from "skytrack-ui/toolbar";
import {
  Tooltip,
  TooltipArrow,
  TooltipPopup,
  TooltipPortal,
  TooltipPositioner,
  TooltipProvider,
  TooltipTrigger,
} from "skytrack-ui/tooltip";

/* Toolbar-backed button with styled tooltip and native disabled semantics. */
export function ToolButton({
  label,
  hint,
  active,
  disabled,
  onClick,
  children,
  testid,
}: {
  label: string;
  hint?: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
  testid?: string;
}) {
  const fullLabel = hint ? `${label} — ${hint}` : label;
  if (disabled) {
    return (
      <SkyTooltip>
        <ToolbarButton
          type="button"
          render={<Toggle variant="brand" pressed={active} />}
          size="icon"
          aria-label={fullLabel}
          data-testid={testid}
          onClick={onClick}
          disabled
        >
          {children}
        </ToolbarButton>
      </SkyTooltip>
    );
  }
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger
          render={
            <ToolbarButton
              type="button"
              render={<Toggle variant="brand" pressed={active} />}
              size="icon"
              aria-label={fullLabel}
              data-testid={testid}
              onClick={onClick}
            />
          }
        >
          {children}
        </TooltipTrigger>
        <TooltipPortal>
          <TooltipPositioner side="right" sideOffset={8}>
            <TooltipPopup>
              <TooltipArrow />
              {label}
              {hint ? ` — ${hint}` : ""}
            </TooltipPopup>
          </TooltipPositioner>
        </TooltipPortal>
      </Tooltip>
    </TooltipProvider>
  );
}

export function DraftAxisInput({
  label,
  axis,
  value,
  min,
  max,
  precision,
  onChange,
}: {
  label: string;
  axis: "X" | "Y" | "Z";
  value: number;
  min: number;
  max: number;
  precision: number;
  onChange: (v: number) => void;
}) {
  const [text, setText] = useState<string | null>(null);
  const [syncedValue, setSyncedValue] = useState(value);
  if (syncedValue !== value) {
    setSyncedValue(value);
    setText(null);
  }

  const display = text ?? String(Number(value.toFixed(precision === 0.1 ? 1 : 2)));

  const normalize = (val: number): number => {
    const clamped = Math.min(max, Math.max(min, val));
    if (precision === 0.1) {
      return Math.round(clamped * 10) / 10;
    }
    return Math.round(clamped * 100) / 100;
  };

  const commit = (rawText: string | null) => {
    setText(null);
    if (rawText === null || rawText.trim() === "") {
      return;
    }
    const num = Number(rawText);
    if (!Number.isFinite(num)) {
      return;
    }
    const nextVal = normalize(num);
    onChange(nextVal);
  };

  return (
    <label className="ms-axis-compact flex flex-1 items-baseline gap-1 min-w-0">
      <span
        className="ms-axis grow-0 shrink-0 basis-3 whitespace-nowrap text-[0.6875rem] tracking-wider text-muted-foreground/75"
        aria-hidden="true"
      >
        {axis}
      </span>
      <input
        type="number"
        inputMode="decimal"
        className=" flex-[1_1_0%] w-0 min-w-0 h-8 box-border px-0 text-sm [font-variant-numeric:tabular-nums] text-foreground bg-transparent border-0 rounded-(--radius) focus-visible:bg-background focus-visible:px-2 focus-visible:outline-2 focus-visible:outline-(--primary) focus-visible:outline-offset-1 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        aria-label={label}
        value={display}
        min={min}
        max={Number.isFinite(max) ? max : undefined}
        step={precision}
        onChange={(event) => {
          const raw = event.target.value;
          setText(raw);
          if (raw.trim() !== "") {
            const num = Number(raw);
            if (Number.isFinite(num) && num >= min && num <= max) {
              const normalized = normalize(num);
              onChange(normalized);
            }
          }
        }}
        onBlur={(event) => {
          commit(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            event.stopPropagation();
            commit(event.currentTarget.value);
            event.currentTarget.blur();
          } else if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            setText(null);
            event.currentTarget.blur();
          }
        }}
      />
    </label>
  );
}
