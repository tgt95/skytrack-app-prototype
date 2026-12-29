import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { StudioMission, WindEnvironmentSettings } from "@/domain/mission-model";
import type { WindVisualizationMode } from "@/features/simulation/wind-visualization";
import type { useAddressSearch } from "@/features/search/use-address-search";
import StudioDialogs from "@/features/studio/studio-dialogs";
import StudioLeftRail from "@/features/studio/studio-left-rail";
import { StudioDesignToolbar } from "@/features/studio/studio-design-toolbar";
import StudioMapOverlays from "@/features/studio/studio-map-overlays";
import { StudioShellInspectorHost } from "@/features/studio/studio-shell-inspector-host";
import { parseMissionInsightsRoute } from "@/shared/mission-report-url";
import { StudioShellSceneViewport } from "@/features/studio/studio-shell-scene-viewport";
import { MissionStatusBar } from "@/features/studio/mission-status-bar";
import { MissionTopbar } from "@/features/studio/mission-topbar";
import { getMissionInspectorExtraPanelWidth } from "@/features/studio/studio-inspector";
import { WorkbenchInspectorFrame, WorkbenchShell } from "@/ui/layout/workbench-shell";
import { useDialogFocusReturn } from "@/features/studio/use-dialog-focus-return";
import type { StudioDocumentModel } from "@/features/studio/use-studio-document";
import type { StudioUiState } from "@/features/studio/use-studio-ui-state";
import type { useDrawingSession } from "@/features/studio/use-drawing-session";
import type { useStudioRouting } from "@/features/studio/use-studio-routing";
import type { useStudioSimulationModel } from "@/features/studio/use-studio-simulation-model";
import type { useStudioSceneSession } from "@/features/studio/use-studio-scene-session";
import type { StudioCommandsModel } from "@/features/studio/use-mission-commands";
import { useStudioWorldGlb } from "@/features/studio/use-studio-world-glb";
import { useExclusionPlacementController } from "@/features/studio/use-exclusion-placement-resolver";
import { usePlacedAvoidHeight } from "@/features/studio/use-placed-avoid-height";
import type { useStudioActions } from "@/features/studio/use-studio-actions";
import type { useStudioStageActions } from "@/features/studio/use-studio-stage-actions";
import type { SimEventItem } from "@/features/simulation/simulation";
import type { AIModelCardModel } from "@/ui/components/ai-model-card";
import type { AccountMenuPanel, AccountMenuProfile } from "@/ui/components/account-menu";
import type { ThemePreference } from "@/shared/theme-preference";
import { withEditedAvoidRuler, type EditedAvoidRuler } from "@/features/design/exclusion-edit-ruler";
import type { ActiveTargetMoveBridge } from "@/features/design/target-move-bridge";
import { ReportViewTabsShell } from "@/features/studio/report-view-tabs-shell";
import { useMapDataImport } from "@/features/library/use-map-data-import";
import {
  loadWorkspaceResources,
  saveWorkspaceResources,
  type WorkspaceMapDatasetRecord,
  type WorkspaceResourceState,
} from "@/features/library/database/workspace-resources-store";

type DocumentState = Pick<StudioDocumentModel, "dirty" | "past" | "future">;

export interface MissionWorkbenchProps {
  announce: string;
  mission: StudioMission;
  sceneDrawingAltitudeM: number;
  document: DocumentState;
  ui: StudioUiState;
  drawing: ReturnType<typeof useDrawingSession>;
  routing: ReturnType<typeof useStudioRouting>;
  simulation: ReturnType<typeof useStudioSimulationModel>;
  scene: ReturnType<typeof useStudioSceneSession>;
  addressSearch: ReturnType<typeof useAddressSearch>;
  commands: StudioCommandsModel;
  actions: ReturnType<typeof useStudioActions>;
  handlers: ReturnType<typeof useStudioStageActions> & {
    backToLibrary: () => void;
    openCrumbProject: () => void;
    onSelectEvent: (event: SimEventItem) => void;
  };
  aiModels: AIModelCardModel[];
  onImportAIModel: () => void;
  onDeleteAIModel: (modelId: string) => boolean;
  account: {
    profile: AccountMenuProfile;
    themePreference: ThemePreference;
    onOpenPanel: (panel: AccountMenuPanel) => void;
    onUpdateThemePreference: (preference: ThemePreference) => void;
  };
}

