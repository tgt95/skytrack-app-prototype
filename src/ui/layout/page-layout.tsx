import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Tabs, TabsPanel } from "skytrack-ui/tabs";
import type { StudioMission, WindEnvironmentSettings } from "@/domain/mission-model";
import type { WindVisualizationMode } from "@/features/simulation/wind-visualization";
import type { useAddressSearch } from "@/features/search/use-address-search";
import StudioDialogs from "@/features/studio/studio-dialogs";
import StudioLeftRail from "@/features/studio/studio-left-rail";
import StudioMapOverlays from "@/features/studio/studio-map-overlays";
import { StudioShellInspectorHost } from "@/features/studio/studio-shell-inspector-host";
import { parseMissionInsightsRoute } from "@/shared/mission-report-url";
import { StudioShellSceneViewport } from "@/features/studio/studio-shell-scene-viewport";
import StudioStatusFooter from "./footer";
import StudioTopbar from "./header";
import { useDialogFocusReturn } from "@/features/studio/use-dialog-focus-return";
import type { StudioDocumentModel } from "@/features/studio/use-studio-document";
import type { StudioUiState } from "@/features/studio/use-studio-ui-state";
import type { useDrawingSession } from "@/features/studio/use-drawing-session";
import type { useStudioRouting } from "@/features/studio/use-studio-routing";
import type { useStudioSimulationModel } from "@/features/studio/use-studio-simulation-model";
import type { useStudioSceneSession } from "@/features/studio/use-studio-scene-session";
import type { StudioCommandsModel } from "@/features/studio/use-mission-commands";
import { useStudioWorldGlb } from "@/features/studio/use-studio-world-glb";
import type { useStudioActions } from "@/features/studio/use-studio-actions";
import type { useStudioStageActions } from "@/features/studio/use-studio-stage-actions";
import type { SimEventItem } from "@/features/simulation/simulation";
import type { AIModelCardModel } from "@/ui/components/ai-model-card";
import type { AccountMenuPanel, AccountMenuProfile } from "@/ui/components/account-menu";
import type { ThemePreference } from "@/shared/theme-preference";

type DocumentState = Pick<StudioDocumentModel, "dirty" | "past" | "future">;

function ReportViewTabsShell({
  active,
  header,
  children,
}: {
  active: boolean;
  header: ReactNode;
  children: ReactNode;
}) {
  if (!active)
    return (
      <>
        {header}
        {children}
      </>
    );

  return (
    <Tabs value="insights" className="min-h-0 flex-[1_1_auto] gap-0" data-testid="ms-report-view-tabs">
      {header}
      <TabsPanel
        value="insights"
        className="flex min-h-0 flex-[1_1_auto] flex-col p-0"
        data-testid="ms-report-view-panel"
      >
        {children}
      </TabsPanel>
    </Tabs>
  );
}

