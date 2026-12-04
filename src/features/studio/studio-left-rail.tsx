import { memo, useEffect, useRef, useState } from "react";
import {
  AirplaneTakeoffIcon,
  CaretDownIcon,
  CheckIcon,
  ChartPieIcon,
  DroneIcon,
  HandIcon,
  ListChecksIcon,
  PathIcon,
} from "@phosphor-icons/react";
import { Tabs, TabsList, TabsTab } from "skytrack-ui/tabs";
import { Toolbar, ToolbarButton, ToolbarGroup } from "skytrack-ui/toolbar";
import { Separator } from "skytrack-ui/separator";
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
  ExclusionIcon,
  InclusionIcon,
} from "@/ui/components/custom-icons";
import {
  AccountMenu,
  type AccountMenuPanel,
  type AccountMenuProfile,
} from "@/ui/components/account-menu";
import type { ThemePreference } from "@/shared/theme-preference";
import { ToolButton } from "@/features/design/controls/design-controls";
import type { SceneTool, ZoneTool } from "@/domain/mission-model";

export type AppTab = "plan" | "fly" | "report";

const APP_TABS: { id: AppTab; label: string; hint: string }[] = [
  { id: "plan", label: "Plan", hint: "Mission planner" },
  { id: "fly", label: "Fly", hint: "Flight monitoring" },
  { id: "report", label: "Report", hint: "Mission reports" },
];

const APP_TAB_ICONS = {
  plan: ListChecksIcon,
  fly: DroneIcon,
  report: ChartPieIcon,
} as const;

interface StudioLeftRailProps {
  appTab: AppTab;
  orientation: "horizontal" | "vertical";
  stageIsDesign: boolean;
  tool: SceneTool;
  zoneMode: ZoneTool;
  onAppTabChange: (tab: AppTab) => void;
  onToolChange: (tool: SceneTool) => void;
  onZoneModeChange: (tool: ZoneTool) => void;
  onClearPending: () => void;
  onClearDraftCursor: () => void;
  onClearDraftClosure: () => void;
  onSetPolygon: () => void;
  onAnnounce: (message: string) => void;
  accountProfile: AccountMenuProfile;
  themePreference: ThemePreference;
  onOpenAccountPanel: (panel: AccountMenuPanel) => void;
  onUpdateThemePreference: (preference: ThemePreference) => void;
}

function StudioLeftRail({
  appTab,
  orientation,
  stageIsDesign,
  tool,
  zoneMode,
  onAppTabChange,
  onToolChange,
  onZoneModeChange,
  onClearPending,
  onClearDraftCursor,
  onClearDraftClosure,
  onSetPolygon,
  onAnnounce,
  accountProfile,
  themePreference,
  onOpenAccountPanel,
  onUpdateThemePreference,
}: StudioLeftRailProps) {
  const resetDraft = () => {
    onClearPending();
    onClearDraftCursor();
    onClearDraftClosure();
  };

  return (
    <aside
      className=" [@media_(max-width:_61.25rem)]:flex-[0_0_auto] [@media_(max-width:_61.25rem)]:flex-col [@media_(max-width:_61.25rem)]:items-stretch [@media_(max-width:_61.25rem)]:gap-2 [@media_(max-width:_61.25rem)]:[border-right:none] [@media_(max-width:_61.25rem)]:border-b [@media_(max-width:_61.25rem)]:border-b-border [@media_(max-width:_61.25rem)]:py-2 [@media_(max-width:_61.25rem)]:px-2.5 [@media_(max-width:_61.25rem)]:overflow-visible grow-0 shrink-0 basis-14 flex flex-col items-center gap-3 py-2 px-0 border-r border-r-border bg-(--card) overflow-y-auto"
      aria-label="Mission navigation and tools"
    >
      <Tabs
        value={appTab}
        onValueChange={(value: unknown) => {
          const next = String(value) as AppTab;
          if (next !== appTab) onAppTabChange(next);
        }}
        orientation={orientation}
      >
        <TabsList
          className="ms-apptabs data-[orientation=vertical]:h-auto flex flex-col items-stretch gap-0.5 rounded-(--radius) bg-transparent w-full p-0 [@media_(max-width:_61.25rem)]:flex-row [@media_(max-width:_61.25rem)]:items-center [@media_(max-width:_61.25rem)]:overflow-x-auto border-0!"
          aria-label="Mission workspace"
          variant="line"
        >
          {APP_TABS.map((tab) => {
            const TabIcon = APP_TAB_ICONS[tab.id];
            const selected = appTab === tab.id;
            return (
              <TabsTab
                key={tab.id}
                value={tab.id}
                id={`ms-apptab-${tab.id}`}
                aria-label={`${tab.label} — ${tab.hint}`}
                data-testid={`ms-apptab-${tab.id}`}
                className="in-[.ms-apptabs]:self-stretch in-[.ms-apptabs]:w-auto data-[orientation=vertical]:h-auto data-[orientation=vertical]:flex-none flex flex-col items-center gap-0.5 bg-transparent text-xs font-medium px-0.5 py-1.5 cursor-pointer [@media_(max-width:_61.25rem)]:flex-[0_0_auto] [@media_(max-width:_61.25rem)]:min-w-19"
              >
                <TabIcon
                  weight={selected ? "fill" : "regular"}
                  aria-hidden="true"
                  className="shrink-0 size-5"
                />
                <span className="text-xs">{tab.label}</span>
              </TabsTab>
            );
          })}
        </TabsList>
      </Tabs>
      <Toolbar
        orientation="vertical"
        aria-label="Mission tools"
        className="ms-rail-bottom [@media_(max-width:_61.25rem)]:mt-0 [@media_(max-width:_61.25rem)]:flex-row [@media_(max-width:_61.25rem)]:items-center [@media_(max-width:_61.25rem)]:justify-start [@media_(max-width:_61.25rem)]:overflow-x-auto [@media_(max-width:_61.25rem)]:pb-0.5 mt-auto flex flex-col items-center gap-2.5 [.ms-rail-bottom&]:bg-transparent [.ms-rail-bottom&]:[border:0] [.ms-rail-bottom&]:rounded-none [.ms-rail-bottom&]:p-0"
      >
        {appTab !== "report" ? (
          <>
            <ToolbarGroup
              aria-label="Draw tools"
              className=" [@media_(max-width:_61.25rem)]:flex-row [@media_(max-width:_61.25rem)]:items-center [@media_(max-width:_61.25rem)]:flex-[0_0_auto] flex flex-col items-center gap-1"
            >
          <ToolButton
            label="Cursor"
            hint="Select · Esc"
            active={tool === "select"}
            testid="ms-tool-select"
            onClick={() => {
              resetDraft();
              onToolChange("select");
            }}
            disabled={!stageIsDesign}
          >
            <HandIcon
              weight={tool === "select" ? "fill" : "regular"}
              aria-hidden="true"
            />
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
            disabled={!stageIsDesign}
          >
            <AirplaneTakeoffIcon
              weight={tool === "home" ? "fill" : "regular"}
              aria-hidden="true"
            />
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
            disabled={!stageIsDesign}
          >
            <PathIcon
              weight={tool === "route" ? "fill" : "regular"}
              aria-hidden="true"
            />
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
            disabled={!stageIsDesign}
          >
            <AreaIcon aria-hidden="true" />
          </ToolButton>
          <ZoneModeMenu
            tool={tool}
            zoneMode={zoneMode}
            disabled={!stageIsDesign}
            onSelect={onZoneModeChange}
          />
            </ToolbarGroup>
            <Separator
              orientation="horizontal"
              aria-hidden="true"
              className="w-8"
            />
          </>
        ) : null}
        <AccountMenu
          profile={accountProfile}
          themePreference={themePreference}
          onOpenPanel={onOpenAccountPanel}
          onUpdateThemePreference={onUpdateThemePreference}
          variant="studio"
        />
      </Toolbar>
    </aside>
  );
}

