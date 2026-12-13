import type { ReactNode, RefObject } from "react";
import type { VideoPlaybackFrame } from "./mission-insights-report-media-playback";
import { formatDurationClock } from "@/shared/date-time";

export function MediaVideoSurface({
  previewRef,
  canvasRef,
  selectedName,
  playbackFrames,
  time,
  children,
}: {
  previewRef: RefObject<HTMLElement | null>;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  selectedName: string;
  playbackFrames: VideoPlaybackFrame[];
  time: number;
  children: ReactNode;
}) {
  return (
    <section
      ref={previewRef}
      className="flex w-full min-w-0 flex-col overflow-hidden rounded-(--radius) border border-border bg-card"
      aria-label={`${selectedName} video preview`}
    >
      <div className="mx-auto aspect-video w-full max-w-2xl min-w-0 border-x border-border bg-muted">
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={`${selectedName} playback showing ${playbackFrames.filter((frame) => frame.offset <= time).at(-1)?.name ?? playbackFrames[0]?.name ?? "preview frame"} at ${formatDurationClock(time)}`}
          className="size-full"
        />
      </div>
      {children}
    </section>
  );
}
