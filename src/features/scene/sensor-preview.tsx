/* Sensor preview — LiDAR and first-person camera imagery derive from the sim clock. */

import { SkyTooltip } from "@/ui/components/sky-tooltip";
import { useRef, useState } from "react";
import { CornersInIcon, CornersOutIcon, MinusIcon, RowsIcon, RowsPlusTopIcon } from "@phosphor-icons/react";
import { Button } from "skytrack-ui/button";
import {
  Select,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectIcon,
  SelectList,
  SelectPopup,
  SelectPortal,
  SelectPositioner,
  SelectTrigger,
  SelectValue,
} from "skytrack-ui/select";
import { DEFAULT_DRONE_ONBOARDING_DATA, type DroneSensorProfile } from "@/domain/drone-onboarding";
import type { SimPlan } from "@/features/simulation/simulation";
import type { StudioMission } from "@/domain/mission-model";
import type { MissionBasemapStyle } from "@/features/scene/basemaps";
import type { MissionWorldModelSource } from "@/features/scene/mission-scene-types";
import CameraPreview from "./camera-preview";

// The parent unmounts this preview when V hides it. Keep size until the page reloads.
let rememberedExpanded = false;

type FeedOption = {
  value: string;
  label: string;
  camera?: DroneSensorProfile;
  thermal?: boolean;
  lidar?: boolean;
  lidarFollowsGimbal?: boolean;
};

type PreviewView = {
  id: number;
  feedId: string | null;
};

function RowsMinusIcon() {
  return (
    <span className="relative flex size-4 items-center justify-center">
      <RowsIcon aria-hidden="true" />
      <MinusIcon className="absolute -top-0.5 -right-0.5 size-2.5 bg-card" aria-hidden="true" />
    </span>
  );
}

function SensorPreviewFeed({
  feed,
  plan,
  clockRef,
  reducedMotion,
  mission,
  basemapStyle,
  worldModel,
}: {
  feed: FeedOption;
  plan: SimPlan | null;
  clockRef: { current: number };
  reducedMotion: boolean;
  mission: StudioMission;
  basemapStyle: MissionBasemapStyle;
  worldModel?: MissionWorldModelSource;
}) {
  if (!feed.camera) return null;

  return (
    <CameraPreview
      camera={feed.camera}
      thermal={feed.thermal ?? false}
      lidar={feed.lidar ?? false}
      lidarFollowsGimbal={feed.lidarFollowsGimbal ?? false}
      plan={plan}
      clockRef={clockRef}
      reducedMotion={reducedMotion}
      mission={mission}
      basemapStyle={basemapStyle}
      worldModel={worldModel}
    />
  );
}

