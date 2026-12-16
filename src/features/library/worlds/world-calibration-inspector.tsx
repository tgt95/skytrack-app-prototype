import { ArrowRightIcon } from "@phosphor-icons/react";
import { Button } from "skytrack-ui/button";
import { TabsPanel } from "skytrack-ui/tabs";
import { WorkbenchInspectorFrame } from "@/ui/layout/workbench-shell";
import type { WorldCalibrationInspectorProps, WorldCalibrationStep } from "./world-calibration-inspector-types";
import { WorldCalibrationGroundPanel } from "./world-calibration-ground-panel";
import { WorldCalibrationLocationPanel } from "./world-calibration-location-panel";
import { WorldCalibrationOverviewPanel, OverviewRevisionBadge } from "./world-calibration-overview-panel";
import { WorldCalibrationScalePanel } from "./world-calibration-scale-panel";
import { WorldCalibrationSpawnPanel } from "./world-calibration-spawn-panel";

export type { WorldCalibrationStep, WorldTransformMode } from "./world-calibration-inspector-types";
export type { WorldCalibrationInspectorProps } from "./world-calibration-inspector-types";

const STEP_LABELS: Record<WorldCalibrationStep, string> = {
  overview: "Overview",
  ground: "Ground",
  scale: "Scale",
  location: "Location",
  spawn: "Spawn",
};

export function WorldCalibrationInspector(props: WorldCalibrationInspectorProps) {
  const { step, world, params, baseline, dirty, saved, saving, saveError, onStep, onChange, onSave, onResetScale } =
    props;
  const header = (
    <div
      role="group"
      aria-labelledby="world-inspector-heading"
      className="flex shrink-0 items-start justify-between gap-3 border-b border-border bg-card p-5"
    >
      <div className="min-w-0">
        <h2 id="world-inspector-heading" className="h4 m-0">
          {STEP_LABELS[step]}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">{stepDescription(step)}</p>
      </div>
      {step === "overview" ? <OverviewRevisionBadge revision={world.activeRevision ?? 1} /> : null}
    </div>
  );
  const body = (
    <div className="w-full min-w-0 gap-0 p-5 text-inherit leading-normal">
      <TabsPanel value="overview">
        <WorldCalibrationOverviewPanel {...props} />
      </TabsPanel>
      <TabsPanel value="ground">
        <WorldCalibrationGroundPanel {...props} />
      </TabsPanel>
      <TabsPanel value="scale">
        <WorldCalibrationScalePanel {...props} />
      </TabsPanel>
      <TabsPanel value="location">
        <WorldCalibrationLocationPanel {...props} />
      </TabsPanel>
      <TabsPanel value="spawn">
        <WorldCalibrationSpawnPanel {...props} />
      </TabsPanel>
    </div>
  );
  const footer = (
    <div role="group" aria-label="Step actions" className="shrink-0 border-t border-border bg-card p-4">
      <div className="mb-3 flex items-center justify-between text-xs text-muted-foreground">
        <span>{step === "overview" ? `Revision ${world.activeRevision ?? 1}` : stepProgress(step)}</span>
        {step !== "spawn" && step !== "overview" ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="inline-flex items-center gap-1 px-1"
            onClick={() => onStep(nextStep(step))}
          >
            Next <ArrowRightIcon aria-hidden="true" />
          </Button>
        ) : null}
      </div>
      <div className="flex items-center justify-between gap-3">
        <Button
          variant="outline"
          disabled={step === "overview" || !stepDiffers(step, params, baseline)}
          onClick={() => {
            onChange(resetStep(step, params, baseline));
            if (step === "scale") onResetScale();
          }}
        >
          Reset
        </Button>
        {saveError ? (
          <span className="min-w-0 truncate text-xs text-destructive" role="alert">
            {saveError}
          </span>
        ) : (
          <span className="min-w-0 truncate text-xs text-muted-foreground">
            {dirty ? "Unsaved changes" : saved ? "Saved" : `${STEP_LABELS[step]} calibration`}
          </span>
        )}
        <Button disabled={!dirty || saving} onClick={onSave}>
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
    ground: "Align terrain elevation, tilt, and local axes.",
    scale: "Measure known landmarks to calibrate real-world scale.",
    location: "Set the geographic origin and align true north.",
    spawn: "Place the default takeoff position on the World surface.",
  }[step];
}

function stepProgress(step: WorldCalibrationStep) {
  const order: WorldCalibrationStep[] = ["ground", "scale", "location", "spawn"];
  return `Step ${order.indexOf(step) + 1} of ${order.length}`;
}

function nextStep(step: WorldCalibrationStep): WorldCalibrationStep {
  const order: WorldCalibrationStep[] = ["ground", "scale", "location", "spawn"];
  return order[Math.min(order.indexOf(step) + 1, order.length - 1)] ?? "spawn";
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
      selectedCandidateId: baseline.selectedCandidateId,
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
  if (step === "ground")
    return [
      "groundOffsetX",
      "groundOffsetY",
      "groundOffsetZ",
      "groundRollDeg",
      "groundTiltDeg",
      "groundYawDeg",
      "selectedCandidateId",
    ].some((key) => params[key as keyof typeof params] !== baseline[key as keyof typeof baseline]);
  if (step === "scale")
    return (
      params.scale !== baseline.scale ||
      params.scaleRealDistanceM !== baseline.scaleRealDistanceM ||
      JSON.stringify(params.scalePointsM) !== JSON.stringify(baseline.scalePointsM)
    );
  if (step === "location") return JSON.stringify(params.geo) !== JSON.stringify(baseline.geo);
  if (step === "spawn")
    return (
      JSON.stringify(params.spawnM) !== JSON.stringify(baseline.spawnM) ||
      params.spawnHasCollision !== baseline.spawnHasCollision
    );
  return false;
}