export function MissionWorkbench({
  announce,
  mission,
  sceneDrawingAltitudeM,
  document,
  ui,
  drawing,
  routing,
  simulation,
  scene,
  addressSearch,
  commands,
  actions,
  handlers,
  aiModels,
  onImportAIModel,
  onDeleteAIModel,
  account,
}: MissionWorkbenchProps) {
  const [windPreview, setWindPreview] = useState<WindEnvironmentSettings | null>(null);
  const [targetMoveBridge, setTargetMoveBridge] = useState<ActiveTargetMoveBridge | null>(null);
  const [editedAvoidRuler, setEditedAvoidRuler] = useState<EditedAvoidRuler | null>(null);
  const [windVisualization, setWindVisualization] = useState<WindVisualizationMode>("particle-stream");
  const [reportSubpageOpen, setReportSubpageOpen] = useState(
    () => parseMissionInsightsRoute(window.location.search) !== null,
  );
  useLayoutEffect(() => {
    if (!reportSubpageOpen) return;
    const browserDocument = window.document;
    const previousOverflow = browserDocument.body.style.overflow;
    const previousScrollTop = browserDocument.scrollingElement?.scrollTop ?? 0;
    const desktopQuery = window.matchMedia("(min-width: 80rem)");
    const syncBodyScroll = () => {
      browserDocument.body.style.overflow = desktopQuery.matches ? "hidden" : previousOverflow;
      if (desktopQuery.matches && browserDocument.scrollingElement) {
        browserDocument.scrollingElement.scrollTop = 0;
      }
    };
    syncBodyScroll();
    desktopQuery.addEventListener("change", syncBodyScroll);
    return () => {
      desktopQuery.removeEventListener("change", syncBodyScroll);
      browserDocument.body.style.overflow = previousOverflow;
      if (browserDocument.scrollingElement) {
        browserDocument.scrollingElement.scrollTop = previousScrollTop;
      }
    };
  }, [reportSubpageOpen]);
  const { dirty } = document;
  const {
    stage,
    appTab,
    appTabsOrientation,
    rightOpen,
    editOpen,
    shortcutsOpen,
    worldPickerOpen,
    setRightOpen,
    setEditOpen,
    setShortcutsOpen,
    setWorldPickerOpen,
    say,
  } = ui;
  useEffect(() => {
    if (stage !== "design" || appTab !== "plan" || !rightOpen) {
      setWindPreview(null);
    }
  }, [appTab, rightOpen, stage]);
  const { tool, pending, pendingShape, setPendingShape } = drawing;
  const draftActions = drawing.draftActions;
  const { libraryEntry, missionWorldOptions, availableDrones } = routing;
  const [mapDatasetsRevision, setMapDatasetsRevision] = useState(0);
  const workspaceId = libraryEntry?.workspaceId ?? "tuan-workspace";
  const mapDatasets = useMemo(
    () => loadWorkspaceResources().mapDatasets.filter((dataset) => dataset.workspaceId === workspaceId),
    [mapDatasetsRevision, workspaceId],
  );
  const persistMapDataset = useCallback((dataset: WorkspaceMapDatasetRecord) => {
    const current: WorkspaceResourceState = loadWorkspaceResources();
    const next: WorkspaceResourceState = {
      ...current,
      mapDatasets: [...current.mapDatasets.filter((item) => item.id !== dataset.id), dataset],
    };
    if (!saveWorkspaceResources(next)) return false;
    setMapDatasetsRevision((revision) => revision + 1);
    return true;
  }, []);
  const mapDataImport = useMapDataImport({ workspaceId, persistMapDataset });
  const worldGlb = useStudioWorldGlb({
    mission,
    worldOptions: missionWorldOptions,
    workspaceId: libraryEntry?.workspaceId ?? "tuan-workspace",
    persistWorld: routing.persistImportedWorld,
    onSelectImportedWorld: commands.onSelectImportedWorld,
    onSelectWorld: commands.onSelectWorld,
    shouldInitializeWorldHome: routing.shouldInitializeWorldHome,
    announce: say,
  });
  const exclusion = useExclusionPlacementController({
    mission,
    sceneWorld: worldGlb.sceneWorld,
    drawing,
    commands,
    ui,
  });
  const onPlacedAvoidHeightChange = usePlacedAvoidHeight({ mission, resolver: exclusion.resolver, commands, ui });
  const { gate } = simulation;
  const { onSelectWorld, onSelectWorldType, onApplyWorldSelection } = commands;
  const { saveLocal, openEdit, saveEdit } = actions;
  const { backToLibrary, openCrumbProject, gotoAppTab, gotoStage, onSelectEvent } = handlers;
  const noLandingPick = tool === "noLanding";
  const offsetPick = exclusion.draft.mode === "offset";
  const openMissionDesignFromReport = useCallback(() => {
    const params = new URLSearchParams(window.location.search);
    for (const key of ["tab", "report", "runId", "stage", "view"]) params.delete(key);
    const search = params.toString();
    const nextUrl = `${window.location.pathname}${search ? `?${search}` : ""}${window.location.hash}`;
    window.history.pushState(window.history.state, "", nextUrl);
    gotoAppTab("plan");
  }, [gotoAppTab]);
  useEffect(() => {
    if (appTab !== "report") setReportSubpageOpen(false);
  }, [appTab]);
  const dialogFocus = useDialogFocusReturn();
  const selectWorldRef = useRef(onSelectWorld);
  selectWorldRef.current = onSelectWorld;
  const stableSelectWorld = useCallback((worldId: string) => selectWorldRef.current(worldId), []);
  const selectWorldTypeRef = useRef(onSelectWorldType);
  selectWorldTypeRef.current = onSelectWorldType;
  const stableSelectWorldType = useCallback((worldType: "2D" | "3D") => selectWorldTypeRef.current(worldType), []);
  const saveEditRef = useRef(saveEdit);
  saveEditRef.current = saveEdit;
  const stableSaveEdit = useCallback((draft: Parameters<typeof saveEdit>[0]) => saveEditRef.current(draft), []);
  const onRailAppTabChange = useCallback((nextTab: typeof appTab) => gotoAppTab(nextTab), [gotoAppTab]);
  const designToolbar =
    appTab !== "report" ? (
      <StudioDesignToolbar
        tool={tool}
        zoneMode={drawing.zoneMode}
        drones={mission.drones ?? []}
        homeTargetDroneId={drawing.homeTargetDroneId}
        onHomeTargetDroneChange={drawing.setHomeTargetDroneId}
        landTargetDroneId={drawing.landTargetDroneId}
        onLandTargetDroneChange={drawing.setLandTargetDroneId}
        onClearDroneLand={commands.onClearDroneLand}
        onToolChange={drawing.setTool}
        onZoneModeChange={drawing.selectZoneMode}
        onClearPending={draftActions.clearPending}
        onClearDraftCursor={draftActions.clearCursor}
        onClearDraftClosure={draftActions.clearClosure}
        onSetPolygon={draftActions.selectPolygon}
        onAnnounce={say}
      />
    ) : null;
  const missionTopbar = (
    <MissionTopbar
      missionName={mission.name}
      libraryEntry={libraryEntry}
      dirty={dirty}
      reportSubpageOpen={reportSubpageOpen}
      account={account}
      rightPane={appTab === "plan" ? { open: rightOpen, onToggle: () => setRightOpen((value) => !value) } : undefined}
      onBackToLibrary={backToLibrary}
      onOpenCrumbProject={openCrumbProject}
      onOpenCrumbMission={openMissionDesignFromReport}
      onOpenEdit={() => dialogFocus.openWithFocusReturn(openEdit)}
      onSaveLocal={saveLocal}
    />
  );
  const rail = <StudioLeftRail appTab={appTab} orientation={appTabsOrientation} onAppTabChange={onRailAppTabChange} />;
  const onRemoveExclusionPending = exclusion.activeExclusionDraft ? exclusion.onRemoveExclusionPendingPoint : undefined;
  const onInsertExclusionPending = exclusion.activeExclusionDraft ? exclusion.onInsertExclusionPendingPoint : undefined;
  const sceneViewport = (
    <StudioMapOverlays
      appTab={appTab}
      reportSubpageOpen={reportSubpageOpen}
      onReportSubpageChange={setReportSubpageOpen}
      onOpenMissionDesign={openMissionDesignFromReport}
      stage={stage}
      gate={gate}
      drawing={["route", "area", "avoid", "inclusion", "noLanding"].includes(tool)}
      tool={tool}
      pendingCount={pending.length}
      pendingShape={pendingShape}
      onStageChange={gotoStage}
      onPendingShapeChange={setPendingShape}
      onAnnounce={say}
    >
      <StudioShellSceneViewport
        targetMoveBridge={stage === "design" ? targetMoveBridge : null}
        mission={mission}
        windPreview={windPreview}
        windVisualization={windVisualization}
        ui={ui}
        drawing={drawing}
        routing={routing}
        simulation={simulation}
        scene={scene}
        addressSearch={addressSearch}
        commands={commands}
        {...{ worldModel: worldGlb.sceneWorld, worldBoundsXY: exclusion.resolver.worldBoundsXY }}
        exclusionDraftPreview={exclusion.draftPreview}
        editedExclusionRuler={stage === "design" ? editedAvoidRuler : null}
        exclusionPlacementMode={exclusion.draft.mode}
        onAvoidHeightChange={onPlacedAvoidHeightChange}
        onAvoidBaseChange={onPlacedAvoidHeightChange.base}
        onPickExclusionSurface={noLandingPick ? exclusion.onPickNoLandingSurface : exclusion.onPickExclusionSurface}
        onPickExclusionOffsetPoint={offsetPick ? exclusion.onPickExclusionOffsetPoint : undefined}
        onRemoveExclusionPendingPoint={onRemoveExclusionPending}
        onInsertExclusionPendingPoint={onInsertExclusionPending}
        onCloseExclusionPending={exclusion.activeExclusionDraft ? exclusion.commitExclusionDraft : undefined}
        onCommitExclusionCylinder={exclusion.activeExclusionDraft ? exclusion.commitPlacedCylinder : undefined}
        sceneDrawingAltitudeM={sceneDrawingAltitudeM}
        dialogFocus={dialogFocus}
        designToolbar={designToolbar}
      />
    </StudioMapOverlays>
  );
  const routeDraftActive = appTab === "plan" && stage === "design" && tool === "route";
  const zoneDraftActive =
    appTab === "plan" && stage === "design" && ["area", "avoid", "inclusion", "noLanding"].includes(tool);
  const modelPickerVisible =
    stage === "design" && !ui.previewView && !routeDraftActive && !zoneDraftActive && ui.aiModelsOpen;
  const inspector = (
    <WorkbenchInspectorFrame
      header={null}
      bodyClassName="overflow-hidden"
      body={
        <StudioShellInspectorHost
          onTargetMoveBridgeChange={setTargetMoveBridge}
          mission={mission}
          onWindPreviewChange={setWindPreview}
          windVisualization={windVisualization}
          onWindVisualizationChange={setWindVisualization}
          aiModels={aiModels}
          onImportAIModel={onImportAIModel}
          onDeleteAIModel={onDeleteAIModel}
          ui={ui}
          drawing={drawing}
          simulation={simulation}
          scene={scene}
          commands={commands}
          actions={actions}
          onSelectEvent={onSelectEvent}
          exclusionPlacement={withEditedAvoidRuler(exclusion, setEditedAvoidRuler)}
        />
      }
    />
  );
  const statusBar =
    appTab !== "report" ? (
      <MissionStatusBar
        onAnnounce={say}
        onOpenShortcuts={() => dialogFocus.openWithFocusReturn(() => setShortcutsOpen(true))}
      />
    ) : null;
  const codeWidth =
    !window.matchMedia("(max-width: 61.25rem)").matches && stage === "design" && ui.codeView && !routeDraftActive
      ? window.innerWidth <= 1180
        ? Math.min(window.innerWidth * 0.45, 620)
        : Math.min(720, Math.max(460, window.innerWidth * 0.38))
      : 400;
  const modelPickerWidth = modelPickerVisible ? getMissionInspectorExtraPanelWidth() : 0;
  const inspectorWidth = (ui.inspectorWidth ?? codeWidth) + modelPickerWidth;
  const shellClassName = reportSubpageOpen
    ? "[&_[data-testid=workbench-top]]:hidden [&_[data-testid=workbench-status]]:hidden"
    : undefined;
  const shell = (
    <WorkbenchShell
      topNavigation={missionTopbar}
      leftRail={rail}
      leftRailWidth={68}
      viewport={sceneViewport}
      inspector={inspector}
      statusBar={statusBar}
      inspectorOpen={appTab === "plan" && rightOpen}
      inspectorResizable={!(routeDraftActive || zoneDraftActive)}
      inspectorWidth={inspectorWidth}
      onInspectorWidthChange={(width) => ui.setInspectorWidth(Math.max(320, width - modelPickerWidth))}
      inspectorWidthLimits={{ min: 320 + modelPickerWidth, max: 1440 + modelPickerWidth }}
      inspectorAriaLabel="Inspector"
      className={shellClassName}
    />
  );
  return (
    <div
      className={`ms-root flex flex-col h-[calc(100dvh-3.125rem)] min-h-140 ${reportSubpageOpen ? "bg-transparent" : "bg-background"} text-foreground text-sm [@media_(max-width:_61.25rem)]:h-auto [@media_(max-width:_61.25rem)]:min-h-0 ms-route-content [view-transition-name:ms-route-content]${reportSubpageOpen ? " [@media_(min-width:_80rem)]:overflow-hidden" : ""}`}
      data-testid="ms-root"
      data-report-subpage={reportSubpageOpen}
    >
      <p
        className="ms-sr absolute w-px h-px overflow-hidden [clip:rect(0_0_0_0)] whitespace-nowrap"
        role="status"
        aria-live="polite"
      >
        {announce}
      </p>
      <ReportViewTabsShell active={reportSubpageOpen} header={reportSubpageOpen ? missionTopbar : null}>
        <div className="flex min-h-0 flex-[1_1_auto] [@media_(max-width:_61.25rem)]:flex-col" data-testid="ms-body">
          {shell}
        </div>
      </ReportViewTabsShell>
      <StudioDialogs
        mission={mission}
        simActive={simulation.sim.status === "running" || simulation.sim.status === "paused"}
        restoreDialogFocus={dialogFocus.restoreFocus}
        worldOptions={missionWorldOptions}
        droneProfiles={availableDrones}
        worldPickerOpen={worldPickerOpen}
        onWorldPickerOpenChange={setWorldPickerOpen}
        editOpen={editOpen}
        onEditOpenChange={setEditOpen}
        shortcutsOpen={shortcutsOpen}
        onShortcutsOpenChange={setShortcutsOpen}
        onSelectWorld={stableSelectWorld}
        onSelectWorldType={stableSelectWorldType}
        onApplyWorldSelection={onApplyWorldSelection}
        onImportWorld={worldGlb.onImportWorld}
        mapDatasets={mapDatasets}
        onImportMapData={mapDataImport.importDataset}
        onAnnounce={say}
        onSaveEdit={stableSaveEdit}
      />
    </div>
  );
}
