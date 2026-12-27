import { useState } from "react";
import { useStudioChromeState } from "./use-studio-chrome-state";
import { useStudioPanelState } from "./use-studio-panel-state";
import { useStudioSceneDisplay } from "./use-studio-scene-display";
import { parseMissionViewSearch } from "./mission-view-url";

export function useStudioUiState() {
  const [initialViewState] = useState(() => parseMissionViewSearch(window.location.search));
  const panelState = useStudioPanelState({
    codeView: initialViewState.panelView === "code",
    previewView: initialViewState.panelView === "preview",
  });
  const chromeState = useStudioChromeState(initialViewState, panelState);
  const sceneDisplayState = useStudioSceneDisplay();

  return {
    stage: chromeState.stage,
    setStage: chromeState.setStage,
    appTab: chromeState.appTab,
    setAppTab: chromeState.setAppTab,
    appTabsOrientation: chromeState.appTabsOrientation,
    selection: chromeState.selection,
    setSelection: chromeState.setSelection,
    announce: chromeState.announce,
    announceSeq: chromeState.announceSeq,
    setAnnounce: chromeState.setAnnounce,
    say: chromeState.say,
    detailEditActive: chromeState.detailEditActive,
    setDetailEditActive: chromeState.setDetailEditActive,
    codeView: panelState.codeView,
    setCodeView: panelState.setCodeView,
    previewView: panelState.previewView,
    setPreviewView: panelState.setPreviewView,
    codeDraft: panelState.codeDraft,
    setCodeDraft: panelState.setCodeDraft,
    codeLang: panelState.codeLang,
    setCodeLang: panelState.setCodeLang,
    jsonDraft: panelState.jsonDraft,
    setJsonDraft: panelState.setJsonDraft,
    jsonError: panelState.jsonError,
    setJsonError: panelState.setJsonError,
    aiModelsOpen: panelState.aiModelsOpen,
    setAIModelsOpen: panelState.setAIModelsOpen,
    selectedAIModelIds: panelState.selectedAIModelIds,
    setSelectedAIModelIds: panelState.setSelectedAIModelIds,
    rightOpen: chromeState.rightOpen,
    setRightOpen: chromeState.setRightOpen,
    inspectorWidth: chromeState.inspectorWidth,
    setInspectorWidth: chromeState.setInspectorWidth,
    sensorPreviewOn: sceneDisplayState.sensorPreviewOn,
    setSensorPreviewOn: sceneDisplayState.setSensorPreviewOn,
    simTab: panelState.simTab,
    setSimTab: panelState.setSimTab,
    settings: panelState.settings,
    setSettings: panelState.setSettings,
    editOpen: chromeState.editOpen,
    setEditOpen: chromeState.setEditOpen,
    shortcutsOpen: chromeState.shortcutsOpen,
    setShortcutsOpen: chromeState.setShortcutsOpen,
    simSettingsOpen: panelState.simSettingsOpen,
    setSimSettingsOpen: panelState.setSimSettingsOpen,
    sceneReadiness: sceneDisplayState.sceneReadiness,
    setSceneReadiness: sceneDisplayState.setSceneReadiness,
    basemapStyle: sceneDisplayState.basemapStyle,
    setBasemapStyle: sceneDisplayState.setBasemapStyle,
    showPhotoMarkers: sceneDisplayState.showPhotoMarkers,
    setShowPhotoMarkers: sceneDisplayState.setShowPhotoMarkers,
    showCameraFootprint: sceneDisplayState.showCameraFootprint,
    setShowCameraFootprint: sceneDisplayState.setShowCameraFootprint,
    showWindVisualization: sceneDisplayState.showWindVisualization,
    setShowWindVisualization: sceneDisplayState.setShowWindVisualization,
    footprintOpacity: sceneDisplayState.footprintOpacity,
    setFootprintOpacity: sceneDisplayState.setFootprintOpacity,
    worldPickerOpen: chromeState.worldPickerOpen,
    setWorldPickerOpen: chromeState.setWorldPickerOpen,
  };
}

export type StudioUiState = ReturnType<typeof useStudioUiState>;
