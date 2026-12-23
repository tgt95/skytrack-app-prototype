/* compass-dial.tsx — circular DJI-style compass dial for 3D orientation.
   Drag horizontally to orbit azimuth; click (or press Enter/Space) to face North. */

import {
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useRef,
} from "react";

const DIAL_SIZE = 64;
const RIM_RADIUS_OFFSET = DIAL_SIZE / 2 - 7;
const DRAG_THRESHOLD_SQ = 16;

const RIM_CARDINALS = [
  { label: "N", angle: 0 },
  { label: "E", angle: 90 },
  { label: "S", angle: 180 },
  { label: "W", angle: 270 },
] as const;

const HEADING_CARDINALS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"] as const;

export interface CompassDialProps {
  /** Heading in radians (0 = North/+Y, clockwise). */
  heading: number;
  interactive: boolean;
  /** Read-only display mode (full opacity, non-interactive) for telemetry heading readouts. */
  readOnly?: boolean;
  ariaLabel?: string;
  testId?: string;
  onOrbitBy?: (dx: number, dy: number) => void;
  onOrbitEnd?: () => void;
  onResetNorth?: () => void;
  className?: string;
}

export function CompassDial({
  heading,
  interactive,
  readOnly = false,
  ariaLabel,
  testId,
  onOrbitBy,
  onOrbitEnd,
  onResetNorth,
  className,
}: CompassDialProps) {
  const isInteractive = interactive && !readOnly;
  const viewportRef = useRef<HTMLDivElement>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const pointerDownRef = useRef<{ x: number; y: number } | null>(null);
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);
  const isDraggingRef = useRef(false);
  const lastDragEndAtRef = useRef(-Infinity);
  const callbacksRef = useRef({ onOrbitBy, onOrbitEnd, onResetNorth });

  useEffect(() => {
    callbacksRef.current = { onOrbitBy, onOrbitEnd, onResetNorth };
  }, [onOrbitBy, onOrbitEnd, onResetNorth]);

  const endDrag = useCallback(() => {
    const pointerId = activePointerIdRef.current;
    activePointerIdRef.current = null;
    pointerDownRef.current = null;
    lastPointerRef.current = null;
    try {
      if (pointerId !== null && viewportRef.current?.hasPointerCapture(pointerId)) {
        viewportRef.current.releasePointerCapture(pointerId);
      }
    } catch {
      /* ignore */
    }
    if (isDraggingRef.current) {
      isDraggingRef.current = false;
      lastDragEndAtRef.current = performance.now();
      callbacksRef.current.onOrbitEnd?.();
    }
  }, []);

  useEffect(() => {
    if (!isInteractive) endDrag();
  }, [isInteractive, endDrag]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") endDrag();
    };
    window.addEventListener("blur", endDrag);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("blur", endDrag);
      window.removeEventListener("keydown", handleKeyDown);
      endDrag();
    };
  }, [endDrag]);

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.stopPropagation();
    if (!isInteractive || event.button !== 0 || !event.isPrimary || activePointerIdRef.current !== null) return;
    activePointerIdRef.current = event.pointerId;
    pointerDownRef.current = { x: event.clientX, y: event.clientY };
    lastPointerRef.current = pointerDownRef.current;
    isDraggingRef.current = false;
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (
      !isInteractive ||
      activePointerIdRef.current !== event.pointerId ||
      !lastPointerRef.current ||
      !pointerDownRef.current
    ) {
      return;
    }
    const dx = event.clientX - lastPointerRef.current.x;
    if (!isDraggingRef.current) {
      const totalDx = event.clientX - pointerDownRef.current.x;
      const totalDy = event.clientY - pointerDownRef.current.y;
      if (totalDx * totalDx + totalDy * totalDy < DRAG_THRESHOLD_SQ) return;
      isDraggingRef.current = true;
      try {
        viewportRef.current?.setPointerCapture(event.pointerId);
      } catch {
        /* ignore */
      }
    }
    lastPointerRef.current = { x: event.clientX, y: event.clientY };
    callbacksRef.current.onOrbitBy?.(dx, 0);
  };

  const handlePointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current === event.pointerId) endDrag();
  };

  const handleClick = () => {
    if (!isInteractive || isDraggingRef.current || performance.now() - lastDragEndAtRef.current < 350) return;
    callbacksRef.current.onResetNorth?.();
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (!isInteractive || (event.key !== "Enter" && event.key !== " ")) return;
    event.preventDefault();
    callbacksRef.current.onResetNorth?.();
  };

  const bearingDeg = ((((heading * 180) / Math.PI) % 360) + 360) % 360;
  const roundedDeg = Math.round(bearingDeg) % 360;
  const formattedDeg = String(roundedDeg).padStart(3, "0");
  const headingCardinal = HEADING_CARDINALS[Math.round(bearingDeg / 45) % 8] ?? "N";

  const dialFace = (
    <>
      <div className="pointer-events-none absolute inset-0" style={{ transform: `rotate(${-bearingDeg}deg)` }}>
        {RIM_CARDINALS.map(({ label, angle }) => (
          <span
            key={label}
            className="absolute left-1/2 top-1/2 text-[9px] font-bold leading-none text-foreground/75"
            style={{
              transform: `translate(-50%, -50%) rotate(${angle}deg) translateY(-${RIM_RADIUS_OFFSET}px)`,
            }}
          >
            {label}
          </span>
        ))}
      </div>
      <span className="pointer-events-none absolute inset-3 flex flex-col items-center justify-center rounded-full bg-card-nested pt-1.5 border border-border">
        <span
          aria-hidden="true"
          className="absolute left-1/2 top-[3px] h-0 w-0 -translate-x-1/2 border-x-[3.5px] border-b-[5px] border-x-transparent border-b-[#ff3b30]"
        />
        <span className="text-xs font-bold leading-none text-foreground">{headingCardinal}</span>
        <span className="mt-0.5 text-[10px] font-medium leading-none text-foreground/80 tabular-nums translate-x-0.5">
          {formattedDeg}°
        </span>
      </span>
    </>
  );

  if (readOnly) {
    return (
      <div
        role="img"
        aria-label={ariaLabel ?? `Drone heading ${formattedDeg}° ${headingCardinal}`}
        title={ariaLabel ?? `Heading: ${formattedDeg}° ${headingCardinal}`}
        data-testid={testId ?? "world-compass-dial"}
        className={["select-none pointer-events-none", className ?? ""].filter(Boolean).join(" ")}
      >
        <div className="relative size-16 rounded-full border border-border bg-card shadow-sm">{dialFace}</div>
      </div>
    );
  }

  return (
    <div
      aria-label={ariaLabel ?? "Compass"}
      data-testid={testId ?? "world-compass-dial"}
      className={[
        "select-none touch-none",
        isInteractive ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-35",
        className ?? "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div
        ref={viewportRef}
        role="button"
        tabIndex={isInteractive ? 0 : -1}
        aria-label="Drag to rotate view, click to face north"
        title="Drag to rotate view, click to face north"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onLostPointerCapture={handlePointerEnd}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
        className="relative size-16 cursor-grab rounded-full border border-border bg-card shadow-md transition-colors hover:border-primary/70 active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
      >
        {dialFace}
      </div>
    </div>
  );
}
