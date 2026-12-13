import { useEffect, useMemo, useRef, useState } from "react";
import { LaptopIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { Alert, AlertDescription } from "skytrack-ui/alert";
import { FieldRoot } from "skytrack-ui/field";
import { Switch, SwitchThumb } from "skytrack-ui/switch";
import type { MissionInsightsReportTab } from "@/shared/mission-report-url";
import type { InsightMedia, JsonRecord } from "./mission-insights-report-data";
import { asRecord, numberValue, textValue } from "./mission-insights-report-data";
import { coordinatePairs } from "./mission-insights-report-flight-path";
import { SurveyContactSheetFrame } from "./mission-insights-report-shared";
import {
  buildCaptureEvents,
  buildCapturePlaybackFrames,
  buildDetectionEvents,
  buildFlightPlaybackFrames,
  buildTimelineEvents,
  groupTimelineEvents,
  type VideoPlaybackFrame,
} from "./mission-insights-report-media-playback";
import { MediaVideoSurface } from "./mission-insights-report-media-video-surface";
import { MediaVideoTimeline } from "./mission-insights-report-media-video-timeline";

function VideoPreview({
  selected,
  media,
  report,
}: {
  selected: InsightMedia;
  media: InsightMedia[];
  report: JsonRecord;
}) {
  const duration = Math.max(selected.durationSeconds ?? 60, 1);
  const metadata = asRecord(selected.artifact.metadata);
  const start = numberValue(metadata.start_time_s);
  const end = start === null ? null : start + duration;
  const captureImages = useMemo(
    () => media.filter((item) => item.kind === "image" && item.captureTime !== null),
    [media],
  );
  const captureEvents = useMemo(
    () => buildCaptureEvents(captureImages, start, duration),
    [captureImages, duration, start],
  );
  const flightPlaybackFrames = useMemo<VideoPlaybackFrame[]>(
    () => buildFlightPlaybackFrames(report, start, duration),
    [duration, report.flight_path, report.waypoints, start],
  );
  const capturePlaybackFrames = useMemo(() => buildCapturePlaybackFrames(captureEvents), [captureEvents]);
  const playbackFrames = flightPlaybackFrames.length > 1 ? flightPlaybackFrames : capturePlaybackFrames;
  const detectionEvents = buildDetectionEvents(report, captureImages, start, end);
  const events = buildTimelineEvents(captureEvents, detectionEvents, duration);
  const [timelineWidth, setTimelineWidth] = useState(0);
  const timelineRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const timeline = timelineRef.current;
    if (!timeline) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      setTimelineWidth(entry.contentRect.width);
    });
    observer.observe(timeline);
    return () => observer.disconnect();
  }, []);
  const timelineGroups = groupTimelineEvents(events, duration, timelineWidth);
  const detectionAreaCount = detectionEvents.reduce((total, event) => total + event.count, 0);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState("1");
  const [fullscreen, setFullscreen] = useState(false);
  const [frameRevision, setFrameRevision] = useState(0);
  const previewRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const timeRef = useRef(0);
  const playbackImagesRef = useRef(new Map<string, HTMLImageElement>());
  const canPlay = playbackFrames.length > 1;

  useEffect(() => {
    let active = true;
    playbackImagesRef.current.clear();
    playbackFrames.forEach((frame) => {
      const image = new Image();
      image.onload = () => {
        playbackImagesRef.current.set(frame.id, image);
        if (active) setFrameRevision((revision) => revision + 1);
      };
      image.src = frame.imageUrl;
    });
    return () => {
      active = false;
    };
  }, [playbackFrames]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    const width = 1280;
    const height = 720;
    canvas.width = width;
    canvas.height = height;
    context.fillStyle = "#111111";
    context.fillRect(0, 0, width, height);
    const loadedFrames = playbackFrames.filter((frame) => playbackImagesRef.current.has(frame.id));
    if (!loadedFrames.length) return;

    let frameIndex = loadedFrames.findIndex((frame) => frame.offset > time);
    if (frameIndex < 0) frameIndex = loadedFrames.length;
    const current = loadedFrames[Math.max(0, frameIndex - 1)];
    if (!current) return;
    const next = loadedFrames[frameIndex];
    const interval = next ? Math.max(0.1, next.offset - current.offset) : 1;
    const fadeDuration = Math.min(1.2, Math.max(0.45, interval * 0.15));
    const transitionStart = next ? next.offset - fadeDuration : Infinity;
    const blend = next ? Math.max(0, Math.min(1, (time - transitionStart) / fadeDuration)) : 0;

    const drawFrame = (frame: VideoPlaybackFrame, opacity: number, progress: number) => {
      if (opacity <= 0) return;
      const image = playbackImagesRef.current.get(frame.id);
      if (!image) return;
      const baseScale = Math.min(width / image.naturalWidth, height / image.naturalHeight);
      const motion = 1.08 + 0.05 * Math.sin(time * 0.28 + progress * Math.PI * 0.5);
      const drawWidth = image.naturalWidth * baseScale * motion;
      const drawHeight = image.naturalHeight * baseScale * motion;
      const driftX = Math.sin(time * 0.22) * width * 0.025;
      const driftY = Math.cos(time * 0.22) * height * 0.016;
      context.globalAlpha = opacity;
      context.drawImage(
        image,
        (width - drawWidth) / 2 + driftX,
        (height - drawHeight) / 2 + driftY,
        drawWidth,
        drawHeight,
      );
      context.globalAlpha = 1;
    };

    const progress = Math.max(0, Math.min(1, (time - current.offset) / interval));
    drawFrame(current, 1 - blend, progress);
    if (next) drawFrame(next, blend, 0);
  }, [frameRevision, playbackFrames, time]);

  useEffect(() => {
    timeRef.current = 0;
    setTime(0);
    setPlaying(false);
  }, [selected.id]);

  useEffect(() => {
    if (!playing || !canPlay) return;
    let frame = 0;
    let previousTime = performance.now();
    const advance = (now: number) => {
      const elapsed = (now - previousTime) / 1000;
      previousTime = now;
      const nextTime = Math.min(duration, timeRef.current + elapsed * Number(speed));
      timeRef.current = nextTime;
      setTime(nextTime);
      if (nextTime >= duration) setPlaying(false);
      else frame = requestAnimationFrame(advance);
    };
    frame = requestAnimationFrame(advance);
    return () => cancelAnimationFrame(frame);
  }, [canPlay, duration, playing, speed]);

  useEffect(() => {
    const updateFullscreen = () => setFullscreen(document.fullscreenElement === previewRef.current);
    document.addEventListener("fullscreenchange", updateFullscreen);
    return () => document.removeEventListener("fullscreenchange", updateFullscreen);
  }, []);

  const seek = (nextTime: number) => {
    const clampedTime = Math.min(duration, Math.max(0, nextTime));
    timeRef.current = clampedTime;
    setTime(clampedTime);
  };

  return (
    <MediaVideoSurface
      previewRef={previewRef}
      canvasRef={canvasRef}
      selectedName={selected.name}
      playbackFrames={playbackFrames}
      time={time}
    >
      <MediaVideoTimeline
        time={time}
        duration={duration}
        playing={playing}
        setPlaying={setPlaying}
        speed={speed}
        setSpeed={setSpeed}
        fullscreen={fullscreen}
        previewRef={previewRef}
        canPlay={canPlay}
        seek={seek}
        timeRef={timeRef}
        events={events}
        captureEvents={captureEvents}
        detectionEvents={detectionEvents}
        detectionAreaCount={detectionAreaCount}
        timelineRef={timelineRef}
        timelineGroups={timelineGroups}
      />
    </MediaVideoSurface>
  );
}

