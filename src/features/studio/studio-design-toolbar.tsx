import { useState } from "react";
import {
  AirplaneTakeoffIcon,
  ArrowCounterClockwiseIcon,
  CaretDownIcon,
  CheckIcon,
  CursorIcon,
  PathIcon,
} from "@phosphor-icons/react";
import { Toolbar, ToolbarButton, ToolbarGroup } from "skytrack-ui/toolbar";
import { Toggle } from "skytrack-ui/toggle";
import {
  Menu,
  MenuPortal,
  MenuPositioner,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuRadioItemIndicator,
  MenuTrigger,
} from "skytrack-ui/menu";
import { AreaIcon } from "@/ui/components/icons";
import {
  AirplaneLandingSplashIcon,
  ArrowFatDownAreaIcon,
  ExclusionIcon,
  InclusionIcon,
} from "@/ui/components/custom-icons";
import { ToolButton } from "@/features/design/controls/design-controls";
import { SkyTooltip } from "@/ui/components/sky-tooltip";
import {
  Tooltip,
  TooltipArrow,
  TooltipPopup,
  TooltipPortal,
  TooltipPositioner,
  TooltipProvider,
  TooltipTrigger,
} from "skytrack-ui/tooltip";
import { MISSION_DRONE_COLOR_HEX, type MissionDroneEntry, type SceneTool, type ZoneTool } from "@/domain/mission-model";

export interface StudioDesignToolbarProps {
  tool: SceneTool;
  zoneMode: ZoneTool;
  drones?: MissionDroneEntry[];
  homeTargetDroneId?: string | null;
  onHomeTargetDroneChange?: (droneId: string) => void;
  landTargetDroneId?: string | null;
  onLandTargetDroneChange?: (droneId: string) => void;
  onClearDroneLand?: (droneId: string) => void;
  onToolChange: (tool: SceneTool) => void;
  onZoneModeChange: (tool: ZoneTool) => void;
  onClearPending: () => void;
  onClearDraftCursor: () => void;
  onClearDraftClosure: () => void;
  onSetPolygon: () => void;
  onAnnounce: (message: string) => void;
}

