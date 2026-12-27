import { type CSSProperties, useEffect, useRef, useState } from "react";
import { clampSnapRuler, RULER_MAX, RULER_MIN, RULER_STEP } from "./drawing-altitude-utils";
import {
  distanceFromDisplay,
  distanceToDisplay,
  distanceUnit,
  formatDistance,
  useMeasurementSystem,
} from "@/shared/measurement-units";

const MAJOR_INTERVALS = [10, 25, 50, 100, 200],
  FALLBACK_TRACK_HEIGHT = 600;
const TRACK_INSET_PX = 16;

export function DrawingAltitudeRuler({
  value,
  onCommit,
  onAnnounce,
  min = RULER_MIN,
  snapStep = RULER_STEP,
  clampValue = clampSnapRuler,
}: {
  value: number;
  onCommit: (v: number) => void;
  onAnnounce: (text: string) => void;
  min?: number;
  snapStep?: number;
  clampValue?: (v: number) => number;
}) {
  const unitSystem = useMeasurementSystem();
  const unit = distanceUnit(unitSystem);
  const displayStep = unitSystem === "imperial" ? 1 : snapStep;
  const [text, setText] = useState<string | null>(null);
  const [trackHeight, setTrackHeight] = useState(FALLBACK_TRACK_HEIGHT);
  const trackRef = useRef<HTMLDivElement>(null);
  const displayMin = distanceToDisplay(min, unitSystem);
  const displayMax = distanceToDisplay(RULER_MAX, unitSystem);
  const displayRange = displayMax - displayMin;
  const displayValue = distanceToDisplay(value, unitSystem);
  const shown = text ?? displayValue.toFixed(1);
  const pct = Math.min(100, Math.max(0, ((value - min) / (RULER_MAX - min)) * 100));
  const majorInterval = MAJOR_INTERVALS.find((interval) => (trackHeight * interval) / displayRange >= 44) ?? 200;
  const majorSpacing = (trackHeight * majorInterval) / displayRange;
  const showLabels = majorSpacing >= 44;
  const firstMajor = Math.ceil(displayMin / majorInterval) * majorInterval;
  const majorTicks = Array.from(
    { length: Math.max(0, Math.floor((displayMax - firstMajor) / majorInterval) + 1) },
    (_, index) => firstMajor + index * majorInterval,
  );
  const tickElements = majorTicks.map((tick) => {
    const position = ((distanceFromDisplay(tick, unitSystem) - min) / (RULER_MAX - min)) * 100;
    return (
      <div
        key={tick}
        className="absolute left-0 right-0 flex translate-y-1/2 items-center justify-end"
        style={{ bottom: `${position}%` }}
      >
        {showLabels && (
          <span className="px-1 py-0.5 [writing-mode:vertical-rl] rotate-180 [font-variant-numeric:tabular-nums] text-[10px] leading-none text-muted-foreground/70">
            {tick}
          </span>
        )}
        <span className="h-px w-2 shrink-0 bg-border" />
      </div>
    );
  });
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const measure = () =>
      setTrackHeight(Math.max(1, (track.clientHeight || FALLBACK_TRACK_HEIGHT) - TRACK_INSET_PX * 2));
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    return () => observer.disconnect();
  }, []);
  const valueFromClientY = (clientY: number): number | null => {
    const track = trackRef.current;
    if (!track) return null;
    const rect = track.getBoundingClientRect();
    if (rect.height <= 0) return null;
    const usableHeight = Math.max(1, rect.height - TRACK_INSET_PX * 2);
    const t = Math.min(1, Math.max(0, 1 - (clientY - rect.top - TRACK_INSET_PX) / usableHeight));
    return clampValue(t * (RULER_MAX - min) + min);
  };

  const commitText = (raw: string | null) => {
    if (raw === null) return;
    const parsed = Number(raw.trim());
    if (raw.trim() === "" || !Number.isFinite(parsed)) return setText(null);
    onCommit(clampValue(distanceFromDisplay(parsed, unitSystem)));
    setText(null);
  };

  const stepCommit = (delta: number) => {
    const anchorDisplay = text !== null && text.trim() !== "" ? Number(text) : displayValue;
    const next = clampValue(
      distanceFromDisplay((Number.isFinite(anchorDisplay) ? anchorDisplay : displayValue) + delta, unitSystem),
    );
    onCommit(next);
    return distanceToDisplay(next, unitSystem);
  };

  const onTrackPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    try {
      trackRef.current?.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    const next = valueFromClientY(e.clientY);
    if (next !== null) onCommit(next);
  };

  const onTrackPointerMove = (e: React.PointerEvent) => {
    if ((e.buttons & 1) === 0) return;
    const next = valueFromClientY(e.clientY);
    if (next !== null) onCommit(next);
  };

  const onKnobKeyDown = (e: React.KeyboardEvent) => {
    let next: number | null = null;
    if (e.key === "ArrowUp" || e.key === "ArrowRight")
      next = clampValue(distanceFromDisplay(displayValue + displayStep, unitSystem));
    else if (e.key === "ArrowDown" || e.key === "ArrowLeft")
      next = clampValue(distanceFromDisplay(displayValue - displayStep, unitSystem));
    else if (e.key === "Home") next = min;
    else if (e.key === "End") next = RULER_MAX;
    else if (e.key === "PageUp") next = clampValue(distanceFromDisplay(displayValue + 5, unitSystem));
    else if (e.key === "PageDown") next = clampValue(distanceFromDisplay(displayValue - 5, unitSystem));
    if (next === null) return;
    e.preventDefault();
    onCommit(next);
    onAnnounce(`Drawing altitude ${formatDistance(next, unitSystem)}. Future geometry only.`);
  };

  const onInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    switch (e.key) {
      case "Enter":
        e.preventDefault();
        commitText(text);
        break;
      case "Escape":
        e.preventDefault();
        e.stopPropagation();
        setText(null);
        break;
      case "ArrowUp":
        e.preventDefault();
        setText(stepCommit(displayStep).toFixed(1));
        break;
      case "ArrowDown":
        e.preventDefault();
        setText(stepCommit(-displayStep).toFixed(1));
        break;
    }
  };

  return (
    <div
      className="absolute right-0 top-0 bottom-0 z-100 pointer-events-none flex w-28 flex-col items-stretch min-h-0"
      role="group"
      aria-label={`Drawing altitude in ${unit}, ${displayMin} to ${displayMax} in ${displayStep} ${unit} steps`}
    >
      <div className="relative flex-[1_1_auto] flex w-full flex-row items-stretch min-h-0" data-testid="ms-alt-body">
        <div className="relative flex-1 min-w-0 min-h-0 pointer-events-none" data-testid="ms-alt-badge-slot">
          <div className="absolute inset-x-0 top-4 bottom-4 pointer-events-none">
            <div
              className="absolute left-0 right-2 pointer-events-auto translate-y-1/2 flex items-baseline gap-0.75 py-0.75 px-1.5 bg-background border border-border rounded-(--radius) after:content-[''] after:absolute after:-right-[5px] after:top-1/2 after:-translate-y-1/2 after:h-2 after:w-2 after:rotate-45 after:border-t after:border-r after:border-border after:bg-background focus-within:outline-2 focus-within:outline-(--primary) focus-within:outline-offset-1"
              style={{ bottom: `${pct}%` }}
              data-testid="ms-alt-badge"
            >
              <input
                className="flex-[1_1_0%] w-0 min-w-0 bg-transparent [border:0] p-0 text-foreground text-xs font-bold text-right [font-variant-numeric:tabular-nums] focus:[outline:none]"
                data-testid="ms-alt-ruler-input"
                value={shown}
                inputMode="decimal"
                autoComplete="off"
                spellCheck={false}
                aria-label={`Drawing altitude in ${unit}`}
                onFocus={(e) => {
                  setText(displayValue.toFixed(1));
                  e.target.select();
                }}
                onChange={(e) => setText(e.target.value)}
                onBlur={() => commitText(text)}
                onKeyDown={onInputKeyDown}
              />
              <span
                className="shrink-0 text-[11px] font-semibold text-muted-foreground"
                aria-hidden="true"
                data-testid="ms-alt-unit"
              >
                {unit}
              </span>
            </div>
          </div>
        </div>
        <div
          ref={trackRef}
          className="relative grow-0 shrink-0 w-9 min-h-16 pointer-events-auto cursor-ns-resize touch-none bg-background"
          data-testid="ms-alt-ruler-track"
          style={
            {
              "--ms-alt-percent": `${pct}%`,
              "--ms-alt-gradient-height": `min(40px, ${pct}%)`,
            } as CSSProperties
          }
          onPointerDown={onTrackPointerDown}
          onPointerMove={onTrackPointerMove}
        >
          <div className="absolute inset-x-0 top-4 bottom-4 pointer-events-none">
            <div
              className="absolute bottom-(--ms-alt-percent) left-0 right-0 h-(--ms-alt-gradient-height,7.5rem) transform-[translateY(100%)] bg-[linear-gradient(to_bottom,color-mix(in_srgb,var(--primary)_24%,transparent),transparent)] pointer-events-none"
              aria-hidden="true"
              data-testid="ms-alt-gradient"
            />
            <div className="absolute inset-0" aria-hidden="true" data-testid="ms-alt-ticks">
              {tickElements}
            </div>
            <div
              className="absolute bottom-(--ms-alt-percent) left-0 right-0 h-0.5 translate-y-1/2 bg-(--primary) z-2 pointer-events-none"
              aria-hidden="true"
              data-testid="ms-alt-active-line"
            />
            <div
              className="absolute bottom-(--ms-alt-percent) left-1/2 -translate-x-1/2 translate-y-1/2 w-4.5 h-4.5 rounded-full bg-background border-[2px] border-(--primary) cursor-grab z-2 active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-(--primary) focus-visible:outline-offset-2 pointer-events-auto"
              data-testid="ms-alt-ruler-knob"
              role="slider"
              tabIndex={0}
              aria-label={`Drawing altitude in ${unit}, ${displayMin} to ${displayMax} in ${displayStep} ${unit} steps`}
              aria-valuemin={displayMin}
              aria-valuemax={displayMax}
              aria-valuenow={displayValue}
              aria-valuetext={`${displayValue.toFixed(1)} ${unit}`}
              aria-orientation="vertical"
              onKeyDown={onKnobKeyDown}
            />
          </div>
        </div>
      </div>
      <span className="hidden" aria-hidden="true" data-testid="ms-alt-hint">
        ALT
      </span>
    </div>
  );
}
