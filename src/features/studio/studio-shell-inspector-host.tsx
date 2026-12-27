import StudioInspectorContainer from "@/features/studio/studio-inspector-container";
import type { useStudioActions } from "@/features/studio/use-studio-actions";
import type { useDrawingSession } from "@/features/studio/use-drawing-session";
import type { StudioCommandsModel } from "@/features/studio/use-mission-commands";
import type { useStudioSceneSession } from "@/features/studio/use-studio-scene-session";
import type { useStudioSimulationModel } from "@/features/studio/use-studio-simulation-model";
import type { StudioUiState } from "@/features/studio/use-studio-ui-state";
import type { SimEventItem } from "@/features/simulation/simulation";
import type { StudioMission, WindEnvironmentSettings } from "@/domain/mission-model";
import type { WindVisualizationMode } from "@/features/simulation/wind-visualization";
import type { AIModelCardModel } from "@/ui/components/ai-model-card";
import type { useExclusionPlacementController } from "@/features/studio/use-exclusion-placement-resolver";
import type { ActiveTargetMoveBridge } from "@/features/design/target-move-bridge";

export function StudioShellInspectorHost({
  mission,
  onWindPreviewChange,
  windVisualization,
  onWindVisualizationChange,
  aiModels,
  onImportAIModel,
  onDeleteAIModel,
  ui,
  drawing,
  simulation,
  scene,
  commands,
  actions,
  onSelectEvent,
  exclusionPlacement,
  onTargetMoveBridgeChange,
}: {
  mission: StudioMission;
  onWindPreviewChange: (value: WindEnvironmentSettings | null) => void;
  windVisualization: WindVisualizationMode;
  onWindVisualizationChange: (mode: WindVisualizationMode) => void;
  aiModels: AIModelCardModel[];
  onImportAIModel: () => void;
  onDeleteAIModel: (modelId: string) => boolean;
  ui: StudioUiState;
  drawing: ReturnType<typeof useDrawingSession>;
  simulation: ReturnType<typeof useStudioSimulationModel>;
  scene: ReturnType<typeof useStudioSceneSession>;
  commands: StudioCommandsModel;
  actions: ReturnType<typeof useStudioActions>;
  onSelectEvent: (event: SimEventItem) => void;
  exclusionPlacement?: ReturnType<typeof useExclusionPlacementController>;
  onTargetMoveBridgeChange?: (bridge: ActiveTargetMoveBridge | null) => void;
}) {
  return (
    <StudioInspectorContainer
      mission={mission}
      exclusionPlacement={exclusionPlacement}
      onTargetMoveBridgeChange={onTargetMoveBridgeChange}
      onWindPreviewChange={onWindPreviewChange}
      windVisualization={windVisualization}
      onWindVisualizationChange={onWindVisualizationChange}
      aiModels={aiModels}
      onImportAIModel={onImportAIModel}
      onDeleteAIModel={onDeleteAIModel}
      inspectorWidth={ui.inspectorWidth}
      ui={{
        appTab: ui.appTab,
        stage: ui.stage,
        selection: ui.selection,
        codeView: ui.codeView,
        previewView: ui.previewView,
        codeDraft: ui.codeDraft,
        codeLang: ui.codeLang,
        aiModelsOpen: ui.aiModelsOpen,
        selectedAIModelIds: ui.selectedAIModelIds,
        jsonDraft: ui.jsonDraft,
        jsonError: ui.jsonError,
        rightOpen: ui.rightOpen,
        simTab: ui.simTab,
        settings: ui.settings,
        simSettingsOpen: ui.simSettingsOpen,
        setSelection: ui.setSelection,
        setDetailEditActive: ui.setDetailEditActive,
        setCodeDraft: ui.setCodeDraft,
        setPreviewView: ui.setPreviewView,
        setAIModelsOpen: ui.setAIModelsOpen,
        setSelectedAIModelIds: ui.setSelectedAIModelIds,
        setJsonDraft: ui.setJsonDraft,
        setRightOpen: ui.setRightOpen,
        setSimTab: ui.setSimTab,
        setSettings: ui.setSettings,
        setSimSettingsOpen: ui.setSimSettingsOpen,
        say: ui.say,
      }}
      drawing={{
        tool: drawing.tool,
        pending: drawing.pending,
        pendingShape: drawing.pendingShape,
        setPendingShape: drawing.setPendingShape,
        draftCursor: drawing.draftCursor,
        drawingAltM: drawing.drawingAltM,
        setDrawingAltM: drawing.setDrawingAltM,
        draftAreaSettings: drawing.draftAreaSettings,
        draftAvoidSettings: drawing.draftAvoidSettings,
        setPending: drawing.setPending,
        setDraftAreaSettings: drawing.setDraftAreaSettings,
        setDraftAvoidSettings: drawing.setDraftAvoidSettings,
        cancelPending: drawing.cancelPending,
      }}
      simulation={{
        issues: simulation.issues,
        derivedTransfers: simulation.derivedTransfers,
        gate: simulation.gate,
        plan: simulation.plan,
        sim: simulation.sim,
        totalT: simulation.totalT,
        telemetry: simulation.telemetry,
      }}
      scene={{
        sceneRef: scene.sceneRef,
        previewPositionRef: scene.previewPositionRef,
        previewFleetPositionsRef: scene.previewFleetPositionsRef,
        previewCaptureRef: scene.previewCaptureRef,
      }}
      commands={{
        finishPending: commands.finishPending,
        closePendingShape: commands.closePendingShape,
        updateMissionFromPanel: commands.updateMissionFromPanel,
        previewMissionFromPanel: commands.previewMissionFromPanel,
        commitPanelPreview: commands.commitPanelPreview,
        cancelPanelPreview: commands.cancelPanelPreview,
        onMoveWaypoint: commands.onMoveWaypoint,
        onReorderWaypoint: commands.onReorderWaypoint,
        onMoveAction: commands.onMoveAction,
        onDeleteAction: commands.onDeleteAction,
        onAddWaypointToRoute: commands.onAddWaypointToRoute,
        onDeleteRoute: commands.onDeleteRoute,
        onInsertActionAt: commands.onInsertActionAt,
        onAddZone: commands.onAddZone,
        onDeleteWaypoint: commands.onDeleteWaypoint,
        onDeleteZone: commands.onDeleteZone,
        onRenameZone: commands.onRenameZone,
      }}
      actions={{
        openCodeView: actions.openCodeView,
        handleCodeLangChange: actions.handleCodeLangChange,
        handleApplyJson: actions.handleApplyJson,
        handleExportJson: actions.handleExportJson,
      }}
      onSelectEvent={onSelectEvent}
    />
  );
}
