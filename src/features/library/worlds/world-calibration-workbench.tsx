import { Button, buttonVariants } from "skytrack-ui/button";
import {
  BoundingBoxIcon,
  CompassIcon,
  CubeIcon,
  MapPinIcon,
  RulerIcon,
  DiscordLogoIcon,
  GithubLogoIcon,
} from "@phosphor-icons/react";
import { WorkbenchShell } from "@/ui/layout/workbench-shell";
import { WorkbenchLeftRail, WorkbenchStatusBar } from "@/ui/layout/workbench-chrome";
import { Badge } from "skytrack-ui/badge";
import { Tabs, TabsList, TabsTab } from "skytrack-ui/tabs";
import { Toolbar, ToolbarButton, ToolbarGroup } from "skytrack-ui/toolbar";
import type { WorldGroundCandidate, WorldRevisionParams, WorldVec3 } from "@/domain/world-management";
import type { WorkspaceWorldRecord } from "@/features/library/database/workspace-resources-store";
import type {
  WorldCalibrationInspectorProps,
  WorldCalibrationStep,
  WorldTransformMode,
} from "./world-calibration-inspector-types";
import { WorldCalibrationInspector } from "./world-calibration-inspector";
import { WorldEditorViewport } from "./world-editor-viewport";
import { WorldCalibrationTopNavigation } from "./world-calibration-top-navigation";
import { isWorldCalibrationStepDirty } from "./world-calibration-workspace-utils";

const RAIL = [
  { id: "overview", label: "Overview", icon: CubeIcon },
  { id: "ground", label: "Ground", icon: BoundingBoxIcon },
  { id: "scale", label: "Scale", icon: RulerIcon },
  { id: "location", label: "Location", icon: CompassIcon },
  { id: "spawn", label: "Spawn", icon: MapPinIcon },
] as const;

