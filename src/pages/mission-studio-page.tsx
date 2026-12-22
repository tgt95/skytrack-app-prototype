/* Standalone Mission Studio composition: shell, stage, scene, and inspector. */

import { useCallback, useEffect, useRef, useState } from "react";
import { useAddressSearch } from "@/features/search/use-address-search";
import { PYTHON_SAMPLE } from "@/features/design/panels/python-editor";
import { DEFAULT_RECON_FLIGHT_SETTINGS, type StudioMission } from "@/domain/mission-model";
import { useMissionHistoryActions, useStudioDocumentState } from "@/features/studio/use-studio-document";
import { useMissionKeyboard } from "@/features/studio/use-mission-keyboard";
import { useDrawingSession } from "@/features/studio/use-drawing-session";
import { useMissionCommands } from "@/features/studio/use-mission-commands";
import { useStudioRouting } from "@/features/studio/use-studio-routing";
import { useStudioActions } from "@/features/studio/use-studio-actions";
import { useStudioSimulationModel } from "@/features/studio/use-studio-simulation-model";
import { useStudioSceneSession } from "@/features/studio/use-studio-scene-session";
import { useStudioUiState } from "@/features/studio/use-studio-ui-state";
import { useStudioBasemapState } from "@/features/studio/use-studio-basemap-state";
import { useStudioStageActions } from "@/features/studio/use-studio-stage-actions";
import { useMissionStudioTestBridge } from "@/features/studio/use-mission-studio-test-bridge";
import StudioLibraryRoute from "@/features/studio/studio-library-route";
import NotFoundPage from "@/pages/not-found-page";
import { MissionWorkbench } from "@/features/studio/mission-workbench";
import DevScenarioTool from "@/features/dev-tools/dev-scenario-tool";
import { missionStudioRouteKey, type MissionStudioRoute } from "@/features/library/router";
import { DEV_SCENARIO_TOOL_ENABLED, useDevScenarioRouteScope } from "@/shared/dev-scenario-state";
import { ImportAIModelDialog } from "@/features/library/dialogs/import-ai-model-dialog.tsx";
import { AccountMenuDialogs } from "@/features/library/dialogs/account-menu-dialogs.tsx";
import { useLibraryAccountSettings } from "@/features/library/account/use-library-account-settings.ts";
import { useWorkspaceResources } from "@/features/library/workspace/use-workspace-resources.ts";
import { useAIModelAccess } from "@/features/library/workspace/use-ai-model-access";
import { getWorkspace, readActiveWorkspaceId } from "@/features/library/workspace/workspace-data.ts";
import { useMissionViewUrlSync } from "@/features/studio/use-mission-view-url-sync";
import { useStudioSimulationEventFocus } from "@/features/studio/use-studio-simulation-event-focus";
import type { AccountMenuPanel } from "@/ui/components/account-menu";

