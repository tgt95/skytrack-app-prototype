import {
  AirplaneTakeoffIcon,
  ArrowUUpLeftIcon,
  ArrowUUpRightIcon,
  ChartLineUpIcon,
  ListBulletsIcon,
  MapPinIcon,
} from "@phosphor-icons/react";
import { TabsList, TabsTab } from "skytrack-ui/tabs";
import { Toolbar, ToolbarButton } from "skytrack-ui/toolbar";
import type { WorldRevisionParams } from "@/domain/world-management";
import { SkyTooltip } from "@/ui/components/sky-tooltip";
import { StackGridIcon } from "@/ui/components/custom-icons";
import { WorkbenchLeftRail } from "@/ui/layout/workbench-chrome";
import type { WorldCalibrationStep } from "./world-calibration-inspector-types";
import { isWorldCalibrationStepDirty } from "./world-calibration-workspace-utils";

const RAIL = [
  { id: "overview", label: "Overview", icon: ListBulletsIcon },
  { id: "ground", label: "Ground", icon: StackGridIcon },
  { id: "location", label: "Location", icon: MapPinIcon },
  { id: "scale", label: "Scale", icon: ChartLineUpIcon },
  { id: "spawn", label: "Take off", icon: AirplaneTakeoffIcon },
] as const;

export function WorldCalibrationLeftRail({
  step,
  params,
  baseline,
  canUndo,
  canRedo,
  calibrationDisabled = false,
  onUndo,
  onRedo,
}: {
  step: WorldCalibrationStep;
  params: WorldRevisionParams;
  baseline: WorldRevisionParams;
  canUndo: boolean;
  canRedo: boolean;
  calibrationDisabled?: boolean;
  onUndo: () => void;
  onRedo: () => void;
}) {
  const showHistory = !calibrationDisabled && step !== "overview" && (canUndo || canRedo);

  return (
    <WorkbenchLeftRail className="justify-between gap-3">
      <nav aria-label="World calibration steps" className="flex w-full flex-col items-center gap-2">
        <TabsList
          aria-label="World calibration steps"
          variant="line"
          width="full"
          className="ms-world-steps data-[orientation=vertical]:h-auto flex w-full flex-col items-stretch gap-0.5 rounded-none border-0 bg-transparent p-0"
        >
          {RAIL.map(({ id, label, icon: Icon }) => {
            const stepDirty = !calibrationDisabled && isWorldCalibrationStepDirty(id, params, baseline);
            const disabled = Boolean(calibrationDisabled && id !== "overview");
            return (
              <TabsTab
                key={id}
                value={id}
                disabled={disabled}
                aria-label={`${label}${stepDirty ? ", unsaved changes" : ""}`}
                data-testid={`world-step-${id}`}
                className="relative h-auto min-h-[58px] w-full flex-none flex-col gap-0.5 rounded-none px-0.5 py-1.5 text-xs"
              >
                <Icon aria-hidden="true" weight={step === id ? "fill" : "regular"} className="size-5" />
                <span>{label}</span>
                {stepDirty ? (
                  <span aria-hidden="true" className="absolute right-2 top-2 size-1.5 rounded-full bg-warning" />
                ) : null}
              </TabsTab>
            );
          })}
        </TabsList>
      </nav>
      {showHistory ? (
        <div className="flex w-full justify-center">
          <Toolbar orientation="vertical" aria-label="Revision history actions" className="border-0 bg-transparent p-0">
            <SkyTooltip side="right">
              <ToolbarButton
                type="button"
                size="icon"
                aria-label="Undo"
                data-testid="world-undo"
                disabled={!canUndo}
                onClick={onUndo}
              >
                <ArrowUUpLeftIcon aria-hidden="true" />
              </ToolbarButton>
            </SkyTooltip>
            <SkyTooltip side="right">
              <ToolbarButton
                type="button"
                size="icon"
                aria-label="Redo"
                data-testid="world-redo"
                disabled={!canRedo}
                onClick={onRedo}
              >
                <ArrowUUpRightIcon aria-hidden="true" />
              </ToolbarButton>
            </SkyTooltip>
          </Toolbar>
        </div>
      ) : null}
    </WorkbenchLeftRail>
  );
}
