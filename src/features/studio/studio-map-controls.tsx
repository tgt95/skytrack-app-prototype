import { useEffect, useState } from "react";
import {
  CrosshairIcon,
  DownloadSimpleIcon,
  GearIcon,
  MagnifyingGlassMinusIcon,
  MagnifyingGlassPlusIcon,
  StackIcon,
  XIcon,
} from "@phosphor-icons/react";
import { FieldDescription, FieldLabel, FieldRoot } from "skytrack-ui/field";
import { CheckboxIndicator, CheckboxRoot } from "skytrack-ui/checkbox";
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
import {
  Popover,
  PopoverArrow,
  PopoverClose,
  PopoverPopup,
  PopoverPortal,
  PopoverPositioner,
  PopoverTitle,
  PopoverTrigger,
} from "skytrack-ui/popover";
import { Button } from "skytrack-ui/button";
import { Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack } from "skytrack-ui/slider";
import { Switch, SwitchThumb } from "skytrack-ui/switch";
import { Toolbar, ToolbarButton, ToolbarSeparator } from "skytrack-ui/toolbar";
import type { MissionSceneHandle } from "@/features/scene/mission-scene";
import type { MissionBasemapStyle } from "@/features/scene/basemaps";
import { MISSION_DRONE_COLOR_HEX, type MissionDroneEntry, type StudioMission } from "@/domain/mission-model";
import { SkyTooltip } from "@/ui/components/sky-tooltip";
import MapControlTooltip from "@/ui/components/map-control-tooltip";
import { BasemapPickerGrid } from "@/ui/components/basemap-picker-grid";
import AddressSearchControls from "@/features/search/address-search-controls";
import type { useAddressSearch } from "@/features/search/use-address-search";

export { MissionContextCards } from "./mission-context-cards";
export type { DroneChoice } from "./mission-context-cards";

interface StudioMapControlsProps {
  worldType: StudioMission["worldType"];
  drones?: MissionDroneEntry[];
  sceneRef: { current: MissionSceneHandle | null };
  addressSearch: ReturnType<typeof useAddressSearch>;
  onAnnounce: (message: string) => void;
  stageIsDesign: boolean;
  showPhotoMarkers: boolean;
  onShowPhotoMarkersChange: (show: boolean) => void;
  showCameraFootprint: boolean;
  onShowCameraFootprintChange: (show: boolean) => void;
  showWindVisualization: boolean;
  onShowWindVisualizationChange: (show: boolean) => void;
  footprintOpacity: number;
  onFootprintOpacityChange: (opacity: number) => void;
  basemapStyle: MissionBasemapStyle;
  onBasemapStyleChange: (style: MissionBasemapStyle) => void;
}