export default function SensorPreview({
  plan,
  clockRef,
  reducedMotion,
  sensors,
  mission,
  basemapStyle,
  worldModel,
}: {
  plan: SimPlan | null;
  clockRef: { current: number };
  reducedMotion: boolean;
  sensors: DroneSensorProfile[];
  mission: StudioMission;
  basemapStyle: MissionBasemapStyle;
  worldModel?: MissionWorldModelSource;
}) {
  const [expanded, setExpanded] = useState(rememberedExpanded);
  const [views, setViews] = useState<PreviewView[]>([{ id: 0, feedId: null }]);
  const nextViewIdRef = useRef(1);
  const cameraSensors = sensors.filter((sensor) => sensor.enabled && sensor.sensorType !== "Rangefinder");
  const preferredCamera = cameraSensors.find((sensor) => sensor.sensorType === "RGB camera") ?? cameraSensors[0];
  const lidarRangefinder = sensors.find((sensor) => sensor.enabled && sensor.sensorType === "Rangefinder");
  const lidarSensor =
    lidarRangefinder ??
    preferredCamera ??
    sensors.find((sensor) => sensor.enabled) ??
    DEFAULT_DRONE_ONBOARDING_DATA.sensors[0];
  const lidarFeed: FeedOption = {
    value: "lidar",
    label: "LiDAR",
    camera: lidarSensor,
    lidar: true,
    lidarFollowsGimbal: !lidarRangefinder,
  };
  const cameraFeedOptions: FeedOption[] = cameraSensors.map((sensor, index) => ({
    value: sensor.id || `camera-${index}`,
    label: `${sensor.sensorType} · ${sensor.cameraSlot}`,
    camera: sensor,
  }));
  const cameraOptions = [
    ...cameraFeedOptions,
    ...(preferredCamera
      ? [{ value: "thermal-view", label: "Thermal camera", camera: preferredCamera, thermal: true }]
      : []),
  ];
  const feedOptions = [lidarFeed, ...cameraOptions];
  const preferredFeed = cameraFeedOptions.find((option) => option.camera === preferredCamera)?.value;
  const defaultFeed = preferredFeed ?? lidarFeed.value;

  const toggleSize = () => {
    const next = !expanded;
    rememberedExpanded = next;
    setExpanded(next);
  };

  const addCameraView = () => {
    const id = nextViewIdRef.current;
    nextViewIdRef.current += 1;
    setViews((current) => {
      const usedFeeds = new Set(
        current
          .map((view) => view.feedId ?? (view.id === 0 ? defaultFeed : null))
          .filter((feedId): feedId is string => feedId !== null),
      );
      const nextFeed = cameraFeedOptions.find((option) => !usedFeeds.has(option.value)) ?? cameraFeedOptions[0];
      if (!nextFeed) return current;
      return [{ id, feedId: nextFeed.value }, ...current];
    });
  };

  const removeView = (viewId: number) => {
    setViews((current) => (current.length > 1 ? current.filter((view) => view.id !== viewId) : current));
  };

  const selectFeed = (viewId: number, feedId: string) => {
    setViews((current) => current.map((view) => (view.id === viewId ? { ...view, feedId } : view)));
  };

  return (
    <div
      className={[
        `ms-sensor-preview${expanded ? " is-expanded" : ""}`,
        "absolute left-3 bottom-3 z-3 flex flex-col h-fit max-h-[calc(100%-1.5rem)] w-[min(18.75rem,calc(100%-5.375rem))] overflow-y-auto border border-border rounded-(--radius) bg-card",
        expanded ? "w-[min(35rem,calc(100%-5.375rem))]" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      role="group"
      aria-label="Sensor preview views"
      data-testid="ms-sensor-preview"
    >
      {views.map((view, index) => {
        const viewOptions = feedOptions;
        const fallbackFeed = view.id === 0 ? defaultFeed : (cameraOptions[0]?.value ?? lidarFeed.value);
        const activeFeed =
          viewOptions.find((option) => option.value === view.feedId) ??
          viewOptions.find((option) => option.value === fallbackFeed) ??
          lidarFeed;

        return (
          <div
            key={view.id}
            className={`grow-0 shrink-0 flex min-h-0 flex-col border-b border-border last:border-b-0 ${expanded ? "basis-[21.25rem]" : "basis-[12.25rem]"}`}
            data-testid={`ms-sensor-preview-view-${view.id}`}
          >
            <div
              className="grow-0 shrink-0 basis-8 flex items-center justify-between gap-2 p-1"
              data-testid={view.id === 0 ? "ms-lidar-header" : undefined}
            >
              <Select<string>
                items={viewOptions}
                value={activeFeed.value}
                onValueChange={(value: unknown) => {
                  if (typeof value === "string" && viewOptions.some((option) => option.value === value))
                    selectFeed(view.id, value);
                }}
              >
                <SelectTrigger
                  aria-label={`Select feed for sensor preview view ${index + 1}`}
                  className="min-w-0 w-fit max-w-[min(13rem,calc(100%-6rem))] border-0 bg-transparent px-3 text-sm font-medium text-foreground"
                >
                  <SelectValue />
                  <SelectIcon />
                </SelectTrigger>
                <SelectPortal>
                  <SelectPositioner side="bottom" align="start" sideOffset={4}>
                    <SelectPopup>
                      <SelectList>
                        {viewOptions.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            <SelectItemIndicator />
                            <SelectItemText>{option.label}</SelectItemText>
                          </SelectItem>
                        ))}
                      </SelectList>
                    </SelectPopup>
                  </SelectPositioner>
                </SelectPortal>
              </Select>
              <div className="flex flex-row gap-0 border-l border-border">
                {view.id === 0 ? (
                  <SkyTooltip>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label="Add camera view"
                      title={
                        cameraFeedOptions.length === 0
                          ? "Enable a camera sensor to add camera views"
                          : "Add camera view"
                      }
                      disabled={cameraFeedOptions.length === 0}
                      onClick={addCameraView}
                    >
                      <RowsPlusTopIcon aria-hidden="true" />
                    </Button>
                  </SkyTooltip>
                ) : null}
                {view.id !== 0 ? (
                  <SkyTooltip>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label="Remove camera view"
                      title="Remove camera view"
                      onClick={() => removeView(view.id)}
                    >
                      <RowsMinusIcon />
                    </Button>
                  </SkyTooltip>
                ) : null}
                <SkyTooltip>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={expanded ? "Restore sensor preview" : "Expand sensor preview"}
                    aria-expanded={expanded}
                    onClick={toggleSize}
                  >
                    {expanded ? <CornersInIcon aria-hidden="true" /> : <CornersOutIcon aria-hidden="true" />}
                  </Button>
                </SkyTooltip>
              </div>
            </div>
            <SensorPreviewFeed
              feed={activeFeed}
              plan={plan}
              clockRef={clockRef}
              reducedMotion={reducedMotion}
              mission={mission}
              basemapStyle={basemapStyle}
              worldModel={worldModel}
            />
          </div>
        );
      })}
    </div>
  );
}
