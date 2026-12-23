import { useRef } from "react";
import { Button, buttonVariants } from "skytrack-ui/button";
import { DiscordLogoIcon, GithubLogoIcon } from "@phosphor-icons/react";
import { WorkbenchShell } from "@/ui/layout/workbench-shell";
import { WorkbenchStatusBar, type WorkbenchTopBarAccount } from "@/ui/layout/workbench-chrome";
import { Tabs } from "skytrack-ui/tabs";
import { Toolbar, ToolbarButton, ToolbarGroup } from "skytrack-ui/toolbar";
import type { WorldRevisionParams, WorldVec3 } from "@/domain/world-management";
import type { MissionBasemapStyle } from "@/shared/map-tiles";
import type { WorkspaceWorldRecord } from "@/features/library/database/workspace-resources-store";
import type { WorldCalibrationInspectorProps, WorldCalibrationStep } from "./world-calibration-inspector-types";
import { WorldCalibrationInspector } from "./world-calibration-inspector";
import { WorldCalibrationLeftRail } from "./world-calibration-left-rail";
import { WorldEditorViewport } from "./world-editor-viewport";
import { WorldCalibrationTopNavigation } from "./world-calibration-top-navigation";
import { WorldReconstructionCanvas } from "./world-reconstruction-canvas";
import { isWorldReconstructionLocked } from "./world-reconstruction-simulation";

