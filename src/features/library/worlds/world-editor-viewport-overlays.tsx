import type { RefObject } from "react";
import {
  CrosshairIcon,
  DroneIcon,
  MagnifyingGlassMinusIcon,
  MagnifyingGlassPlusIcon,
  StackIcon,
  XIcon,
} from "@phosphor-icons/react";
import { Button } from "skytrack-ui/button";
import {
  Popover,
  PopoverArrow,
  PopoverClose,
  PopoverPopup,
  PopoverPortal,
  PopoverPositioner,
  PopoverTrigger,
} from "skytrack-ui/popover";
import { Toolbar, ToolbarButton, ToolbarSeparator } from "skytrack-ui/toolbar";
import type { MissionBasemapStyle } from "@/shared/map-tiles";
import { BasemapPickerGrid } from "@/ui/components/basemap-picker-grid";
import { formatDistance, type UnitSystem } from "@/shared/measurement-units";
import { CompassCube, type MissionCubeSnap } from "@/ui/components/compass-cube";
import { CompassDial } from "@/ui/components/compass-dial";
import { SkyTooltip } from "@/ui/components/sky-tooltip";
import type { ViewportScaleReading } from "./world-editor-viewport-camera";

export function WorldEditorViewportOverlays({
  orientation,
  showCompassDial,
  showBasemapSwitcher = false,
  basemapStyle = "basic",
  onBasemapStyleChange,
  scaleReading,
  unitSystem,
  spawnPinRef,
  onSnap,
  onOrbitBy,
  onOrbitEnd,
  onResetNorth,
  onZoomIn,
  onZoomOut,
  onReset,
  onTopDown,
}: {
  orientation: { heading: number; pitch: number };
  showCompassDial: boolean;
  showBasemapSwitcher?: boolean;
  basemapStyle?: MissionBasemapStyle;
  onBasemapStyleChange?: (style: MissionBasemapStyle) => void;
  scaleReading: ViewportScaleReading | null;
  unitSystem: UnitSystem;
  spawnPinRef: RefObject<HTMLDivElement | null>;
  onSnap: (snap: MissionCubeSnap) => void;
  onOrbitBy: (dx: number, dy: number) => void;
  onOrbitEnd: () => void;
  onResetNorth: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onReset: () => void;
  onTopDown: () => void;
}) {
  const scaleLabel = scaleReading ? formatDistance(scaleReading.meters, unitSystem, 1) : null;
  return (
    <>
      <CompassCube
        heading={orientation.heading}
        pitch={orientation.pitch}
        interactive
        onSnap={onSnap}
        onOrbitBy={onOrbitBy}
        onOrbitEnd={onOrbitEnd}
      />
      <div
        ref={spawnPinRef}
        aria-hidden="true"
        data-testid="world-spawn-pin"
        className="pointer-events-none absolute left-0 top-0 z-10 flex flex-col items-center opacity-0 transition-opacity duration-100"
      >
        <span className="flex size-8 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md ring-2 ring-white/90">
          <DroneIcon aria-hidden="true" weight="fill" className="size-4" />
        </span>
        <span className="-mt-1 size-2.5 rotate-45 bg-primary shadow-sm ring-1 ring-white/70 [clip-path:polygon(100%_0,100%_100%,0_100%)]" />
      </div>
      {scaleReading && scaleLabel ? (
        <div
          aria-label={`Viewport scale ${scaleLabel}`}
          className="pointer-events-none absolute bottom-4 left-4 z-10 flex flex-col items-start gap-0.5 text-xs font-semibold text-white [text-shadow:0_1px_3px_#000,0_0_5px_#000]"
          data-testid="world-viewport-scale"
          role="img"
        >
          <span>{scaleLabel}</span>
          <span
            className="relative h-2 border-b-2 border-white before:absolute before:bottom-0 before:left-0 before:h-2 before:border-l-2 before:border-white after:absolute after:right-0 after:bottom-0 after:h-2 after:border-r-2 after:border-white"
            style={{ width: `${scaleReading.width}px` }}
          />
        </div>
      ) : null}
      <div className="pointer-events-auto absolute bottom-3 right-3 z-10 flex flex-col justify-center items-center gap-2">
        <Toolbar orientation="vertical" aria-label="World viewport controls">
          <ToolbarButton size="icon" type="button" aria-label="Zoom in" title="Zoom in" onClick={onZoomIn}>
            <MagnifyingGlassPlusIcon aria-hidden="true" />
          </ToolbarButton>
          <ToolbarButton size="icon" type="button" aria-label="Zoom out" title="Zoom out" onClick={onZoomOut}>
            <MagnifyingGlassMinusIcon aria-hidden="true" />
          </ToolbarButton>
          <ToolbarButton size="icon" type="button" aria-label="Reset view" title="Reset view" onClick={onReset}>
            <CrosshairIcon aria-hidden="true" />
          </ToolbarButton>
          <ToolbarSeparator className="mx-0" />
          <ToolbarButton size="icon" type="button" aria-label="Top-down view" title="Top-down view" onClick={onTopDown}>
            2D
          </ToolbarButton>
        </Toolbar>
        {showBasemapSwitcher && onBasemapStyleChange ? (
          <Toolbar orientation="vertical" aria-label="2D basemap style">
            <Popover>
              <PopoverTrigger
                aria-label="Basemap settings"
                title="Basemap settings"
                data-testid="world-basemap-trigger"
                render={
                  <ToolbarButton type="button" size="icon">
                    <StackIcon aria-hidden="true" />
                  </ToolbarButton>
                }
              />
              <PopoverPortal>
                <PopoverPositioner side="left" align="end" sideOffset={8}>
                  <PopoverPopup
                    className="flex w-90 max-h-[min(80vh,35rem)] flex-col gap-4 overflow-y-auto rounded-(--radius) border border-(--border) bg-card p-4 text-foreground shadow-lg"
                    data-testid="world-basemap-popup"
                  >
                    <PopoverArrow />
                    <div className="h6 flex items-center justify-between">
                      Basemap
                      <SkyTooltip>
                        <PopoverClose
                          render={
                            <Button
                              className="relative! top-0! right-0!"
                              size="icon-sm"
                              variant="ghost"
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
                      testidPrefix="world-basemap"
                    />
                  </PopoverPopup>
                </PopoverPositioner>
              </PopoverPortal>
            </Popover>
          </Toolbar>
        ) : null}
        {showCompassDial ? (
          <CompassDial
            heading={orientation.heading}
            interactive
            onOrbitBy={onOrbitBy}
            onOrbitEnd={onOrbitEnd}
            onResetNorth={onResetNorth}
            // className='absolute bottom-3 right-16 z-10'
          />
        ) : null}
      </div>
    </>
  );
}