export function StudioMapControls({
  worldType,
  drones = [],
  sceneRef,
  addressSearch,
  onAnnounce,
  stageIsDesign,
  showPhotoMarkers,
  onShowPhotoMarkersChange,
  showCameraFootprint,
  onShowCameraFootprintChange,
  showWindVisualization,
  onShowWindVisualizationChange,
  footprintOpacity,
  onFootprintOpacityChange,
  basemapStyle,
  onBasemapStyleChange,
}: StudioMapControlsProps) {
  const [followDroneYaw, setFollowDroneYaw] = useState(false);
  const [followDroneId, setFollowDroneId] = useState<string | null>(null);
  const activeFollowDrone = (followDroneId && drones.find((drone) => drone.id === followDroneId)) || drones[0] || null;

  const handleFollowDroneYawChange = (enabled: boolean) => {
    setFollowDroneYaw(enabled);
    sceneRef.current?.setFollowDroneId?.(activeFollowDrone?.id ?? null);
    sceneRef.current?.setFollowDroneYaw(enabled);
  };

  const handleFollowDroneTargetChange = (droneId: string) => {
    setFollowDroneId(droneId);
    sceneRef.current?.setFollowDroneId?.(droneId);
  };

  useEffect(() => {
    if (activeFollowDrone?.id && followDroneId && !drones.some((drone) => drone.id === followDroneId)) {
      setFollowDroneId(activeFollowDrone.id);
      sceneRef.current?.setFollowDroneId?.(activeFollowDrone.id);
    }
  }, [activeFollowDrone?.id, drones, followDroneId, sceneRef]);

  useEffect(() => sceneRef.current?.subscribeFollowDroneYawChanged(setFollowDroneYaw), [sceneRef]);

  useEffect(() => {
    if (!stageIsDesign) return;
    setFollowDroneYaw(false);
    sceneRef.current?.setFollowDroneYaw(false);
  }, [sceneRef, stageIsDesign]);

  return (
    <div
      className=" [.ms-scene-wrap.has-alt-ruler_&]:right-8 pointer-events-none flex flex-col items-end gap-2.5 *:pointer-events-auto"
      data-testid="ms-control-groups"
    >
      {stageIsDesign && worldType === "2D" ? (
        <AddressSearchControls controller={addressSearch} onAnnounce={onAnnounce} />
      ) : null}
      <Toolbar orientation="vertical" aria-label="Camera controls">
        <MapControlTooltip
          label="Zoom in"
          trigger={
            <ToolbarButton type="button" size="icon" aria-label="Zoom in" onClick={() => sceneRef.current?.zoomBy(1)} />
          }
        >
          <MagnifyingGlassPlusIcon aria-hidden="true" />
        </MapControlTooltip>
        <MapControlTooltip
          label="Zoom out"
          trigger={
            <ToolbarButton
              type="button"
              size="icon"
              aria-label="Zoom out"
              onClick={() => sceneRef.current?.zoomBy(-1)}
            />
          }
        >
          <MagnifyingGlassMinusIcon aria-hidden="true" />
        </MapControlTooltip>
        <MapControlTooltip
          label="Reset camera"
          trigger={
            <ToolbarButton
              type="button"
              size="icon"
              aria-label="Reset camera"
              onClick={() => sceneRef.current?.resetCamera()}
            />
          }
        >
          <CrosshairIcon aria-hidden="true" />
        </MapControlTooltip>
        <ToolbarSeparator className="mx-0" />
        <MapControlTooltip
          label="Top-down 2D view"
          trigger={
            <ToolbarButton
              type="button"
              size="icon"
              aria-label="Top-down 2D view"
              onClick={() => {
                sceneRef.current?.snapTopDown();
                onAnnounce("Top-down 2D view.");
              }}
            />
          }
        >
          <span className=" text-xs font-bold tracking-[0.02em]" aria-hidden="true" data-testid="ms-2d-label">
            2D
          </span>
        </MapControlTooltip>
      </Toolbar>
      {!stageIsDesign ? (
        <Toolbar orientation="vertical" aria-label="Map settings">
          <Popover>
            <MapControlTooltip
              label="Simulation settings"
              trigger={
                <PopoverTrigger
                  aria-label="Simulation settings"
                  data-testid="ms-simulation-settings-trigger"
                  render={
                    <ToolbarButton type="button" size="icon">
                      <GearIcon aria-hidden="true" />
                    </ToolbarButton>
                  }
                />
              }
            />
            <PopoverPortal>
              <PopoverPositioner side="left" align="end" sideOffset={16}>
                <PopoverPopup className="w-80 gap-4" data-testid="ms-simulation-settings-popup">
                  <PopoverArrow />
                  <div className="flex items-center justify-between gap-3">
                    <PopoverTitle>Camera settings</PopoverTitle>
                    <PopoverClose
                      aria-label="Close camera settings"
                      title="Close"
                      render={
                        <Button type="button" variant="ghost" size="icon">
                          <XIcon aria-hidden="true" />
                        </Button>
                      }
                    />
                  </div>
                  <FieldRoot className="gap-1.5">
                    <FieldLabel className="flex cursor-pointer items-center justify-between gap-3 font-normal">
                      <span>Follow drone</span>
                      <Switch
                        checked={followDroneYaw}
                        onCheckedChange={handleFollowDroneYawChange}
                        size="sm"
                        data-testid="ms-follow-drone-yaw-toggle"
                      >
                        <SwitchThumb />
                      </Switch>
                    </FieldLabel>
                    <FieldDescription>
                      Third-person camera follows from behind, tracking the drone's position.
                      {/* Third-person camera follows from behind, tracking the drone's position and Yaw (drone heading). */}
                    </FieldDescription>
                  </FieldRoot>
                  {drones.length > 1 && activeFollowDrone ? (
                    <FieldRoot className="gap-1.5">
                      <FieldLabel>Target drone</FieldLabel>
                      <Select<string>
                        items={drones.map((drone) => ({ value: drone.id, label: drone.name }))}
                        value={activeFollowDrone.id}
                        onValueChange={(value: unknown) => {
                          if (typeof value === "string" && drones.some((drone) => drone.id === value)) {
                            handleFollowDroneTargetChange(value);
                          }
                        }}
                      >
                        <SelectTrigger
                          size="sm"
                          className="w-full"
                          aria-label="Target drone to follow"
                          data-testid="ms-follow-drone-target-select"
                        >
                          <SelectValue>
                            <span className="flex min-w-0 items-center gap-2">
                              <span
                                className="size-2.5 shrink-0 rounded-full"
                                style={{ backgroundColor: MISSION_DRONE_COLOR_HEX[activeFollowDrone.colorToken] }}
                                aria-hidden="true"
                              />
                              <span className="truncate">{activeFollowDrone.name}</span>
                            </span>
                          </SelectValue>
                          <SelectIcon />
                        </SelectTrigger>
                        <SelectPortal>
                          <SelectPositioner side="bottom" align="start" sideOffset={4}>
                            <SelectPopup>
                              <SelectList>
                                {drones.map((drone) => (
                                  <SelectItem key={drone.id} value={drone.id}>
                                    <SelectItemIndicator />
                                    <SelectItemText>
                                      <span className="flex min-w-0 items-center gap-2">
                                        <span
                                          className="size-2.5 shrink-0 rounded-full"
                                          style={{ backgroundColor: MISSION_DRONE_COLOR_HEX[drone.colorToken] }}
                                          aria-hidden="true"
                                        />
                                        <span className="truncate">{drone.name}</span>
                                      </span>
                                    </SelectItemText>
                                  </SelectItem>
                                ))}
                              </SelectList>
                            </SelectPopup>
                          </SelectPositioner>
                        </SelectPortal>
                      </Select>
                    </FieldRoot>
                  ) : null}
                </PopoverPopup>
              </PopoverPositioner>
            </PopoverPortal>
          </Popover>
        </Toolbar>
      ) : null}
      {stageIsDesign ? (
        <Toolbar orientation="vertical" aria-label="Map settings">
          <Popover>
            <MapControlTooltip
              label="Map display settings"
              trigger={
                <PopoverTrigger
                  aria-label="Map display settings"
                  data-testid="ms-map-gear-trigger"
                  render={
                    <ToolbarButton type="button" size="icon">
                      <GearIcon aria-hidden="true" />
                    </ToolbarButton>
                  }
                />
              }
            />
            <PopoverPortal>
              <PopoverPositioner side="left" align="end" sideOffset={16}>
                <PopoverPopup className="w-80 gap-4 max-h-[min(80vh,35rem)]" data-testid="ms-map-gear-popup">
                  <PopoverArrow />
                  <div className="flex min-h-0 flex-col gap-4 overflow-y-auto">
                    <div className="flex items-center justify-between gap-3" data-testid="ms-basemap-heading">
                      <PopoverTitle>Map display</PopoverTitle>
                      <SkyTooltip>
                        <PopoverClose
                          aria-label="Close map display settings"
                          render={
                            <Button type="button" variant="ghost" size="icon" title="Close">
                              <XIcon aria-hidden="true" />
                            </Button>
                          }
                        />
                      </SkyTooltip>
                    </div>
                    <div className="grid grid-cols-1 gap-3">
                      <label className="flex flex-row gap-2">
                        <span className="py-0.5">
                          <CheckboxRoot
                            checked={showPhotoMarkers}
                            onCheckedChange={(checked) => onShowPhotoMarkersChange(checked === true)}
                            data-testid="ms-photo-markers-toggle"
                          >
                            <CheckboxIndicator aria-hidden="true">✓</CheckboxIndicator>
                          </CheckboxRoot>
                        </span>
                        <span className="text-sm">Photo capture markers</span>
                      </label>
                      <label className="flex flex-row gap-2">
                        <span className="py-0.5">
                          <CheckboxRoot
                            checked={showWindVisualization}
                            onCheckedChange={(checked) => onShowWindVisualizationChange(checked === true)}
                            data-testid="ms-wind-visualization-toggle"
                          >
                            <CheckboxIndicator aria-hidden="true">✓</CheckboxIndicator>
                          </CheckboxRoot>
                        </span>
                        <span className="text-sm">Wind visualization</span>
                      </label>
                      <div className="flex flex-col gap-2">
                        <label className="flex flex-row gap-2">
                          <span className="py-0.5">
                            <CheckboxRoot
                              checked={showCameraFootprint}
                              onCheckedChange={(checked) => onShowCameraFootprintChange(checked === true)}
                              data-testid="ms-camera-footprint-toggle"
                            >
                              <CheckboxIndicator aria-hidden="true">✓</CheckboxIndicator>
                            </CheckboxRoot>
                          </span>
                          <span className="text-sm">Camera capture footprint</span>
                        </label>
                        {showCameraFootprint ? (
                          <div
                            className="flex flex-col gap-1 mt-0.5 mr-0 mb-0 ml-6.75 pt-0 px-0.5 pb-1.25"
                            data-testid="ms-footprint-opacity"
                          >
                            <div
                              className=" flex items-center justify-between mb-1.5 text-muted-foreground text-xs font-semibold"
                              data-testid="ms-footprint-opacity-head"
                            >
                              <span>Footprint opacity</span>
                              <strong className="text-foreground font-medium">{footprintOpacity}%</strong>
                            </div>
                            <Slider
                              className="w-full"
                              value={footprintOpacity}
                              min={10}
                              max={80}
                              step={1}
                              onValueChange={(value: number | readonly number[]) => {
                                const next = Array.isArray(value) ? value[0] : value;
                                if (typeof next === "number" && Number.isFinite(next)) onFootprintOpacityChange(next);
                              }}
                            >
                              <SliderControl>
                                <SliderTrack>
                                  <SliderIndicator />
                                  <SliderThumb aria-label="Camera footprint opacity" />
                                </SliderTrack>
                              </SliderControl>
                            </Slider>
                          </div>
                        ) : null}
                      </div>
                    </div>
                    <div className="border-t border-(--border) pt-3">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="w-full justify-start"
                        data-testid="ms-map-image-download"
                        onClick={() => {
                          const downloaded = sceneRef.current?.downloadMapImage() ?? false;
                          onAnnounce(
                            downloaded
                              ? "Map image downloaded as a transparent PNG."
                              : "Map image could not be downloaded.",
                          );
                        }}
                      >
                        <DownloadSimpleIcon aria-hidden="true" />
                        Download map image
                      </Button>
                    </div>
                  </div>
                </PopoverPopup>
              </PopoverPositioner>
            </PopoverPortal>
          </Popover>
          {worldType === "2D" ? (
            <Popover>
              <MapControlTooltip
                label="Basemap settings"
                trigger={
                  <PopoverTrigger
                    aria-label="Basemap settings"
                    data-testid="ms-basemap-trigger"
                    render={
                      <ToolbarButton type="button" size="icon">
                        <StackIcon aria-hidden="true" />
                      </ToolbarButton>
                    }
                  />
                }
              />
              <PopoverPortal>
                <PopoverPositioner side="left" align="end" sideOffset={16}>
                  <PopoverPopup className="w-80 gap-4 max-h-[min(80vh,35rem)]" data-testid="ms-basemap-popup">
                    <PopoverArrow />
                    <div className="flex min-h-0 flex-col gap-4 overflow-y-auto">
                      <div className="flex items-center justify-between gap-3" data-testid="ms-basemap-heading">
                        <PopoverTitle>Basemap</PopoverTitle>
                        <SkyTooltip>
                          <PopoverClose
                            render={
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                aria-label="Close basemap settings"
                                title="Close"
                              >
                                <XIcon aria-hidden="true" />
                              </Button>
                            }
                          />
                        </SkyTooltip>
                      </div>
                      <BasemapPickerGrid
                        value={basemapStyle}
                        onChange={onBasemapStyleChange}
                        testidPrefix="ms-basemap"
                      />
                    </div>
                  </PopoverPopup>
                </PopoverPositioner>
              </PopoverPortal>
            </Popover>
          ) : null}
        </Toolbar>
      ) : null}
    </div>
  );
}
