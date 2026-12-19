import { Button } from "skytrack-ui/button";
import { TabsPanel } from "skytrack-ui/tabs";
import { WorkbenchInspectorFrame } from "@/ui/layout/workbench-shell";
import type { WorldCalibrationInspectorProps, WorldCalibrationStep } from "./world-calibration-inspector-types";
import { WorldCalibrationGroundPanel } from "./world-calibration-ground-panel";
import { WorldCalibrationLocationPanel } from "./world-calibration-location-panel";
import { WorldCalibrationOverviewPanel } from "./world-calibration-overview-panel";
import { WorldCalibrationScalePanel } from "./world-calibration-scale-panel";
import { WorldCalibrationSpawnPanel } from "./world-calibration-spawn-panel";
import { isWorldCalibrationStepDirty } from "./world-calibration-workspace-utils";

export type { WorldCalibrationStep } from "./world-calibration-inspector-types";
export type { WorldCalibrationInspectorProps } from "./world-calibration-inspector-types";

const STEP_LABELS: Record<WorldCalibrationStep, string> = {
  overview: "Overview",
  ground: "Ground",
  location: "Location",
  scale: "Scale",
  spawn: "Take off",
};

export function WorldCalibrationInspector(props: WorldCalibrationInspectorProps) {
  const {
    step,
    readOnly = false,
    params,
    baseline,
    dirty,
    saved,
    saving,
    saveError,
    onChange,
    onSave,
    onResetScale,
  } = props;
  const description = stepDescription(step);
  const header =
    step === "overview" ? null : (
      <div
        role="group"
        aria-labelledby="world-inspector-heading"
        className="flex shrink-0 items-start justify-between gap-3 border-b border-border bg-card py-4 px-6"
      >
        <div className="min-w-0">
          <div id="world-inspector-heading" className="h3 m-0">
            {STEP_LABELS[step]}
          </div>
          {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
        </div>
      </div>
    );
  const body = (
    <div className="w-full min-w-0">
      <TabsPanel value="overview">
        <WorldCalibrationOverviewPanel {...props} />
      </TabsPanel>
      <TabsPanel value="ground">
        <WorldCalibrationGroundPanel {...props} />
      </TabsPanel>
      <TabsPanel value="location">
        <WorldCalibrationLocationPanel {...props} />
      </TabsPanel>
      <TabsPanel value="scale">
        <WorldCalibrationScalePanel {...props} />
      </TabsPanel>
      <TabsPanel value="spawn">
        <WorldCalibrationSpawnPanel {...props} />
      </TabsPanel>
    </div>
  );
  const footer =
    step === "overview" || readOnly ? undefined : (
      <div role="group" aria-label="Step actions" className="shrink-0 border-t border-border bg-card p-4">
        <div className="flex items-center justify-end gap-3">
          {saveError ? (
            <span className="mr-auto min-w-0 truncate text-xs text-destructive" role="alert" title={saveError}>
              {saveError}
            </span>
          ) : null}
          <Button
            size="default"
            variant="outline"
            disabled={!stepDiffers(step, params, baseline)}
            onClick={() => {
              onChange(resetStep(step, params, baseline));
              if (step === "scale") onResetScale();
            }}
            data-testid="world-inspector-reset"
          >
            Reset
          </Button>
          <Button size="default" disabled={!dirty || saving} onClick={onSave} data-testid="world-inspector-save">
            {saving ? "Saving…" : saved && !dirty ? "Saved" : "Save"}
          </Button>
        </div>
      </div>
    );
  return <WorkbenchInspectorFrame header={header} body={body} footer={footer} />;
}

function stepDescription(step: WorldCalibrationStep) {
  return {
    overview: "World metadata and active calibration.",
    ground: "Adjust position and rotation to align the 3D terrain.",
    location: "",
    scale: "",
    spawn: "",
  }[step];
}

function resetStep(
  step: WorldCalibrationStep,
  current: WorldCalibrationInspectorProps["params"],
  baseline: WorldCalibrationInspectorProps["baseline"],
) {
  if (step === "ground")
    return {
      ...current,
      groundOffsetX: baseline.groundOffsetX,
      groundOffsetY: baseline.groundOffsetY,
      groundOffsetZ: baseline.groundOffsetZ,
      groundRollDeg: baseline.groundRollDeg,
      groundTiltDeg: baseline.groundTiltDeg,
      groundYawDeg: baseline.groundYawDeg,
    };
  if (step === "scale")
    return {
      ...current,
      scale: baseline.scale,
      scalePointsM: baseline.scalePointsM,
      scaleRealDistanceM: baseline.scaleRealDistanceM,
    };
  if (step === "location") return { ...current, geo: baseline.geo };
  if (step === "spawn") return { ...current, spawnM: baseline.spawnM, spawnHasCollision: baseline.spawnHasCollision };
  return current;
}

function stepDiffers(
  step: WorldCalibrationStep,
  params: WorldCalibrationInspectorProps["params"],
  baseline: WorldCalibrationInspectorProps["baseline"],
) {
  return isWorldCalibrationStepDirty(step, params, baseline);
}