export function MediaPreviewHeader({
  selected,
  overlayVisible,
  setOverlayVisible,
}: {
  selected: InsightMedia;
  overlayVisible: boolean;
  setOverlayVisible: (visible: boolean) => void;
}) {
  return (
    <header className="flex min-w-0 flex-row items-center justify-between gap-3 border-b border-border px-6 py-4">
      <div className="h6 min-w-0 w-full truncate">{selected.name}</div>
      {selected.detectionCount > 0 && selected.kind === "image" ? (
        <FieldRoot className="w-auto shrink-0 flex-row items-center gap-2">
          Show detections
          <Switch checked={overlayVisible} onCheckedChange={setOverlayVisible} aria-label="Show detection overlay">
            <SwitchThumb />
          </Switch>
        </FieldRoot>
      ) : null}
    </header>
  );
}

export function MediaPreview({
  selected,
  media,
  report,
  overlayVisible,
  detectionObjects,
  failedInvocation,
  onNavigate,
}: {
  selected: InsightMedia;
  media: InsightMedia[];
  report: JsonRecord;
  overlayVisible: boolean;
  detectionObjects: JsonRecord[];
  failedInvocation: boolean;
  onNavigate: (tab: MissionInsightsReportTab) => void;
}) {
  return (
    <section className="flex min-w-0 flex-col gap-3" aria-label={`${selected.name} preview`}>
      {selected.imageUrl && selected.kind === "image" ? (
        <figure className="relative m-0 aspect-video min-w-0 w-full max-w-2xl mx-auto overflow-hidden rounded-(--radius) border border-border bg-muted">
          {selected.syntheticPreview && selected.previewFrameIndex !== undefined ? (
            <SurveyContactSheetFrame
              src={selected.imageUrl}
              frameIndex={selected.previewFrameIndex}
              alt={selected.previewAlt ?? `Generated survey preview ${selected.name}`}
              className="size-full"
            />
          ) : (
            <img
              src={selected.imageUrl}
              alt={`Selected drone image ${selected.name}`}
              className="size-full object-contain"
            />
          )}
          {!selected.syntheticPreview && overlayVisible && detectionObjects.length ? (
            <svg
              className="absolute inset-0 size-full"
              viewBox="0 0 1 1"
              preserveAspectRatio="none"
              role="img"
              aria-label={`${detectionObjects.length} detection regions`}
            >
              {detectionObjects.map((item, index) => {
                const polygon = coordinatePairs(item.polygon);
                if (polygon.length < 3) return null;
                const points = polygon.map(([x, y]) => `${x},${y}`).join(" ");
                return (
                  <polygon
                    key={`${item.class}-${index}`}
                    points={points}
                    fill="var(--warning)"
                    fillOpacity="0.16"
                    stroke="var(--warning)"
                    strokeWidth="0.004"
                    vectorEffect="non-scaling-stroke"
                  >
                    <title>
                      {textValue(item.class)} detection · {numberValue(item.confidence)?.toFixed(2) ?? "—"}
                    </title>
                  </polygon>
                );
              })}
            </svg>
          ) : null}
          <figcaption className={selected.syntheticPreview ? "m-0 p-2 text-muted-foreground" : "sr-only"}>
            {selected.syntheticPreview
              ? "Leeville survey preview"
              : `Capture, ${selected.width ?? "—"} by ${selected.height ?? "—"} pixels.`}
          </figcaption>
        </figure>
      ) : selected.imageUrl && selected.kind === "video" ? (
        <figure className="m-0 flex min-w-0 flex-col gap-3">
          <VideoPreview selected={selected} media={media} report={report} />
          {asRecord(selected.artifact.metadata).truncated ? (
            <Alert variant="warning">
              <AlertDescription>Recording is truncated.</AlertDescription>
            </Alert>
          ) : null}
        </figure>
      ) : (
        <Alert variant={selected.availability === "missing" ? "destructive" : "warning"} role="status">
          {selected.availability === "remote_only" ? (
            <LaptopIcon className="size-5 shrink-0" aria-hidden="true" />
          ) : (
            <WarningCircleIcon className="size-5 shrink-0" aria-hidden="true" />
          )}
          <AlertDescription>
            {selected.availability === "remote_only"
              ? "Stored on the Mission Computer."
              : selected.availability === "missing"
                ? "File not written."
                : "No local preview is available for this media record."}
          </AlertDescription>
        </Alert>
      )}
      {failedInvocation ? (
        <Alert variant="destructive" role="status">
          <WarningCircleIcon className="size-5 shrink-0" aria-hidden="true" />
          <AlertDescription>
            Model invocation failed for this capture.{" "}
            <button
              type="button"
              className="cursor-pointer text-primary underline hover:text-primary/80"
              onClick={() => onNavigate("ai-models")}
            >
              Review AI Models
            </button>
          </AlertDescription>
        </Alert>
      ) : null}
    </section>
  );
}
