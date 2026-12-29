import type { ReactNode, RefObject } from "react";
import type { ProjectedBuildingBox } from "./mission-insights-flight-video-renderer";
import { formatDurationClock } from "@/shared/date-time";

export function MediaVideoSurface({
  previewRef,
  canvasRef,
  videoRef,
  videoSource,
  onVideoSeeked,
  onVideoEnded,
  selectedName,
  projectedBoxes,
  time,
  children,
}: {
  previewRef: RefObject<HTMLElement | null>;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  videoRef: RefObject<HTMLVideoElement | null>;
  videoSource: string | null;
  onVideoSeeked: (time: number) => void;
  onVideoEnded: () => void;
  selectedName: string;
  projectedBoxes: ProjectedBuildingBox[];
  time: number;
  children: ReactNode;
}) {
  return (
    <section
      ref={previewRef}
      className="flex w-full min-w-0 flex-col overflow-hidden rounded-(--radius) border border-border bg-card"
      aria-label={`${selectedName} video preview`}
    >
      <div className="relative mx-auto aspect-video w-full max-w-2xl min-w-0 border-x border-border bg-muted">
        {videoSource ? (
          <video
            ref={videoRef}
            src={videoSource}
            preload="auto"
            playsInline
            aria-label={`${selectedName} camera playback at ${formatDurationClock(time)}`}
            className="size-full object-cover"
            onSeeked={(event) => onVideoSeeked(event.currentTarget.currentTime)}
            onEnded={onVideoEnded}
          />
        ) : (
          <canvas
            ref={canvasRef}
            role="img"
            aria-label={`${selectedName} playback at ${formatDurationClock(time)}`}
            className="size-full"
          />
        )}
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          {projectedBoxes.map((box, index) => {
            const color = box.confidence >= 0.9 ? "#10b981" : box.confidence >= 0.8 ? "#facc15" : "#ef4444";
            return (
              <div
                key={`${box.label}-${index}`}
                className="absolute border-2"
                style={{
                  left: `${(box.x / 960) * 100}%`,
                  top: `${(box.y / 540) * 100}%`,
                  width: `${(box.width / 960) * 100}%`,
                  height: `${(box.height / 540) * 100}%`,
                  borderColor: color,
                  backgroundColor: `${color}20`,
                }}
              >
                <span
                  className="absolute whitespace-nowrap px-2 py-1 font-mono text-[11px] font-semibold leading-none"
                  style={{
                    top: box.y > 26 ? -24 : 0,
                    left: box.x + 116 > 960 ? "auto" : 0,
                    right: box.x + 116 > 960 ? 0 : "auto",
                    backgroundColor: color,
                    color: "#07150f",
                  }}
                >
                  {box.label} · {box.confidence.toFixed(2)}
                </span>
              </div>
            );
          })}
        </div>
      </div>
      {children}
    </section>
  );
}