export function StudioDesignToolbar({
  tool,
  zoneMode,
  drones = [],
  homeTargetDroneId = null,
  onHomeTargetDroneChange,
  landTargetDroneId = null,
  onLandTargetDroneChange,
  onClearDroneLand,
  onToolChange,
  onZoneModeChange,
  onClearPending,
  onClearDraftCursor,
  onClearDraftClosure,
  onSetPolygon,
  onAnnounce,
}: StudioDesignToolbarProps) {
  const resetDraft = () => {
    onClearPending();
    onClearDraftCursor();
    onClearDraftClosure();
  };
  const activeHomeDrone =
    (homeTargetDroneId && drones.find((drone) => drone.id === homeTargetDroneId)) || drones[0] || null;
  const activeLandDrone =
    (landTargetDroneId && drones.find((drone) => drone.id === landTargetDroneId)) || drones[0] || null;
  const showHomeDronePicker = tool === "home" && drones.length > 1;
  const showLandDronePicker = tool === "land" && drones.length > 1;

  return (
    <div className="relative flex items-start gap-2">
      <Toolbar
        orientation="vertical"
        aria-label="Mission tools"
        data-testid="ms-design-tools-toolbar"
        className="flex flex-col items-center gap-2.5 rounded-(--radius) border border-border bg-background p-1 shadow-md"
      >
        <ToolbarGroup aria-label="Draw tools" className="flex flex-col items-center gap-1">
          <ToolButton
            label="Cursor"
            hint="Select · Esc"
            active={tool === "select"}
            testid="ms-tool-select"
            onClick={() => {
              resetDraft();
              onToolChange("select");
            }}
          >
            <CursorIcon weight={tool === "select" ? "fill" : "regular"} aria-hidden="true" />
          </ToolButton>
          <ToolButton
            label="Take-off point"
            hint={
              drones.length > 1 && activeHomeDrone
                ? `H · Click map to place Take-off for ${activeHomeDrone.name}`
                : "H · Click map to place drone Take-off"
            }
            active={tool === "home"}
            testid="ms-tool-home"
            onClick={() => {
              resetDraft();
              onToolChange("home");
              if (drones.length > 1 && activeHomeDrone) {
                onAnnounce(`Select a drone, then click the map to place Take-off for ${activeHomeDrone.name}.`);
              } else {
                onAnnounce("Click the map to place the drone Take-off point.");
              }
            }}
          >
            <AirplaneTakeoffIcon weight={tool === "home" ? "fill" : "regular"} aria-hidden="true" />
          </ToolButton>
          <ToolButton
            label="Land point"
            hint={
              drones.length > 1 && activeLandDrone
                ? `L · Click map to place Land point for ${activeLandDrone.name} (defaults to Take-off)`
                : "L · Click map to place Land point (defaults to Take-off)"
            }
            active={tool === "land"}
            testid="ms-tool-land"
            onClick={() => {
              resetDraft();
              onToolChange("land");
              if (drones.length > 1 && activeLandDrone) {
                onAnnounce(
                  `Select a drone, then click the map to place Land for ${activeLandDrone.name}. Leave unset to return Take-off.`,
                );
              } else {
                onAnnounce("Click the map to place a Land point, or leave unset to return Take-off.");
              }
            }}
          >
            <ArrowFatDownAreaIcon weight={tool === "land" ? "fill" : "regular"} aria-hidden="true" />
          </ToolButton>
          <ToolButton
            label="Route"
            hint="R"
            active={tool === "route"}
            testid="ms-tool-route"
            onClick={() => {
              resetDraft();
              onToolChange("route");
            }}
          >
            <PathIcon weight={tool === "route" ? "fill" : "regular"} aria-hidden="true" />
          </ToolButton>
          <ToolButton
            label="Area"
            hint="A"
            active={tool === "area"}
            testid="ms-tool-area"
            onClick={() => {
              resetDraft();
              onSetPolygon();
              onToolChange("area");
            }}
          >
            <AreaIcon aria-hidden="true" />
          </ToolButton>
          <ZoneModeMenu tool={tool} zoneMode={zoneMode} onSelect={onZoneModeChange} />
        </ToolbarGroup>
      </Toolbar>
      {showHomeDronePicker ? (
        <div
          className="mt-11 flex min-w-64 flex-col gap-1 rounded-(--radius) border border-border bg-background p-1.5 shadow-md"
          role="radiogroup"
          aria-label="Select drone to place Take-off point"
          data-testid="ms-home-drone-picker"
        >
          <span className="px-2 py-0.5 text-xs sub-heading">Place Take-off for</span>
          {drones.map((drone) => {
            const selected = activeHomeDrone?.id === drone.id;
            return (
              <button
                key={drone.id}
                type="button"
                role="radio"
                aria-checked={selected}
                data-testid={`ms-home-drone-option-${drone.id}`}
                onClick={() => {
                  onHomeTargetDroneChange?.(drone.id);
                  onAnnounce(`Click the map to place Take-off for ${drone.name}.`);
                }}
                className={[
                  "flex items-center justify-between gap-2 rounded-(--radius) px-2 py-1.5 text-left text-sm transition-colors",
                  selected
                    ? "bg-accent text-foreground font-medium"
                    : "text-muted-foreground hover:bg-muted/60 cursor-pointer",
                ].join(" ")}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className="size-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: MISSION_DRONE_COLOR_HEX[drone.colorToken] }}
                    aria-hidden="true"
                  />
                  <span className="truncate">{drone.name}</span>
                </span>
                {selected ? (
                  <CheckIcon weight="bold" className="size-3.5 shrink-0 text-success ml-1" aria-hidden="true" />
                ) : null}
              </button>
            );
          })}
          <button
            type="button"
            className="mt-0.5 rounded-(--radius) border-t border-border px-2 pt-1.5 pb-1 text-center text-sm cursor-pointer text-muted-foreground hover:text-foreground"
            data-testid="ms-home-drone-done"
            onClick={() => onToolChange("select")}
          >
            Done
          </button>
        </div>
      ) : null}
      {showLandDronePicker ? (
        <div
          className="mt-22 flex min-w-64 flex-col gap-1 rounded-(--radius) border border-border bg-background p-1.5 shadow-md"
          role="radiogroup"
          aria-label="Select drone to place Land point"
          data-testid="ms-land-drone-picker"
        >
          <span className="px-2 py-0.5 text-xs sub-heading">Place Land for</span>
          {drones.map((drone) => {
            const selected = activeLandDrone?.id === drone.id;
            const hasCustomLand = Boolean(drone.land);
            return (
              <div key={drone.id} className="flex items-center gap-1">
                <button
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  data-testid={`ms-land-drone-option-${drone.id}`}
                  onClick={() => {
                    onLandTargetDroneChange?.(drone.id);
                    onAnnounce(`Click the map to place Land for ${drone.name}.`);
                  }}
                  className={[
                    "flex min-w-0 flex-1 items-center justify-between gap-2 rounded-(--radius) px-2 py-1.5 text-left text-sm transition-colors",
                    selected
                      ? "bg-accent text-foreground font-medium"
                      : "text-muted-foreground hover:bg-muted/60 cursor-pointer",
                  ].join(" ")}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: MISSION_DRONE_COLOR_HEX[drone.colorToken] }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{drone.name}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1">
                    <span className="text-xs text-muted-foreground">{hasCustomLand ? "Custom" : "→ Take-off"}</span>
                    {selected ? (
                      <CheckIcon weight="bold" className="size-3.5 shrink-0 text-success ml-1" aria-hidden="true" />
                    ) : null}
                  </span>
                </button>
                {hasCustomLand ? (
                  <button
                    type="button"
                    aria-label={`Reset ${drone.name} land point to Take-off`}
                    title="Reset to Take-off"
                    data-testid={`ms-land-drone-reset-${drone.id}`}
                    onClick={() => onClearDroneLand?.(drone.id)}
                    className="grid size-7 shrink-0 place-items-center rounded-(--radius) text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                  >
                    <ArrowCounterClockwiseIcon className="size-3.5" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            );
          })}
          <button
            type="button"
            className="mt-0.5 rounded-(--radius) border-t border-border px-2 pt-1.5 pb-1 text-center text-sm cursor-pointer text-muted-foreground hover:text-foreground"
            data-testid="ms-land-drone-done"
            onClick={() => onToolChange("select")}
          >
            Done
          </button>
        </div>
      ) : null}
    </div>
  );
}

function ZoneModeMenu({
  tool,
  zoneMode,
  onSelect,
}: {
  tool: SceneTool;
  zoneMode: ZoneTool;
  onSelect: (mode: ZoneTool) => void;
}) {
  const [open, setOpen] = useState(false);
  const active = tool === "avoid" || tool === "inclusion" || tool === "noLanding";
  const label =
    zoneMode === "avoid" ? "Exclusion zone" : zoneMode === "inclusion" ? "Inclusion zone" : "No landing zone";
  const ActiveIcon =
    zoneMode === "avoid" ? ExclusionIcon : zoneMode === "inclusion" ? InclusionIcon : AirplaneLandingSplashIcon;

  const chooseMode = (value: string | null) => {
    if (value !== "avoid" && value !== "inclusion" && value !== "noLanding") return;
    onSelect(value);
    setOpen(false);
  };

  return (
    <div className="flex w-fit flex-col items-stretch gap-0" role="group" aria-label="Zone tool">
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger
            render={
              <ToolbarButton
                type="button"
                render={<Toggle variant="brand" pressed={active} />}
                size="icon"
                isActivated={active}
                aria-label={label}
                data-testid="ms-tool-zone"
                className="rounded-t-(--radius) rounded-b-none"
                onClick={() => onSelect(zoneMode)}
              />
            }
          >
            <ActiveIcon aria-hidden="true" weight={active ? "fill" : "regular"} />
          </TooltipTrigger>
          <TooltipPortal>
            <TooltipPositioner side="right" sideOffset={8}>
              <TooltipPopup>
                <TooltipArrow />
                {label}
              </TooltipPopup>
            </TooltipPositioner>
          </TooltipPortal>
        </Tooltip>
      </TooltipProvider>
      <Menu open={open} onOpenChange={setOpen}>
        <SkyTooltip>
          <MenuTrigger
            type="button"
            aria-label={`Choose zone type (current: ${label})`}
            title="Choose zone type"
            data-testid="ms-tool-zone-menu"
            render={
              <ToolbarButton
                type="button"
                size="icon"
                className={[
                  "h-4 min-h-0 w-full min-w-0 rounded-t-none rounded-b-(--radius) p-0 text-muted-foreground hover:bg-accent hover:text-foreground",
                  open ? "bg-accent text-foreground" : "",
                ].join(" ")}
              />
            }
          >
            <CaretDownIcon aria-hidden="true" className="size-3" />
          </MenuTrigger>
        </SkyTooltip>
        <MenuPortal>
          <MenuPositioner side="right" align="start" sideOffset={6}>
            <MenuPopup className="w-52 p-1" aria-label="Zone type">
              <MenuRadioGroup value={zoneMode} onValueChange={chooseMode}>
                <MenuRadioItem value="avoid" inset closeOnClick data-testid="ms-zone-option-exclusion">
                  <MenuRadioItemIndicator>
                    <CheckIcon weight="bold" aria-hidden="true" />
                  </MenuRadioItemIndicator>
                  <ExclusionIcon aria-hidden="true" weight={zoneMode === "avoid" ? "fill" : "regular"} />
                  Exclusion zone
                </MenuRadioItem>
                <MenuRadioItem value="inclusion" inset closeOnClick data-testid="ms-zone-option-inclusion">
                  <MenuRadioItemIndicator>
                    <CheckIcon weight="bold" aria-hidden="true" />
                  </MenuRadioItemIndicator>
                  <InclusionIcon aria-hidden="true" weight={zoneMode === "inclusion" ? "fill" : "regular"} />
                  Inclusion zone
                </MenuRadioItem>
                <MenuRadioItem value="noLanding" inset closeOnClick data-testid="ms-zone-option-no-landing">
                  <MenuRadioItemIndicator>
                    <CheckIcon weight="bold" aria-hidden="true" />
                  </MenuRadioItemIndicator>
                  <AirplaneLandingSplashIcon
                    aria-hidden="true"
                    weight={zoneMode === "noLanding" ? "fill" : "regular"}
                  />
                  No landing zone
                </MenuRadioItem>
              </MenuRadioGroup>
            </MenuPopup>
          </MenuPositioner>
        </MenuPortal>
      </Menu>
    </div>
  );
}
