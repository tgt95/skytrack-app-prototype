import { useEffect, useMemo, useRef, useState } from "react";
import type { InsightMedia, JsonRecord } from "./mission-insights-report-data";
import { asRecord, numberValue, textValue } from "./mission-insights-report-data";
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
import { projectBuildingDetections } from "./mission-insights-flight-video-renderer";

export function VideoPreview({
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
  const reportRunId = textValue(asRecord(report.run).run_id);
  const isLeevilleRun =
    reportRunId === "sim_leeville_pike_flight_2" &&
    textValue(report.report_id) === "rpt_m-local-mwgqzezc-101_simulated";
  const videoSource =
    selected.id === "art_leeville_recording_001" && isLeevilleRun
      ? `${import.meta.env.BASE_URL}demo-assets/leeville/flight-recording-001.mp4`
      : null;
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
  const projectedBoxes = useMemo(
    () => (videoSource ? projectBuildingDetections(report, time, start ?? 0) : []),
    [report, start, time, videoSource],
  );
  const previewRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const timeRef = useRef(0);
  const playbackImagesRef = useRef(new Map<string, HTMLImageElement>());
  const canPlay = Boolean(videoSource) || playbackFrames.length > 1;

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
    if (videoSource) return;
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
      const image = playbackImagesRef.current.get(frame.id);
      if (!image || opacity <= 0) return;
      const baseScale = Math.min(width / image.naturalWidth, height / image.naturalHeight);
      const motion = 1.08 + 0.05 * Math.sin(time * 0.28 + progress * Math.PI * 0.5);
      const drawWidth = image.naturalWidth * baseScale * motion;
      const drawHeight = image.naturalHeight * baseScale * motion;
      context.globalAlpha = opacity;
      context.drawImage(
        image,
        (width - drawWidth) / 2 + Math.sin(time * 0.22) * width * 0.025,
        (height - drawHeight) / 2 + Math.cos(time * 0.22) * height * 0.016,
        drawWidth,
        drawHeight,
      );
      context.globalAlpha = 1;
    };
    drawFrame(current, 1 - blend, 0);
    if (next) drawFrame(next, blend, 0);
  }, [frameRevision, playbackFrames, time, videoSource]);

  useEffect(() => {
    timeRef.current = 0;
    setTime(0);
    setPlaying(false);
  }, [selected.id]);

  useEffect(() => {
    if (!playing || !canPlay) return;
    if (videoSource) {
      void videoRef.current?.play().catch(() => setPlaying(false));
      return () => videoRef.current?.pause();
    }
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
  }, [canPlay, duration, playing, speed, videoSource]);

  useEffect(() => {
    if (videoRef.current && videoSource) videoRef.current.playbackRate = Number(speed);
  }, [speed, videoSource]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !videoSource || !playing) return;
    let frameId = 0;
    let active = true;
    const sync = (_now: number, metadata?: VideoFrameCallbackMetadata) => {
      if (!active) return;
      const nextTime = metadata?.mediaTime ?? video.currentTime;
      timeRef.current = nextTime;
      setTime(nextTime);
      if ("requestVideoFrameCallback" in video) {
        frameId = video.requestVideoFrameCallback(sync);
      } else {
        frameId = requestAnimationFrame(sync);
      }
    };
    if ("requestVideoFrameCallback" in video) frameId = video.requestVideoFrameCallback(sync);
    else frameId = requestAnimationFrame(sync);
    return () => {
      active = false;
      if ("cancelVideoFrameCallback" in video) video.cancelVideoFrameCallback(frameId);
      else cancelAnimationFrame(frameId);
    };
  }, [playing, videoSource]);

  useEffect(() => {
    const updateFullscreen = () => setFullscreen(document.fullscreenElement === previewRef.current);
    document.addEventListener("fullscreenchange", updateFullscreen);
    return () => document.removeEventListener("fullscreenchange", updateFullscreen);
  }, []);

  const seek = (nextTime: number) => {
    const clampedTime = Math.min(duration, Math.max(0, nextTime));
    timeRef.current = clampedTime;
    setTime(clampedTime);
    if (videoRef.current && videoSource) videoRef.current.currentTime = clampedTime;
  };

  return (
    <MediaVideoSurface
      previewRef={previewRef}
      canvasRef={canvasRef}
      videoRef={videoRef}
      videoSource={videoSource}
      onVideoSeeked={(nextTime) => {
        timeRef.current = nextTime;
        setTime(nextTime);
      }}
      onVideoEnded={() => setPlaying(false)}
      selectedName={selected.name}
      projectedBoxes={projectedBoxes}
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
