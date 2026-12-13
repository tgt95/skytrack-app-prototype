import {
  ArrowsInSimpleIcon,
  ArrowsOutSimpleIcon,
  FastForwardIcon,
  PauseIcon,
  PlayIcon,
  RewindIcon,
} from "@phosphor-icons/react";
import { Button } from "skytrack-ui/button";
import {
  Select,
  SelectIcon,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectList,
  SelectPopup,
  SelectPortal,
  SelectPositioner,
  SelectTrigger,
  SelectValue,
} from "skytrack-ui/select";
import { Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack } from "skytrack-ui/slider";
import {
  Tooltip,
  TooltipArrow,
  TooltipPopup,
  TooltipPortal,
  TooltipPositioner,
  TooltipProvider,
  TooltipTrigger,
} from "skytrack-ui/tooltip";
import { formatDurationClock } from "@/shared/date-time";
import {
  videoSpeedOptions,
  type VideoTimelineEvent,
  type VideoTimelineGroup,
} from "./mission-insights-report-media-playback";

export function MediaVideoTimeline({
  time,
  duration,
  playing,
  setPlaying,
  speed,
  setSpeed,
  fullscreen,
  previewRef,
  canPlay,
  seek,
  timeRef,
  events,
  captureEvents,
  detectionEvents,
  detectionAreaCount,
  timelineRef,
  timelineGroups,
}: {
  time: number;
  duration: number;
  playing: boolean;
  setPlaying: (playing: boolean) => void;
  speed: string;
  setSpeed: (speed: string) => void;
  fullscreen: boolean;
  previewRef: React.RefObject<HTMLElement | null>;
  canPlay: boolean;
  seek: (time: number) => void;
  timeRef: React.RefObject<number>;
  events: VideoTimelineEvent[];
  captureEvents: { type: "capture"; item: import("./mission-insights-report-data").InsightMedia; offset: number }[];
  detectionEvents: Omit<Extract<VideoTimelineEvent, { type: "detection" }>, "position">[];
  detectionAreaCount: number;
  timelineRef: React.RefObject<HTMLDivElement | null>;
  timelineGroups: VideoTimelineGroup[];
}) {
  return (
    <div className="min-w-0 border-t border-border px-3 pb-2 pt-1 text-card-foreground">
      <Slider
        value={time}
        min={0}
        max={duration}
        step={0.1}
        onValueChange={(value) => seek(typeof value === "number" ? value : (value[0] ?? 0))}
        aria-label="Video timeline"
      >
        <SliderControl className="p-2">
          <SliderTrack>
            <SliderIndicator />
            <SliderThumb aria-label="Video time" />
          </SliderTrack>
        </SliderControl>
      </Slider>
      <div className="flex min-w-0 items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={playing ? "Pause video" : "Play video"}
            aria-pressed={playing}
            disabled={!canPlay}
            onClick={() => {
              if (playing) setPlaying(false);
              else {
                if (timeRef.current >= duration) seek(0);
                setPlaying(true);
              }
            }}
          >
            {playing ? <PauseIcon aria-hidden="true" /> : <PlayIcon aria-hidden="true" />}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Back 10 seconds"
            onClick={() => seek(timeRef.current - 10)}
          >
            <RewindIcon aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Forward 10 seconds"
            onClick={() => seek(timeRef.current + 10)}
          >
            <FastForwardIcon aria-hidden="true" />
          </Button>
          <span className="ml-1 whitespace-nowrap text-xs tabular-nums sm:text-sm">
            {formatDurationClock(time)} / {formatDurationClock(duration)}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Select
            value={speed}
            onValueChange={(value) => {
              if (typeof value === "string") setSpeed(value);
            }}
            items={videoSpeedOptions.map((value) => ({
              value,
              label: `${value}×`,
            }))}
          >
            <SelectTrigger
              className="h-8 min-w-0 border-0 bg-transparent px-1 shadow-none hover:bg-muted"
              aria-label="Playback speed"
            >
              <SelectValue>{speed}×</SelectValue>
              <SelectIcon className="text-muted-foreground" />
            </SelectTrigger>
            <SelectPortal>
              <SelectPositioner side="top" align="end" sideOffset={8}>
                <SelectPopup>
                  <SelectList>
                    {videoSpeedOptions.map((value) => (
                      <SelectItem key={value} value={value}>
                        <SelectItemIndicator />
                        <SelectItemText>{value}×</SelectItemText>
                      </SelectItem>
                    ))}
                  </SelectList>
                </SelectPopup>
              </SelectPositioner>
            </SelectPortal>
          </Select>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={fullscreen ? "Exit fullscreen" : "Enter fullscreen"}
            onClick={() => {
              if (document.fullscreenElement) void document.exitFullscreen();
              else void previewRef.current?.requestFullscreen();
            }}
          >
            {fullscreen ? <ArrowsInSimpleIcon aria-hidden="true" /> : <ArrowsOutSimpleIcon aria-hidden="true" />}
          </Button>
        </div>
      </div>
      {events.length > 0 ? (
        <div className="flex flex-col gap-1.5 px-2 pb-2 pt-1">
          <div
            ref={timelineRef}
            className="relative h-7"
            role="group"
            aria-label={`${captureEvents.length} image captures and ${detectionEvents.length} detection events on the video timeline`}
          >
            <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-muted" />
            <TooltipProvider>
              {timelineGroups.map((group) => {
                const groupCaptures = group.events.filter(
                  (event): event is Extract<VideoTimelineEvent, { type: "capture" }> => event.type === "capture",
                );
                const groupDetections = group.events.filter(
                  (event): event is Extract<VideoTimelineEvent, { type: "detection" }> => event.type === "detection",
                );
                const hasBothTypes = groupCaptures.length > 0 && groupDetections.length > 0;
                const markerLabel = [
                  groupCaptures.length > 0
                    ? `${groupCaptures.length} image capture${groupCaptures.length === 1 ? "" : "s"}`
                    : "",
                  groupDetections.length > 0
                    ? `${groupDetections.length} detection${groupDetections.length === 1 ? "" : "s"}`
                    : "",
                ]
                  .filter(Boolean)
                  .join(" and ");
                return (
                  <Tooltip key={group.id}>
                    <TooltipTrigger
                      render={
                        <button
                          type="button"
                          className={`absolute top-1/2 z-10 grid -translate-x-1/2 -translate-y-1/2 cursor-pointer place-items-center p-0 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 ${hasBothTypes ? "size-5 rounded-sm border border-border bg-popover" : "size-3 rounded-full"}`}
                          style={{ left: `${group.position}%` }}
                          aria-label={`${markerLabel} at ${group.offset.toFixed(1)} seconds`}
                          onClick={() => seek(group.offset)}
                        >
                          {hasBothTypes ? (
                            <span className="flex items-center gap-0.5">
                              <span
                                aria-hidden="true"
                                className="size-1.5 rounded-[2px] border border-muted-foreground bg-card"
                              />
                              <span
                                aria-hidden="true"
                                className="size-1.5 rounded-full border border-primary bg-primary"
                              />
                            </span>
                          ) : (
                            <span
                              aria-hidden="true"
                              className={`size-2 border ${
                                groupCaptures.length > 0
                                  ? "rounded-[2px] border-muted-foreground bg-card"
                                  : "rounded-full border-primary bg-primary"
                              }`}
                            />
                          )}
                        </button>
                      }
                    />
                    <TooltipPortal>
                      <TooltipPositioner side="top" sideOffset={8}>
                        <TooltipPopup className="w-56 max-w-56 items-stretch rounded-(--radius) border border-border bg-popover p-2 text-popover-foreground shadow-md">
                          <TooltipArrow className="text-popover" />
                          <div className="flex flex-col gap-3">
                            {groupCaptures.map((captureEvent) => (
                              <div key={captureEvent.id} className="flex flex-col gap-2">
                                {captureEvent.item.imageUrl ? (
                                  <img
                                    src={captureEvent.item.imageUrl}
                                    alt={`Preview of ${captureEvent.item.name}`}
                                    className="aspect-video w-full rounded-(--radius) border border-border object-cover"
                                  />
                                ) : (
                                  <div className="grid aspect-video w-full place-items-center rounded-(--radius) bg-muted text-xs text-muted-foreground">
                                    Preview unavailable
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <p className="m-0 truncate text-xs font-medium">{captureEvent.item.name}</p>
                                  <p className="m-0 text-xs text-muted-foreground">
                                    Image capture · {captureEvent.offset.toFixed(1)} s
                                  </p>
                                </div>
                              </div>
                            ))}
                            {groupDetections.map((detectionEvent) => (
                              <div key={detectionEvent.id} className="flex flex-col gap-1">
                                {hasBothTypes ? <div className="h-px bg-border" /> : null}
                                <p className="m-0 text-xs font-medium">
                                  {detectionEvent.count} detection
                                  {detectionEvent.count === 1 ? "" : "s"}
                                </p>
                                <p className="m-0 text-xs text-muted-foreground">
                                  {detectionEvent.classes.length > 0
                                    ? detectionEvent.classes.join(" · ")
                                    : "Detection result recorded"}
                                </p>
                                <p className="m-0 text-xs text-muted-foreground">
                                  {detectionEvent.modelName} · {detectionEvent.offset.toFixed(1)} s
                                </p>
                              </div>
                            ))}
                          </div>
                        </TooltipPopup>
                      </TooltipPositioner>
                    </TooltipPortal>
                  </Tooltip>
                );
              })}
            </TooltipProvider>
          </div>
          <div className="flex items-center justify-between text-[0.6875rem] tabular-nums text-muted-foreground">
            <span>0:00</span>
            <span>{formatDurationClock(duration)}</span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="size-2 rounded-[2px] border border-muted-foreground bg-card" />
                Image capture
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="size-2 rounded-full border border-primary bg-primary" />
                Detection
              </span>
            </div>
            <span>
              {captureEvents.length} captures · {detectionEvents.length} detections · {detectionAreaCount} areas
            </span>
          </div>
        </div>
      ) : null}
    </div>
  );
}