export function WorldCalibrationWorkbench({
  world,
  missions,
  account,
  step,
  readOnly = false,
  params,
  viewportParams,
  inspectorGroundProps,
  viewportGroundProps,
  baseline,
  history,
  dirty,
  saved,
  saving,
  saveError,
  scalePoints,
  scalePointTarget,
  realDistance,
  manualScaleFactor,
  inspectorOpen,
  inspectorWidth,
  layer,
  appliedBasemapGeo,
  basemapStyle,
  badSpawn,
  onInspectorWidthChange,
  onToggleInspector,
  onStep,
  onBackToLibrary,
  onEditName,
  onDeleteWorld,
  onOpenRevision,
  onExportModel,
  onExportSdf,
  onSync,
  onUndo,
  onRedo,
  onChange,
  onPickScalePoint,
  onRealDistanceChange,
  onManualScaleFactorChange,
  onCopyPath,
  onOpenFolder,
  onOpenMission,
  onOpenProject,
  onSave,
  onShortcuts,
  onResetScale,
  onGroundTransform,
  onSpawn,
  onPickPoint,
  onLayerChange,
  onApplyBasemap,
  onBasemapStyleChange,
  onRetryReconstruction,
  onCancelReconstruction,
}: {
  world: WorkspaceWorldRecord;
  missions: WorldCalibrationInspectorProps["missions"];
  account?: WorkbenchTopBarAccount;
  step: WorldCalibrationStep;
  readOnly?: boolean;
  params: WorldRevisionParams;
  viewportParams?: WorldRevisionParams;
  inspectorGroundProps: Partial<WorldCalibrationInspectorProps>;
  viewportGroundProps: {
    groundAlignActive?: boolean;
    groundAlignMode?: "plane" | "vertical" | "height";
    groundAlignPoints?: WorldVec3[];
    groundAlignFlip?: boolean;
    showGroundIntersection?: boolean;
    hideBasemap?: boolean;
    onShowGroundIntersectionChange?: (visible: boolean) => void;
    onHideBasemapChange?: (hidden: boolean) => void;
    onPickGroundPoint?: (point: WorldVec3, camera: WorldVec3) => void;
    onDragGroundPoint?: (index: number, point: WorldVec3) => void;
    onLoadedModelChange?: (loaded: import("three").Object3D | null) => void;
  };
  baseline: WorldRevisionParams;
  history: { past: unknown[]; present: WorldRevisionParams; future: unknown[] };
  dirty: boolean;
  saved: boolean;
  saving: boolean;
  saveError: string;
  scalePoints: WorldVec3[];
  scalePointTarget: 0 | 1;
  realDistance: number;
  manualScaleFactor: boolean;
  inspectorOpen: boolean;
  inspectorWidth: number;
  layer: "visual" | "collision";
  appliedBasemapGeo: { lat: number; lon: number } | null;
  basemapStyle: MissionBasemapStyle;
  badSpawn: boolean;
  onInspectorWidthChange: (width: number) => void;
  onToggleInspector: () => void;
  onStep: (step: WorldCalibrationStep) => void;
  onBackToLibrary: () => void;
  onEditName: () => void;
  onDeleteWorld: () => void;
  onOpenRevision: (revision: number) => void;
  onExportModel: () => void;
  onExportSdf: () => void;
  onSync: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onChange: (params: WorldRevisionParams) => void;
  onPickScalePoint: (index: 0 | 1) => void;
  onRealDistanceChange: (value: number) => void;
  onManualScaleFactorChange: (value: number) => void;
  onCopyPath: () => void;
  onOpenFolder: () => void;
  onOpenMission?: (mission: WorldCalibrationInspectorProps["missions"][number]) => void;
  onOpenProject?: (projectId: string) => void;
  onSave: () => void;
  onShortcuts: () => void;
  onResetScale: () => void;
  onGroundTransform: (value: Partial<WorldRevisionParams>) => void;
  onSpawn: (point: WorldVec3, hit: boolean) => void;
  onPickPoint: (point: WorldVec3) => void;
  onLayerChange: (layer: "visual" | "collision") => void;
  onApplyBasemap: (geo: { lat: number; lon: number } | null) => void;
  onBasemapStyleChange: (style: MissionBasemapStyle) => void;
  onRetryReconstruction?: () => void;
  onCancelReconstruction?: () => void;
}) {
  const reconstructionLocked = isWorldReconstructionLocked(world);
  const centerGroundRef = useRef<(() => Pick<WorldRevisionParams, "groundOffsetX" | "groundOffsetY"> | null) | null>(
    null,
  );
  const inspectorProps: WorldCalibrationInspectorProps = {
    ...inspectorGroundProps,
    step,
    readOnly,
    world,
    currentUserName: account?.profile.name,
    params,
    baseline,
    revisions: world.revisions ?? [],
    missions,
    collision: params.spawnHasCollision && !badSpawn,
    scalePoints,
    scalePointTarget,
    realDistance,
    manualScaleFactor,
    onChange,
    onStep,
    onPickScalePoint,
    onRealDistanceChange,
    onManualScaleFactorChange,
    onOpenRevision,
    onCopyPath,
    onOpenFolder,
    onOpenMission,
    onOpenProject,
    onSave,
    onResetScale,
    onCenterGround: () => onGroundTransform(centerGroundRef.current?.() ?? { groundOffsetX: 0, groundOffsetY: 0 }),
    dirty,
    saved,
    saving,
    saveError,
    appliedBasemapGeo,
    basemapStyle,
    onApplyBasemap,
  };
  const topNavigation = (
    <WorldCalibrationTopNavigation
      world={world}
      account={account}
      rightPane={{ open: inspectorOpen, onToggle: onToggleInspector }}
      dirty={dirty}
      saving={saving}
      readOnly={readOnly}
      reconstructionLocked={reconstructionLocked}
      onBackToWorlds={onBackToLibrary}
      onEditName={onEditName}
      onDeleteWorld={onDeleteWorld}
      onExportModel={onExportModel}
      onExportSdf={onExportSdf}
      onSync={onSync}
    />
  );
  const leftRail = (
    <WorldCalibrationLeftRail
      step={step}
      params={params}
      baseline={baseline}
      canUndo={!readOnly && history.past.length > 0}
      canRedo={!readOnly && history.future.length > 0}
      calibrationDisabled={reconstructionLocked}
      onUndo={onUndo}
      onRedo={onRedo}
    />
  );
  const viewportToolbar = reconstructionLocked ? undefined : (
    <div className="pointer-events-auto absolute left-2.5 top-2.5 z-10">
      <Toolbar aria-label="World display layers">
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
            data-testid="world-collision-tab"
          >
            {`Collision (${(world.metrics?.collisionTriangles ?? 0).toLocaleString()} layers)`}
          </ToolbarButton>
        </ToolbarGroup>
      </Toolbar>
    </div>
  );
  const viewport = (
    <section
      className="relative flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-canvas"
      aria-label={`${world.name} World viewport`}
    >
      <h1 className="sr-only">{world.name}</h1>
      <div className="relative min-h-0 flex-1">
        {reconstructionLocked ? (
          <WorldReconstructionCanvas
            world={world}
            readOnly={readOnly}
            onRetry={onRetryReconstruction ?? (() => {})}
            onCancel={onCancelReconstruction ?? (() => {})}
          />
        ) : (
          <>
            <WorldEditorViewport
              world={world}
              params={viewportParams ?? params}
              {...viewportGroundProps}
              mode={readOnly ? "detail" : "edit"}
              step={step}
              fillViewport
              collision={layer === "collision"}
              scalePoints={scalePoints}
              appliedBasemapGeo={appliedBasemapGeo}
              basemapStyle={basemapStyle}
              onBasemapStyleChange={onBasemapStyleChange}
              onGroundTransform={onGroundTransform}
              centerGroundRef={centerGroundRef}
              onSpawn={onSpawn}
              onPickPoint={onPickPoint}
            />
            {step === "ground" && viewportGroundProps.groundAlignActive ? (
              <div className="absolute bottom-7 right-28 rounded-(--radius) border border-primary bg-background px-3 py-2 text-xs">
                {(viewportGroundProps.groundAlignPoints?.length ?? 0) <
                (viewportGroundProps.groundAlignMode === "height"
                  ? 1
                  : viewportGroundProps.groundAlignMode === "vertical"
                    ? 2
                    : 3)
                  ? `Click point ${(viewportGroundProps.groundAlignPoints?.length ?? 0) + 1}/${viewportGroundProps.groundAlignMode === "height" ? 1 : viewportGroundProps.groundAlignMode === "vertical" ? 2 : 3} on model · Esc to cancel`
                  : "Drag points on model to adjust · Apply in Ground panel"}
              </div>
            ) : null}
            {scalePointTarget === 1 && step === "scale" && scalePoints.length === 1 ? (
              <div className="absolute bottom-7 right-28 rounded-(--radius) border border-primary bg-background px-3 py-2 text-xs">
                Pick Point B
              </div>
            ) : null}
          </>
        )}
      </div>
    </section>
  );
  const statusBar = (
    <WorkbenchStatusBar
      height="fixed"
      ariaLabel="World status bar"
      dataTestId="world-statusbar"
      shortcutsLabel="Keyboard shortcuts"
      gestureItemGap="sm"
      onOpenShortcuts={onShortcuts}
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
        leftRailWidth={68}
        viewportToolbar={viewportToolbar}
        viewport={viewport}
        inspector={inspectorOpen ? <WorldCalibrationInspector {...inspectorProps} /> : undefined}
        statusBar={statusBar}
        inspectorOpen={inspectorOpen}
        inspectorWidth={inspectorWidth}
        onInspectorWidthChange={onInspectorWidthChange}
        inspectorWidthLimits={{ min: 480, max: 800 }}
        inspectorAriaLabel="World inspector"
        className="h-full min-h-0 bg-canvas text-foreground"
      />
    </Tabs>
  );
}
