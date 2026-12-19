/* Sensor preview — LiDAR and first-person camera imagery derive from the sim clock. */

import { SkyTooltip } from "@/ui/components/sky-tooltip";
import { Fragment, useRef, useState } from "react";
import { CornersInIcon, CornersOutIcon, MinusIcon, RowsIcon, RowsPlusTopIcon } from "@phosphor-icons/react";
import { Button } from "skytrack-ui/button";
import {
  Select,
  SelectGroup,
  SelectGroupLabel,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectIcon,
  SelectList,
  SelectPopup,
  SelectPortal,
  SelectPositioner,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "skytrack-ui/select";
import { DEFAULT_DRONE_ONBOARDING_DATA, type DroneSensorProfile } from "@/domain/drone-onboarding";
import type { SimPlan } from "@/features/simulation/simulation";
import {
  MISSION_DRONE_COLOR_HEX,
  MISSION_DRONE_COLOR_TOKENS,
  type MissionDroneColorToken,
  type StudioMission,
} from "@/domain/mission-model";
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

type PreviewDroneOption = {
  id: string;
  name: string;
  colorToken: MissionDroneColorToken;
  plan: SimPlan | null;
};

type PreviewView = {
  id: number;
  feedId: string | null;
  droneId: string | null;
};

const FEED_KEY_SEP = "::";
const encodeViewSelection = (droneId: string, feedId: string) => `${droneId}${FEED_KEY_SEP}${feedId}`;
const decodeViewSelection = (value: string): { droneId: string; feedId: string } | null => {
  const index = value.indexOf(FEED_KEY_SEP);
  if (index <= 0) return null;
  return { droneId: value.slice(0, index), feedId: value.slice(index + FEED_KEY_SEP.length) };
};
const toDroneColorToken = (token: string): MissionDroneColorToken =>
  MISSION_DRONE_COLOR_TOKENS.includes(token as MissionDroneColorToken) ? (token as MissionDroneColorToken) : "blue";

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
  const [views, setViews] = useState<PreviewView[]>([{ id: 0, feedId: null, droneId: null }]);
  const nextViewIdRef = useRef(1);
  const droneOptions: PreviewDroneOption[] =
    plan?.dronePlans && plan.dronePlans.length > 0
      ? plan.dronePlans.map((dronePlan) => ({
          id: dronePlan.droneId,
          name: dronePlan.droneName,
          colorToken: toDroneColorToken(dronePlan.colorToken),
          plan: dronePlan,
        }))
      : mission.drones && mission.drones.length > 0
        ? mission.drones.map((drone) => ({
            id: drone.id,
            name: drone.name,
            colorToken: drone.colorToken,
            plan,
          }))
        : [
            {
              id: "primary",
              name: mission.vehicle || "Drone",
              colorToken: "blue",
              plan,
            },
          ];
  const isMultiDrone = droneOptions.length > 1;
  const defaultDrone = droneOptions[0]!;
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
      const usedKeys = new Set(
        current.map((view) =>
          encodeViewSelection(
            view.droneId ?? defaultDrone.id,
            view.feedId ?? (view.id === 0 ? defaultFeed : (cameraFeedOptions[0]?.value ?? lidarFeed.value)),
          ),
        ),
      );
      if (isMultiDrone) {
        const nextDrone = droneOptions.find((drone) => !usedKeys.has(encodeViewSelection(drone.id, defaultFeed)));
        if (nextDrone) {
          return [{ id, droneId: nextDrone.id, feedId: defaultFeed }, ...current];
        }
      }
      const nextFeed =
        cameraFeedOptions.find((option) => !usedKeys.has(encodeViewSelection(defaultDrone.id, option.value))) ??
        cameraFeedOptions[0];
      if (!nextFeed) return current;
      return [{ id, droneId: defaultDrone.id, feedId: nextFeed.value }, ...current];
    });
  };

  const removeView = (viewId: number) => {
    setViews((current) => (current.length > 1 ? current.filter((view) => view.id !== viewId) : current));
  };

  const selectFeed = (viewId: number, feedId: string, droneId?: string) => {
    setViews((current) =>
      current.map((view) =>
        view.id === viewId ? { ...view, feedId, ...(droneId !== undefined ? { droneId } : {}) } : view,
      ),
    );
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
        const activeDrone = droneOptions.find((drone) => drone.id === view.droneId) ?? defaultDrone;
        const fallbackFeed = view.id === 0 ? defaultFeed : (cameraOptions[0]?.value ?? lidarFeed.value);
        const activeFeed =
          viewOptions.find((option) => option.value === view.feedId) ??
          viewOptions.find((option) => option.value === fallbackFeed) ??
          lidarFeed;
        const activeSelectionValue = isMultiDrone
          ? encodeViewSelection(activeDrone.id, activeFeed.value)
          : activeFeed.value;
        const selectItems = isMultiDrone
          ? droneOptions.flatMap((drone) =>
              viewOptions.map((option) => ({
                value: encodeViewSelection(drone.id, option.value),
                label: `${drone.name} — ${option.label}`,
              })),
            )
          : viewOptions;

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
                items={selectItems}
                value={activeSelectionValue}
                onValueChange={(value: unknown) => {
                  if (typeof value !== "string") return;
                  if (isMultiDrone) {
                    const parsed = decodeViewSelection(value);
                    if (
                      parsed &&
                      droneOptions.some((drone) => drone.id === parsed.droneId) &&
                      viewOptions.some((option) => option.value === parsed.feedId)
                    ) {
                      selectFeed(view.id, parsed.feedId, parsed.droneId);
                    }
                    return;
                  }
                  if (viewOptions.some((option) => option.value === value)) {
                    selectFeed(view.id, value);
                  }
                }}
              >
                <SelectTrigger
                  aria-label={
                    isMultiDrone
                      ? `Select drone and feed for sensor preview view ${index + 1}`
                      : `Select feed for sensor preview view ${index + 1}`
                  }
                  title={isMultiDrone ? `${activeDrone.name} — ${activeFeed.label}` : activeFeed.label}
                  className="min-w-0 w-fit max-w-[min(13rem,calc(100%-6rem))] border-0 bg-transparent px-3 text-sm font-medium text-foreground"
                >
                  {isMultiDrone ? (
                    <SelectValue>
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span
                          className="size-2 shrink-0 rounded-full"
                          style={{ backgroundColor: MISSION_DRONE_COLOR_HEX[activeDrone.colorToken] }}
                          aria-hidden="true"
                        />
                        <span className="truncate">{activeFeed.label}</span>
                      </span>
                    </SelectValue>
                  ) : (
                    <SelectValue />
                  )}
                  <SelectIcon />
                </SelectTrigger>
                <SelectPortal>
                  <SelectPositioner side="bottom" align="start" sideOffset={4}>
                    <SelectPopup className="flex flex-col overflow-hidden">
                      <SelectList className="min-h-0 max-h-72">
                        {isMultiDrone
                          ? droneOptions.map((drone, droneIndex) => (
                              <Fragment key={drone.id}>
                                {droneIndex > 0 ? <SelectSeparator /> : null}
                                <SelectGroup>
                                  <SelectGroupLabel className="flex items-center gap-1.5">
                                    <span
                                      className="size-2 shrink-0 rounded-full"
                                      style={{ backgroundColor: MISSION_DRONE_COLOR_HEX[drone.colorToken] }}
                                      aria-hidden="true"
                                    />
                                    <span className="truncate">{drone.name}</span>
                                  </SelectGroupLabel>
                                  {viewOptions.map((option) => {
                                    const itemValue = encodeViewSelection(drone.id, option.value);
                                    return (
                                      <SelectItem key={itemValue} value={itemValue}>
                                        <SelectItemIndicator />
                                        <SelectItemText>{option.label}</SelectItemText>
                                      </SelectItem>
                                    );
                                  })}
                                </SelectGroup>
                              </Fragment>
                            ))
                          : viewOptions.map((option) => (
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
              plan={activeDrone.plan}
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