export interface StudioShellProps {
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

export default function StudioShell({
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
}: StudioShellProps) {
  const [windPreview, setWindPreview] = useState<WindEnvironmentSettings | null>(null);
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
    selection,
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
  const worldGlb = useStudioWorldGlb({
    mission,
    worldOptions: missionWorldOptions,
    workspaceId: libraryEntry?.workspaceId ?? "tuan-workspace",
    persistWorld: routing.persistImportedWorld,
    onSelectImportedWorld: commands.onSelectImportedWorld,
    announce: say,
  });
  const { gate } = simulation;
  const { onSelectWorld, onSelectWorldType } = commands;
  const { saveLocal, openEdit, saveEdit } = actions;
  const { backToLibrary, openCrumbProject, gotoAppTab, gotoStage, onSelectEvent } = handlers;

  const drawingActive =
    tool === "route" || tool === "area" || tool === "avoid" || tool === "inclusion" || tool === "noLanding";
  const hideStudioChrome = false;

  const openMissionDesignFromReport = useCallback(() => {
    const params = new URLSearchParams(window.location.search);
    params.delete("tab");
    params.delete("report");
    params.delete("runId");
    params.delete("stage");
    params.delete("view");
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
  const onRailToolChange = useCallback((nextTool: typeof tool) => drawing.setTool(nextTool), [drawing.setTool]);
  const onRailZoneModeChange = useCallback(
    (nextZoneMode: typeof drawing.zoneMode) => drawing.selectZoneMode(nextZoneMode),
    [drawing.selectZoneMode],
  );
  const onRailClearPending = useCallback(() => draftActions.clearPending(), [draftActions.clearPending]);
  const onRailClearDraftCursor = useCallback(() => draftActions.clearCursor(), [draftActions.clearCursor]);
  const onRailClearDraftClosure = useCallback(() => draftActions.clearClosure(), [draftActions.clearClosure]);
  const onRailSetPolygon = useCallback(() => draftActions.selectPolygon(), [draftActions.selectPolygon]);
  const onRailAnnounce = useCallback((message: string) => say(message), [say]);
  const railAccountProfile = useMemo(
    () => ({ name: account.profile.name, email: account.profile.email }),
    [account.profile.email, account.profile.name],
  );
  const onRailOpenAccountPanel = useCallback(
    (panel: AccountMenuPanel) => account.onOpenPanel(panel),
    [account.onOpenPanel],
  );
  const onRailUpdateThemePreference = useCallback(
    (preference: ThemePreference) => account.onUpdateThemePreference(preference),
    [account.onUpdateThemePreference],
  );
  return (
    <div
      className={`ms-root flex flex-col h-[calc(100dvh-3.125rem)] min-h-140 ${reportSubpageOpen ? "bg-transparent" : "bg-(--background)"} text-foreground text-sm [@media_(max-width:_61.25rem)]:h-auto [@media_(max-width:_61.25rem)]:min-h-0 ms-route-content [view-transition-name:ms-route-content]${reportSubpageOpen ? " [@media_(min-width:_80rem)]:overflow-hidden" : ""}`}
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
      <ReportViewTabsShell
        active={reportSubpageOpen}
        header={
          !hideStudioChrome ? (
            <StudioTopbar
              missionName={mission.name}
              libraryEntry={libraryEntry}
              dirty={dirty}
              reportSubpageOpen={reportSubpageOpen}
              onBackToLibrary={backToLibrary}
              onOpenCrumbProject={openCrumbProject}
              onOpenCrumbMission={openMissionDesignFromReport}
              onOpenEdit={() => dialogFocus.openWithFocusReturn(openEdit)}
              onSaveLocal={saveLocal}
            />
          ) : null
        }
      >
        <div className=" [@media_(max-width:_61.25rem)]:flex-col flex flex-[1_1_auto] min-h-0" data-testid="ms-body">
          {!hideStudioChrome ? (
            <StudioLeftRail
              appTab={appTab}
              orientation={appTabsOrientation}
              stageIsDesign={stage === "design"}
              tool={tool}
              zoneMode={drawing.zoneMode}
              onAppTabChange={onRailAppTabChange}
              onToolChange={onRailToolChange}
              onZoneModeChange={onRailZoneModeChange}
              onClearPending={onRailClearPending}
              onClearDraftCursor={onRailClearDraftCursor}
              onClearDraftClosure={onRailClearDraftClosure}
              onSetPolygon={onRailSetPolygon}
              onAnnounce={onRailAnnounce}
              accountProfile={railAccountProfile}
              themePreference={account.themePreference}
              onOpenAccountPanel={onRailOpenAccountPanel}
              onUpdateThemePreference={onRailUpdateThemePreference}
            />
          ) : null}
          <StudioMapOverlays
            appTab={appTab}
            reportSubpageOpen={reportSubpageOpen}
            onReportSubpageChange={setReportSubpageOpen}
            onOpenMissionDesign={openMissionDesignFromReport}
            stage={stage}
            gate={gate}
            drawing={drawingActive}
            tool={tool}
            pendingCount={pending.length}
            pendingShape={pendingShape}
            onStageChange={gotoStage}
            onPendingShapeChange={setPendingShape}
            onAnnounce={say}
          >
            <StudioShellSceneViewport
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
              worldModel={worldGlb.sceneWorld}
              sceneDrawingAltitudeM={sceneDrawingAltitudeM}
              dialogFocus={dialogFocus}
            />
          </StudioMapOverlays>
          <StudioShellInspectorHost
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
          />
        </div>
      </ReportViewTabsShell>
      {!hideStudioChrome && appTab !== "report" ? (
        <StudioStatusFooter
          ui={{ stage, selection, rightOpen }}
          onAnnounce={say}
          onOpenShortcuts={() => dialogFocus.openWithFocusReturn(() => setShortcutsOpen(true))}
          onToggleInspector={() => setRightOpen((value) => !value)}
        />
      ) : null}
      <StudioDialogs
        mission={mission}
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
        onImportWorld={worldGlb.onImportWorld}
        onSaveEdit={stableSaveEdit}
      />
    </div>
  );
}
