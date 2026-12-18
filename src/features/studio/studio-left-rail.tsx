import { memo } from "react";
import { ChartPieIcon, DroneIcon, ListChecksIcon } from "@phosphor-icons/react";
import { Tabs, TabsList, TabsTab } from "skytrack-ui/tabs";
import { WorkbenchLeftRail } from "@/ui/layout/workbench-chrome";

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
  onAppTabChange: (tab: AppTab) => void;
}

function StudioLeftRail({ appTab, orientation, onAppTabChange }: StudioLeftRailProps) {
  return (
    <WorkbenchLeftRail
      className="[@media_(max-width:_61.25rem)]:h-auto [@media_(max-width:_61.25rem)]:w-full [@media_(max-width:_61.25rem)]:min-w-0 [@media_(max-width:_61.25rem)]:flex-[0_0_auto] [@media_(max-width:_61.25rem)]:flex-col [@media_(max-width:_61.25rem)]:items-stretch [@media_(max-width:_61.25rem)]:gap-2 [@media_(max-width:_61.25rem)]:[border-right:none] [@media_(max-width:_61.25rem)]:border-b [@media_(max-width:_61.25rem)]:border-b-border [@media_(max-width:_61.25rem)]:py-2 [@media_(max-width:_61.25rem)]:px-2.5 [@media_(max-width:_61.25rem)]:overflow-visible grow-0 basis-14 items-center gap-3"
      ariaLabel="Mission navigation"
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
                <TabIcon weight={selected ? "fill" : "regular"} aria-hidden="true" className="shrink-0 size-5" />
                <span className="text-xs">{tab.label}</span>
              </TabsTab>
            );
          })}
        </TabsList>
      </Tabs>
    </WorkbenchLeftRail>
  );
}

export default memo(StudioLeftRail);