export default function MissionStudio({ onLogout }: { onLogout: () => void }) {
  const [importAIModelOpen, setImportAIModelOpen] = useState(false);
  const createAIModelId = useCallback((prefix: string) => `${prefix}-${crypto.randomUUID()}`, []);
  const { mission, past, future, missionRef, dispatchDocument, dirty } = useStudioDocumentState();
  const uiState = useStudioUiState();
  const accountSettings = useLibraryAccountSettings(uiState.say);
  const activeWorkspace = getWorkspace(readActiveWorkspaceId());
  const modelResources = useWorkspaceResources({
    workspaceId: activeWorkspace.id,
    workspaceName: activeWorkspace.name,
    projects: [],
    deleteDroneId: null,
    deleteWorldId: null,
    deleteModelId: null,
    createId: createAIModelId,
    onAnnounce: uiState.say,
  });
  const { skytrackAIModels, workspaceAIModels, uploadedAIModels } = modelResources;
  const aiModels = useAIModelAccess(
    [...skytrackAIModels, ...workspaceAIModels, ...uploadedAIModels],
    activeWorkspace.role === "Admin",
    accountSettings.accountProfile.name,
  );
  const {
    stage,
    setStage,
    appTab,
    setAppTab,
    selection,
    setSelection,
    announce,
    setAnnounce,
    say,
    setDetailEditActive,
    codeView,
    setCodeView,
    previewView,
    setPreviewView,
    setCodeDraft,
    codeLang,
    setCodeLang,
    jsonDraft,
    setJsonDraft,
    setJsonError,
    setRightOpen,
    sensorPreviewOn,
    setSensorPreviewOn,
    setSimTab,
    simSettingsOpen,
    settings,
    setEditOpen,
    setSimSettingsOpen,
    sceneReadiness,
    setSceneReadiness,
    setWorldPickerOpen,
  } = uiState;
  const drawingSession = useDrawingSession({ say, worldType: mission.worldType });
  const {
    tool,
    setTool,
    pending,
    setPending,
    pendingShape,
    setPendingShape,
    setDraftCursor,
    setCloseDraftAtStart,
    finishPendingRef,
    drawingAltM,
    draftAreaSettings,
    setDraftAreaSettings,
    draftAvoidSettings,
    setDraftAvoidSettings,
    draftCursor,
    cancelPending,
  } = drawingSession;
  /* Draft drawing altitude (m) for the ruler: 0–50 in 0.5 steps, starts at
     2.0. Draft-only state — moving it never mutates the saved mission; only
     finishPending reads it for newly drawn geometry. */
  const photogrammetryAreaAltitudeM =
    mission.worldType === "2D" ? DEFAULT_RECON_FLIGHT_SETTINGS.altitudeM : drawingAltM;
  const sceneDrawingAltitudeM =
    tool === "area" && mission.worldType === "2D" ? photogrammetryAreaAltitudeM : drawingAltM;
  const panelPreviewBaseRef = useRef<StudioMission | null>(null);
  const simResetRef = useRef<{ reset: () => void } | null>(null);
  const routing = useStudioRouting({
    mission,
    say,
    dispatchDocument,
    setSelection,
    setPending,
    setTool,
    setBasemapStyle: uiState.setBasemapStyle,
    setAppTab,
    setStage,
    setCodeView,
    setPreviewView,
    setCodeDraft,
    setJsonError,
    setSimSettingsOpen,
    setSimTab,
    simResetRef,
    pythonSample: PYTHON_SAMPLE,
  });
  const {
    section,
    libNav,
    libraryEntry,
    setLibraryEntry,
    navigateRoute,
    openLibraryMission,
    selectableMissionWorlds,
    missionWorldOptions,
  } = routing;
  const route: MissionStudioRoute = routing.route;
  const openAccountPanel = useCallback(
    (panel: AccountMenuPanel) => {
      if (panel === "profile") {
        navigateRoute({ kind: "profile" });
        return;
      }
      accountSettings.setAccountPanel(panel);
    },
    [accountSettings.setAccountPanel, navigateRoute],
  );
  useDevScenarioRouteScope(missionStudioRouteKey(route));

  const basemapDirty = useStudioBasemapState({
    active: section !== "library",
    hasSavedMission: libraryEntry !== null,
    hasMapSceneLayer: Boolean(mission.mapSceneLayer),
    themePreference: accountSettings.themePreference,
    savedBasemapStyle: libraryEntry?.basemapStyle,
    basemapStyle: uiState.basemapStyle,
    setBasemapStyle: uiState.setBasemapStyle,
  });

  useMissionViewUrlSync({
    appTab,
    codeView,
    previewView,
    stage,
    libraryEntry,
    route,
  });

  const simulation = useStudioSimulationModel(mission, sceneReadiness, settings);
  const { issues, gate, plan, sim } = simulation;
  const { commit, undo, redo } = useMissionHistoryActions({
    mission,
    missionRef,
    past,
    future,
    dispatchDocument,
    setSelection,
    sim,
    say,
  });
  simResetRef.current = sim;
  const sceneSession = useStudioSceneSession({
    mission,
    gate,
    stage,
    sceneReadiness,
    setSceneReadiness,
    setStage,
    sim,
    say,
  });
  const { sceneRef, sceneReadinessRef } = sceneSession;

  const addressSearch = useAddressSearch({
    mission,
    missionRef,
    section,
    commit,
    say,
  });
  const { closeAddressSearch } = addressSearch;

  const backToLibrary = useCallback(() => {
    closeAddressSearch();
    navigateRoute({
      kind: "library",
      section: "home",
    });
    setAnnounce("Library home.");
  }, [closeAddressSearch, navigateRoute]);
  const openCrumbProject = useCallback(() => {
    closeAddressSearch();
    navigateRoute({
      kind: "library",
      section: "projects",
      ...(libraryEntry ? { workspaceSlug: getWorkspace(libraryEntry.workspaceId).slug } : {}),
      ...(libraryEntry?.projectId ? { projectId: libraryEntry.projectId } : {}),
    });
    setAnnounce(`Project ${libraryEntry?.project ?? ""} opened with its missions.`);
  }, [closeAddressSearch, libraryEntry, navigateRoute]);
  const { gotoAppTab, gotoStage } = useStudioStageActions({
    gate,
    sceneReadinessRef,
    say,
    setStage,
    setAppTab,
    setTool,
    setPending,
    setSimSettingsOpen,
  });

  const missionCommands = useMissionCommands({
    mission,
    stage,
    tool,
    setTool,
    homeTargetDroneId: drawingSession.homeTargetDroneId,
    landTargetDroneId: drawingSession.landTargetDroneId,
    selection,
    setSelection,
    pending,
    pendingShape,
    setPendingShape,
    drawingAltM,
    draftCursor,
    draftAreaSettings,
    draftAvoidSettings,
    setPending,
    setDraftCursor,
    setCloseDraftAtStart,
    finishPendingRef,
    commit,
    say,
    dispatchDocument,
    panelPreviewBaseRef,
    missionWorldOptions,
    selectableMissionWorlds,
    setWorldPickerOpen,
  });
  const { finishPending, closePendingShape, deleteSelection, cancelPanelPreview } = missionCommands;

  useEffect(() => {
    if (tool === "area")
      setDraftAreaSettings({
        lineSpacingM: accountSettings.missionDesignPreferences.areaLineSpacingM,
        orientationDeg: 0,
        paddingM: 0,
      });
    if (tool === "avoid") setDraftAvoidSettings({ type: "obstacle", heightM: 15, clearanceM: 2 });
    if ((tool !== "select" || stage !== "design") && panelPreviewBaseRef.current) {
      cancelPanelPreview();
      setDetailEditActive(false);
    }
  }, [accountSettings.missionDesignPreferences.areaLineSpacingM, cancelPanelPreview, stage, tool]);

  const studioActions = useStudioActions({
    mission,
    basemapStyle: uiState.basemapStyle,
    libraryEntry,
    setLibraryEntry,
    missionWorldOptions,
    selectableMissionWorlds,
    codeLang,
    jsonDraft,
    setCodeDraft,
    setCodeLang,
    setJsonDraft,
    setJsonError,
    setCodeView,
    setEditOpen,
    setSelection,
    setStage,
    setPending,
    setTool,
    setSimSettingsOpen,
    setSimTab,
    dispatchDocument,
    commit,
    sim,
    say,
    pythonSample: PYTHON_SAMPLE,
  });
  const { openCodeView, saveLocal, resetToSeed, newMission } = studioActions;

  const { onSelectEvent } = useStudioSimulationEventFocus({
    waypoints: mission.waypoints,
    setSelection,
    sceneRef,
    say,
  });

  useMissionKeyboard(
    {
      appTab,
      codeView,
      draftCursor,
      hasPlan: !!plan,
      sensorPreviewOn,
      mission,
      pending,
      pendingShape,
      sceneRef,
      selection,
      sim,
      simSettingsOpen,
      stage,
      tool,
    },
    {
      cancelPending,
      closePendingShape,
      deleteSelection,
      finishPending,
      gotoStage,
      openCodeView,
      redo,
      saveLocal,
      say,
      setCloseDraftAtStart,
      setDraftCursor,
      setSensorPreviewOn,
      setPending,
      setPendingShape,
      setRightOpen,
      setSelection,
      setSimSettingsOpen,
      setSimTab,
      setTool,
      undo,
    },
  );

  useMissionStudioTestBridge({
    stage,
    appTab,
    tool,
    sim,
    mission,
    selection,
    announce,
    issueCount: issues.length,
    gateOk: gate.ok,
    dirty,
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    newMission,
    resetToSeed,
  });

  const devScenarioTool = DEV_SCENARIO_TOOL_ENABLED && <DevScenarioTool mission={mission} />;
  const saveDirty = dirty || basemapDirty;

  if (route.kind === "not-found") {
    return (
      <NotFoundPage pathname={route.pathname} onGoHome={() => navigateRoute({ kind: "library", section: "home" })} />
    );
  }

  if (section === "library") {
    return (
      <>
        <StudioLibraryRoute
          announce={announce}
          {...libNav}
          templateId={route.kind === "library" ? (route.templateId ?? null) : null}
          sharedMissionId={route.kind === "library" ? (route.sharedMissionId ?? null) : null}
          sharedProjectId={route.kind === "library" ? (route.sharedProjectId ?? null) : null}
          settingsPage={route.kind === "profile" ? "profile" : route.kind === "settings" ? route.page : null}
          onNavigate={routing.onLibraryNavigate}
          onOpenTemplate={routing.onOpenTemplate}
          onOpenSharedAccounts={routing.onOpenSharedAccounts}
          onOpenSharedProject={routing.onOpenSharedProject}
          onOpenMission={openLibraryMission}
          onAnnounce={say}
          onOpenProfile={() => navigateRoute({ kind: "profile" })}
          onNavigateSettings={(page) =>
            navigateRoute(page === "profile" ? { kind: "profile" } : { kind: "settings", page })
          }
          onLogout={onLogout}
        />
        {devScenarioTool}
      </>
    );
  }

  return (
    <>
      <MissionWorkbench
        announce={announce}
        aiModels={aiModels}
        onImportAIModel={() => setImportAIModelOpen(true)}
        onDeleteAIModel={(modelId) => modelResources.deleteAIModel(modelId)}
        account={{
          profile: accountSettings.accountProfile,
          themePreference: accountSettings.themePreference,
          onOpenPanel: openAccountPanel,
          onUpdateThemePreference: accountSettings.updateThemePreference,
        }}
        mission={mission}
        sceneDrawingAltitudeM={sceneDrawingAltitudeM}
        document={{ dirty: saveDirty, past, future }}
        ui={uiState}
        drawing={drawingSession}
        routing={routing}
        simulation={simulation}
        scene={sceneSession}
        addressSearch={addressSearch}
        commands={missionCommands}
        actions={studioActions}
        handlers={{
          backToLibrary,
          openCrumbProject,
          gotoAppTab,
          gotoStage,
          onSelectEvent,
        }}
      />
      <AccountMenuDialogs
        panel={accountSettings.accountPanel}
        profile={accountSettings.accountProfile}
        notifications={accountSettings.notificationPreferences}
        missionDesignPreferences={accountSettings.missionDesignPreferences}
        onClose={() => accountSettings.setAccountPanel(null)}
        onSaveProfile={accountSettings.updateAccountProfile}
        onChangeNotifications={accountSettings.updateNotificationPreferences}
        onChangeMissionDesignPreferences={accountSettings.updateMissionDesignPreferences}
        onLogout={onLogout}
      />
      <ImportAIModelDialog
        open={importAIModelOpen}
        existingNames={modelResources.existingAIModelNames}
        onClose={() => setImportAIModelOpen(false)}
        onImport={modelResources.importAIModel}
      />
      {devScenarioTool}
    </>
  );
}