function ZoneModeMenu({
  tool,
  zoneMode,
  disabled,
  onSelect,
}: {
  tool: SceneTool;
  zoneMode: ZoneTool;
  disabled: boolean;
  onSelect: (mode: ZoneTool) => void;
}) {
  const [open, setOpen] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const active = tool === "avoid" || tool === "inclusion" || tool === "noLanding";
  const label = zoneMode === "avoid"
    ? "Exclusion zone"
    : zoneMode === "inclusion"
      ? "Inclusion zone"
      : "No landing zone";
  const ActiveIcon = zoneMode === "avoid"
    ? ExclusionIcon
    : zoneMode === "inclusion"
      ? InclusionIcon
      : AirplaneLandingSplashIcon;

  const clearCloseTimer = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = null;
  };
  const closeAfterPointerLeaves = () => {
    clearCloseTimer();
    closeTimer.current = setTimeout(() => setOpen(false), 180);
  };

  useEffect(() => () => clearCloseTimer(), []);

  const chooseMode = (value: string | null) => {
    if (value !== "avoid" && value !== "inclusion" && value !== "noLanding") return;
    onSelect(value);
    setOpen(false);
  };

  return (
    <Menu open={open} onOpenChange={setOpen}>
      <MenuTrigger
        type="button"
        disabled={disabled}
        aria-label={`Zone type — ${label}`}
        data-testid="ms-tool-zone-menu"
        onPointerEnter={() => {
          if (disabled) return;
          clearCloseTimer();
          setOpen(true);
        }}
        onPointerLeave={closeAfterPointerLeaves}
        render={
          <ToolbarButton
            type="button"
            render={<Toggle variant="brand" pressed={active} />}
            size="icon"
            isActivated={active}
            className="relative"
          />
        }
      >
        <ActiveIcon aria-hidden="true" />
        <CaretDownIcon aria-hidden="true" className="absolute right-0.5 bottom-0.5 size-3" />
      </MenuTrigger>
      <MenuPortal>
        <MenuPositioner side="right" align="start" sideOffset={4}>
          <MenuPopup
            className="w-52 p-1"
            aria-label="Zone type"
            onPointerEnter={clearCloseTimer}
            onPointerLeave={closeAfterPointerLeaves}
          >
            <MenuRadioGroup value={zoneMode} onValueChange={chooseMode}>
              <MenuRadioItem value="avoid" inset data-testid="ms-zone-option-exclusion">
                <MenuRadioItemIndicator>
                  <CheckIcon weight="bold" aria-hidden="true" />
                </MenuRadioItemIndicator>
                <ExclusionIcon aria-hidden="true" />
                Exclusion zone
              </MenuRadioItem>
              <MenuRadioItem value="inclusion" inset data-testid="ms-zone-option-inclusion">
                <MenuRadioItemIndicator>
                  <CheckIcon weight="bold" aria-hidden="true" />
                </MenuRadioItemIndicator>
                <InclusionIcon aria-hidden="true" />
                Inclusion zone
              </MenuRadioItem>
              <MenuRadioItem value="noLanding" inset data-testid="ms-zone-option-no-landing">
                <MenuRadioItemIndicator>
                  <CheckIcon weight="bold" aria-hidden="true" />
                </MenuRadioItemIndicator>
                <AirplaneLandingSplashIcon aria-hidden="true" />
                No landing zone
              </MenuRadioItem>
            </MenuRadioGroup>
          </MenuPopup>
        </MenuPositioner>
      </MenuPortal>
    </Menu>
  );
}

export default memo(StudioLeftRail);
