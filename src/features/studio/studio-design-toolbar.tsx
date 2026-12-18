import { useState } from "react";
import { AirplaneTakeoffIcon, CaretDownIcon, CheckIcon, HandIcon, PathIcon } from "@phosphor-icons/react";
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
import { AirplaneLandingSplashIcon, ExclusionIcon, InclusionIcon } from "@/ui/components/custom-icons";
import { ToolButton } from "@/features/design/controls/design-controls";
import type { SceneTool, ZoneTool } from "@/domain/mission-model";

export interface StudioDesignToolbarProps {
  tool: SceneTool;
  zoneMode: ZoneTool;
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

  return (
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
          <HandIcon weight={tool === "select" ? "fill" : "regular"} aria-hidden="true" />
        </ToolButton>
        <ToolButton
          label="Home point"
          hint="H · Click map to place drone Home"
          active={tool === "home"}
          testid="ms-tool-home"
          onClick={() => {
            resetDraft();
            onToolChange("home");
            onAnnounce("Click the map to place the drone Home point.");
          }}
        >
          <AirplaneTakeoffIcon weight={tool === "home" ? "fill" : "regular"} aria-hidden="true" />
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
  };

  return (
    <Menu open={open} onOpenChange={setOpen}>
      <MenuTrigger
        type="button"
        aria-label={`Zone type — ${label}`}
        data-testid="ms-tool-zone-menu"
        onPointerEnter={() => setOpen(true)}
        render={
          <ToolbarButton
            type="button"
            render={<Toggle variant="brand" pressed={active} />}
            size="sm"
            isActivated={active}
            className="h-auto min-h-15 w-12 flex-col gap-1 px-1 py-1.5"
          />
        }
      >
        <ActiveIcon aria-hidden="true" weight={active ? "fill" : "regular"} />
        <CaretDownIcon aria-hidden="true" className="size-3" />
      </MenuTrigger>
      <MenuPortal>
        <MenuPositioner side="right" align="start" sideOffset={4}>
          <MenuPopup className="w-52 p-1" aria-label="Zone type">
            <MenuRadioGroup value={zoneMode} onValueChange={chooseMode}>
              <MenuRadioItem value="avoid" inset closeOnClick={false} data-testid="ms-zone-option-exclusion">
                <MenuRadioItemIndicator>
                  <CheckIcon weight="bold" aria-hidden="true" />
                </MenuRadioItemIndicator>
                <ExclusionIcon aria-hidden="true" weight={zoneMode === "avoid" ? "fill" : "regular"} />
                Exclusion zone
              </MenuRadioItem>
              <MenuRadioItem value="inclusion" inset closeOnClick={false} data-testid="ms-zone-option-inclusion">
                <MenuRadioItemIndicator>
                  <CheckIcon weight="bold" aria-hidden="true" />
                </MenuRadioItemIndicator>
                <InclusionIcon aria-hidden="true" weight={zoneMode === "inclusion" ? "fill" : "regular"} />
                Inclusion zone
              </MenuRadioItem>
              <MenuRadioItem value="noLanding" inset closeOnClick={false} data-testid="ms-zone-option-no-landing">
                <MenuRadioItemIndicator>
                  <CheckIcon weight="bold" aria-hidden="true" />
                </MenuRadioItemIndicator>
                <AirplaneLandingSplashIcon aria-hidden="true" weight={zoneMode === "noLanding" ? "fill" : "regular"} />
                No landing zone
              </MenuRadioItem>
            </MenuRadioGroup>
          </MenuPopup>
        </MenuPositioner>
      </MenuPortal>
    </Menu>
  );
}