export function WorldCalibrationWorkbench({
  world,
  missions,
  persist,
  step,
  params,
  baseline,
  history,
  dirty,
  saved,
  saving,
  saveError,
  candidates,
  detecting,
  detectError,
  scalePoints,
  scalePointTarget,
  realDistance,
  manualScaleFactor,
  transformMode,
  inspectorOpen,
  inspectorWidth,
  layer,
  badSpawn,
  onInspectorWidthChange,
  onToggleInspector,
  onStep,
  onBackToLibrary,
  onOpenRevision,
  onExportModel,
  onExportSdf,
  onSync,
  onUndo,
  onRedo,
  onChange,
  onDetect,
  onSelectCandidate,
  onPickScalePoint,
  onRealDistanceChange,
  onManualScaleFactorChange,
  onTransformModeChange,
  onCopyPath,
  onSave,
  onShortcuts,
  onResetScale,
  onGroundTransform,
  onSpawn,
  onPickPoint,
  onLayerChange,
}: {
  world: WorkspaceWorldRecord;
  missions: WorldCalibrationInspectorProps["missions"];
  persist: (world: WorkspaceWorldRecord) => boolean;
  step: WorldCalibrationStep;
  params: WorldRevisionParams;
  baseline: WorldRevisionParams;
  history: { past: unknown[]; present: WorldRevisionParams; future: unknown[] };
  dirty: boolean;
  saved: boolean;
  saving: boolean;
  saveError: string;
  candidates: WorldGroundCandidate[];
  detecting: boolean;
  detectError: string;
  scalePoints: WorldVec3[];
  scalePointTarget: 0 | 1;
  realDistance: number;
  manualScaleFactor: boolean;
  transformMode: WorldTransformMode;
  inspectorOpen: boolean;
  inspectorWidth: number;
  layer: "visual" | "collision";
  badSpawn: boolean;
  onInspectorWidthChange: (width: number) => void;
  onToggleInspector: () => void;
  onStep: (step: WorldCalibrationStep) => void;
  onBackToLibrary: () => void;
  onOpenRevision: (revision: number) => void;
  onExportModel: () => void;
  onExportSdf: () => void;
  onSync: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onChange: (params: WorldRevisionParams) => void;
  onDetect: () => void;
  onSelectCandidate: (candidate: WorldGroundCandidate) => void;
  onPickScalePoint: (index: 0 | 1) => void;
  onRealDistanceChange: (value: number) => void;
  onManualScaleFactorChange: (value: number) => void;
  onTransformModeChange: (mode: WorldTransformMode) => void;
  onCopyPath: () => void;
  onSave: () => void;
  onShortcuts: () => void;
  onResetScale: () => void;
  onGroundTransform: (value: Partial<WorldRevisionParams>) => void;
  onSpawn: (point: WorldVec3, hit: boolean) => void;
  onPickPoint: (point: WorldVec3) => void;
  onLayerChange: (layer: "visual" | "collision") => void;
}) {
  const geo = params.geo ?? { lat: 0, lon: 0, altM: 0, northDeg: 0 };
  const inspectorProps: WorldCalibrationInspectorProps = {
    step,
    world,
    params,
    baseline,
    revisions: world.revisions ?? [],
    missions,
    candidates,
    detecting,
    detectError,
    collision: params.spawnHasCollision && !badSpawn,
    scalePoints,
    scalePointTarget,
    realDistance,
    manualScaleFactor,
    transformMode,
    onChange,
    onStep,
    onDetect,
    onSelectCandidate,
    onPickScalePoint,
    onRealDistanceChange,
    onManualScaleFactorChange,
    onTransformModeChange,
    onOpenRevision,
    onCopyPath,
    onSave,
    onResetScale,
    dirty,
    saved,
    saving,
    saveError,
  };
  const topNavigation = (
    <WorldCalibrationTopNavigation
      world={world}
      dirty={dirty}
      saving={saving}
      canUndo={history.past.length > 0}
      canRedo={history.future.length > 0}
      persist={persist}
      onBackToWorlds={onBackToLibrary}
      onExportModel={onExportModel}
      onExportSdf={onExportSdf}
      onSync={onSync}
      onUndo={onUndo}
      onRedo={onRedo}
    />
  );
  const leftRail = (
    <WorkbenchLeftRail className="justify-between gap-3">
      <nav aria-label="World calibration steps" className="flex w-full flex-col items-center gap-2">
        <TabsList
          aria-label="World calibration steps"
          variant="line"
          width="full"
          className="ms-world-steps data-[orientation=vertical]:h-auto flex w-full flex-col items-stretch gap-0.5 rounded-none border-0 bg-transparent p-0"
        >
          {RAIL.map(({ id, label, icon: Icon }) => {
            const stepDirty = isWorldCalibrationStepDirty(id, params, baseline);
            return (
              <TabsTab
                key={id}
                value={id}
                aria-label={`${label}${stepDirty ? ", unsaved changes" : ""}`}
                data-testid={`world-step-${id}`}
                className="relative h-auto min-h-[58px] w-full flex-none flex-col gap-0.5 rounded-none px-0.5 py-1.5 text-xs data-active:text-primary"
              >
                <Icon aria-hidden="true" className="size-5" />
                <span>{label}</span>
                {stepDirty ? (
                  <span aria-hidden="true" className="absolute right-2 top-2 size-1.5 rounded-full bg-warning" />
                ) : null}
              </TabsTab>
            );
          })}
        </TabsList>
      </nav>
    </WorkbenchLeftRail>
  );
  const viewportToolbar = (
    <div className="pointer-events-auto absolute left-2.5 top-2.5 z-10">
      <Toolbar aria-label="World display layers" className="bg-background/75 backdrop-blur-sm dark:bg-background/70">
        {step === "location" ? (
          <ToolbarGroup aria-label="World layer">
            <ToolbarButton
              type="button"
              isActivated={layer === "visual"}
              aria-pressed={layer === "visual"}
              onClick={() => onLayerChange("visual")}
            >
              Visual
            </ToolbarButton>
            <ToolbarButton
              type="button"
              isActivated={layer === "collision"}
              aria-pressed={layer === "collision"}
              onClick={() => onLayerChange("collision")}
            >
              Collision
            </ToolbarButton>
          </ToolbarGroup>
        ) : step === "spawn" ? (
          <span className="px-2 text-xs font-medium">SPAWN</span>
        ) : step === "ground" ? (
          <span className="px-2 text-xs text-muted-foreground">
            {transformMode === "translate" ? "Move · W" : "Rotate · E"}
          </span>
        ) : null}
      </Toolbar>
    </div>
  );
  const viewport = (
    <section
      className="relative flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-canvas p-3"
      aria-label={`${world.name} World viewport`}
    >
      <h1 className="sr-only">{world.name}</h1>
      <div className="relative min-h-0 flex-1">
        <WorldEditorViewport
          world={world}
          params={params}
          mode="edit"
          step={step}
          fillViewport
          transformMode={transformMode}
          collision={layer === "collision"}
          scalePoints={scalePoints}
          groundCandidates={candidates}
          onGroundTransform={onGroundTransform}
          onSpawn={onSpawn}
          onPickPoint={onPickPoint}
        />
        <div className="pointer-events-none absolute bottom-7 left-7 flex items-center gap-2">
          <Badge
            className="rounded-(--radius)"
            count={`${(world.metrics?.collisionTriangles ?? 0).toLocaleString()} collision tris`}
            variant="subtle"
            size="sm"
          />
          <Badge
            className="rounded-(--radius)"
            count={`${params.scale.toFixed(3)}× scale`}
            variant="subtle"
            size="sm"
          />
        </div>
        {step === "location" ? (
          <CompassOverlay northDeg={geo.northDeg} />
        ) : (
          <div className="absolute right-16 top-3 rounded-(--radius) border border-border bg-background/75 px-3 py-2 text-xs text-muted-foreground backdrop-blur-sm dark:bg-background/70">
            TOP · +Z
          </div>
        )}
        {scalePointTarget === 1 && step === "scale" && scalePoints.length === 1 ? (
          <div className="absolute bottom-7 right-28 rounded-(--radius) border border-primary bg-background/75 px-3 py-2 text-xs backdrop-blur-sm dark:bg-background/70">
            Pick Point B
          </div>
        ) : null}
      </div>
    </section>
  );
  const statusBar = (
    <WorkbenchStatusBar
      height="fixed"
      ariaLabel="World status bar"
      dataTestId="world-statusbar"
      panelOpen={inspectorOpen}
      panelToggleAriaLabel={inspectorOpen ? "Hide inspector panel" : "Show inspector panel"}
      shortcutsLabel="Keyboard shortcuts"
      gestureItemGap="sm"
      onTogglePanel={onToggleInspector}
      onOpenShortcuts={onShortcuts}
      gestureHint={step === "ground" ? <span className="border-l border-border pl-3">W Move · E Rotate</span> : null}
      rightContent={
        <div className="flex flex-[0_0_auto] items-center gap-1" data-testid="ms-status-actions">
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Discord community"
            title="Join Discord"
            // onClick={() => onAnnounce('Discord community')}
          >
            <DiscordLogoIcon aria-hidden="true" weight="fill" />
          </Button>
          <a
            href="https://github.com/tgt95/skytrack-app-prototype"
            target="_blank"
            rel="noreferrer"
            aria-label="GitHub repository"
            title="GitHub repository"
            className={buttonVariants({ size: "icon-sm", variant: "ghost" })}
          >
            <GithubLogoIcon aria-hidden="true" weight="fill" />
          </a>
          <span className="mx-1 h-5 shrink-0 border-l border-border" aria-hidden="true" />
          <span
            className="inline-flex shrink-0 items-center text-muted-foreground whitespace-nowrap"
            aria-label="App version"
          >
            v1.2.59
          </span>
        </div>
      }
    />
  );
  return (
    <Tabs
      value={step}
      orientation="vertical"
      onValueChange={(value) => onStep(value as WorldCalibrationStep)}
      className="h-full min-h-0 bg-canvas text-foreground"
      data-testid="world-calibration-workspace"
    >
      <WorkbenchShell
        topNavigation={topNavigation}
        leftRail={leftRail}
        viewportToolbar={viewportToolbar}
        viewport={viewport}
        inspector={inspectorOpen ? <WorldCalibrationInspector {...inspectorProps} /> : undefined}
        statusBar={statusBar}
        inspectorOpen={inspectorOpen}
        inspectorWidth={inspectorWidth}
        onInspectorWidthChange={onInspectorWidthChange}
        inspectorAriaLabel="World inspector"
        className="h-full min-h-0 bg-canvas text-foreground"
      />
    </Tabs>
  );
}

function CompassOverlay({ northDeg }: { northDeg: number }) {
  return (
    <div
      className="pointer-events-none absolute bottom-7 right-7 flex size-[88px] flex-col items-center justify-center rounded-full border border-border bg-background/75 shadow-md backdrop-blur-sm dark:bg-background/70"
      aria-label={`North offset ${northDeg.toFixed(1)} degrees`}
    >
      <span className="absolute top-1 text-xs font-medium">N</span>
      <span className="text-primary" style={{ transform: `rotate(${northDeg}deg)` }} aria-hidden="true">
        ▲
      </span>
      <span className="absolute bottom-1 text-xs text-muted-foreground">{northDeg.toFixed(0)}°</span>
    </div>
  );
}
