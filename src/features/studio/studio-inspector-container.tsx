import { useCallback } from "react";
import { isValidRing, type StudioMission, type WindEnvironmentSettings } from "@/domain/mission-model";
import { nonPlacedExclusionDraftTakeoffMessage } from "./exclusion-draft-takeoff";
import type { SimEventItem } from "@/features/simulation/simulation";
import type { StudioCommandsModel } from "./use-mission-commands";
import type { useDrawingSession } from "./use-drawing-session";
import type { useStudioActions } from "./use-studio-actions";
import type { useStudioSceneSession } from "./use-studio-scene-session";
import type { useStudioSimulationModel } from "./use-studio-simulation-model";
import type { StudioUiState } from "./use-studio-ui-state";
import type { WindVisualizationMode } from "@/features/simulation/wind-visualization";
import StudioInspector from "./studio-inspector";
import type { AIModelCardModel } from "@/ui/components/ai-model-card";
import type { useExclusionPlacementController } from "./use-exclusion-placement-resolver";
import type { EditedAvoidRuler } from "@/features/design/exclusion-edit-ruler";
import type { ActiveTargetMoveBridge } from "@/features/design/target-move-bridge";
import { clampSnapRuler } from "@/features/design/drawing/drawing-altitude-utils";

type InspectorUiState = Pick<
  StudioUiState,
  | "appTab"
  | "stage"
  | "selection"
  | "codeView"
  | "previewView"
  | "codeDraft"
  | "codeLang"
  | "aiModelsOpen"
  | "jsonDraft"
  | "jsonError"
  | "rightOpen"
  | "simTab"
  | "settings"
  | "simSettingsOpen"
  | "setSelection"
  | "setDetailEditActive"
  | "setCodeDraft"
  | "setPreviewView"
  | "setAIModelsOpen"
  | "setJsonDraft"
  | "setRightOpen"
  | "setSimTab"
  | "setSettings"
  | "setSimSettingsOpen"
  | "say"
>;

type InspectorDrawingState = Pick<
  ReturnType<typeof useDrawingSession>,
  | "tool"
  | "pending"
  | "pendingShape"
  | "setPendingShape"
  | "draftCursor"
  | "drawingAltM"
  | "setDrawingAltM"
  | "draftAreaSettings"
  | "draftAvoidSettings"
  | "setPending"
  | "setDraftAreaSettings"
  | "setDraftAvoidSettings"
  | "cancelPending"
>;

type InspectorSimulationState = Pick<
  ReturnType<typeof useStudioSimulationModel>,
  "issues" | "derivedTransfers" | "gate" | "plan" | "sim" | "totalT" | "telemetry"
>;

type InspectorSceneState = Pick<
  ReturnType<typeof useStudioSceneSession>,
  "sceneRef" | "previewPositionRef" | "previewFleetPositionsRef" | "previewCaptureRef"
>;

type InspectorCommands = Pick<
  StudioCommandsModel,
  | "finishPending"
  | "closePendingShape"
  | "updateMissionFromPanel"
  | "previewMissionFromPanel"
  | "commitPanelPreview"
  | "cancelPanelPreview"
  | "onMoveWaypoint"
  | "onReorderWaypoint"
  | "onMoveAction"
  | "onDeleteAction"
  | "onAddWaypointToRoute"
  | "onDeleteRoute"
  | "onInsertActionAt"
  | "onAddZone"
  | "onDeleteWaypoint"
  | "onDeleteZone"
  | "onRenameZone"
>;

type InspectorActions = Pick<
  ReturnType<typeof useStudioActions>,
  "openCodeView" | "handleCodeLangChange" | "handleApplyJson" | "handleExportJson"
>;

interface StudioInspectorContainerProps {
  mission: StudioMission;
  onWindPreviewChange: (value: WindEnvironmentSettings | null) => void;
  windVisualization: WindVisualizationMode;
  onWindVisualizationChange: (mode: WindVisualizationMode) => void;
  ui: InspectorUiState;
  drawing: InspectorDrawingState;
  simulation: InspectorSimulationState;
  scene: InspectorSceneState;
  commands: InspectorCommands;
  actions: InspectorActions;
  onSelectEvent: (event: SimEventItem) => void;
  aiModels: AIModelCardModel[];
  onImportAIModel: () => void;
  onDeleteAIModel: (modelId: string) => boolean;
  inspectorWidth: number | null;
  exclusionPlacement?: ReturnType<typeof useExclusionPlacementController>;
  onTargetMoveBridgeChange?: (bridge: ActiveTargetMoveBridge | null) => void;
}

export default function StudioInspectorContainer({
  mission,
  onWindPreviewChange,
  windVisualization,
  onWindVisualizationChange,
  ui,
  drawing,
  simulation,
  scene,
  commands,
  actions,
  onSelectEvent,
  aiModels,
  onImportAIModel,
  onDeleteAIModel,
  inspectorWidth,
  exclusionPlacement,
  onTargetMoveBridgeChange,
}: StudioInspectorContainerProps) {
  const routeDraftActive = ui.appTab === "plan" && ui.stage === "design" && drawing.tool === "route";
  const zoneDraftActive =
    ui.appTab === "plan" &&
    ui.stage === "design" &&
    (drawing.tool === "area" ||
      drawing.tool === "avoid" ||
      drawing.tool === "inclusion" ||
      drawing.tool === "noLanding");
  const routeDraftZ = Math.round(Math.max(drawing.drawingAltM, mission.takeoffAltM) * 10) / 10;
  const pendingCenter = drawing.pending[0];
  const selectedAIModelIds = mission.selectedAIModelIds ?? [
    ...new Set((mission.aiWorkflows ?? []).flatMap((workflow) => (workflow.modelId ? [workflow.modelId] : []))),
  ];
  const nonPlacedTakeoffMessage =
    drawing.tool === "avoid" && !exclusionPlacement?.activeExclusionDraft
      ? nonPlacedExclusionDraftTakeoffMessage(mission, {
          points: drawing.pending,
          shape: drawing.pendingShape,
          cursor: drawing.draftCursor,
          heightM: drawing.draftAvoidSettings.heightM,
          clearanceM: drawing.draftAvoidSettings.clearanceM,
          baseAltM: Math.round(Math.max(0, drawing.drawingAltM) * 10) / 10,
        })
      : null;
  const addWaypointToRoute = useCallback(
    (routeId?: string) => commands.onAddWaypointToRoute(routeId ?? ""),
    [commands.onAddWaypointToRoute],
  );
  const collapseInspectorPane = useCallback(() => ui.setRightOpen(false), [ui.setRightOpen]);

  return (
    <StudioInspector
      visible={ui.appTab === "plan" && ui.rightOpen}
      stageIsDesign={ui.stage === "design"}
      codeView={ui.codeView}
      routeDraftActive={routeDraftActive}
      zoneDraftActive={zoneDraftActive}
      routeDraft={{
        mission,
        pending: drawing.pending,
        routeDraftZ,
        setPending: drawing.setPending,
        onCancel: drawing.cancelPending,
        onCommit: commands.finishPending,
      }}
      zoneDraft={{
        kind:
          drawing.tool === "area" ||
          drawing.tool === "avoid" ||
          drawing.tool === "inclusion" ||
          drawing.tool === "noLanding"
            ? drawing.tool
            : "area",
        shape: drawing.pendingShape,
        placementStatus: nonPlacedTakeoffMessage ? "collision" : undefined,
        statusMessage: nonPlacedTakeoffMessage,
        onShapeChange: drawing.setPendingShape,
        pointCount: drawing.pending.length,
        canCommit:
          exclusionPlacement?.activeExclusionDraft && (drawing.tool === "avoid" || drawing.tool === "inclusion")
            ? exclusionPlacement.commitGate.ok
            : nonPlacedTakeoffMessage
              ? false
              : drawing.pendingShape === "polygon"
                ? drawing.pending.length >= 3 && isValidRing(drawing.pending)
                : drawing.pending.length === 1 &&
                  !!drawing.draftCursor &&
                  !!pendingCenter &&
                  Math.hypot(drawing.draftCursor.x - pendingCenter.x, drawing.draftCursor.y - pendingCenter.y) >= 0.5,
        area: drawing.draftAreaSettings,
        avoid: drawing.draftAvoidSettings,
        onAreaChange: drawing.setDraftAreaSettings,
        onAvoidChange: drawing.setDraftAvoidSettings,
        onCommit:
          exclusionPlacement?.activeExclusionDraft && (drawing.tool === "avoid" || drawing.tool === "inclusion")
            ? exclusionPlacement.commitExclusionDraft
            : commands.closePendingShape,
        onCancel: drawing.cancelPending,
        exclusionPlacement:
          exclusionPlacement?.activeExclusionDraft && (drawing.tool === "avoid" || drawing.tool === "inclusion")
            ? {
                mode: exclusionPlacement.draft.mode,
                minimumGapM: exclusionPlacement.draft.minimumGapM,
                floorAltitudeM: drawing.drawingAltM,
                status: exclusionPlacement.effectiveStatus,
                statusMessage: exclusionPlacement.effectiveStatusMessage,
                disabled:
                  exclusionPlacement.effectiveStatus === "loading" || !exclusionPlacement.resolver.isWorldActive,
                onModeChange: exclusionPlacement.onModeChange,
                onMinimumGapChange: exclusionPlacement.onMinimumGapChange,
                onFloorAltitudeChange: (meters) => drawing.setDrawingAltM(clampSnapRuler(meters)),
              }
            : undefined,
      }}
      design={{
        onTargetMoveBridgeChange,
        exclusionResolver: exclusionPlacement?.resolver,
        onEditedAvoidRulerChange: (
          exclusionPlacement as typeof exclusionPlacement & {
            onEditedAvoidRulerChange?: (ruler: EditedAvoidRuler | null) => void;
          }
        )?.onEditedAvoidRulerChange,
        mission: {
          mission,
          worldType: mission.worldType ?? "3D",
          transfers: simulation.derivedTransfers,
          issues: simulation.issues,
          selection: ui.selection,
        },
        sequence: {
          onSelect: ui.setSelection,
          onUpdateMission: commands.updateMissionFromPanel,
          onPreviewMission: commands.previewMissionFromPanel,
          onCommitPreview: commands.commitPanelPreview,
          onCancelPreview: commands.cancelPanelPreview,
          onAddWaypoint: addWaypointToRoute,
          onDeleteRoute: commands.onDeleteRoute,
          onDeleteWaypoint: commands.onDeleteWaypoint,
          onMoveWaypoint: commands.onMoveWaypoint,
          onReorderWaypoint: commands.onReorderWaypoint,
          onMoveAction: commands.onMoveAction,
          onInsertActionAt: commands.onInsertActionAt,
          onDeleteAction: commands.onDeleteAction,
          onAddZone: commands.onAddZone,
          onDeleteZone: commands.onDeleteZone,
          onRenameZone: commands.onRenameZone,
        },
        code: {
          codeView: ui.codeView,
          previewView: ui.previewView,
          codeDraft: ui.codeDraft,
          codeLang: ui.codeLang,
          jsonDraft: ui.jsonDraft,
          jsonError: ui.jsonError,
          onCodeViewChange: actions.openCodeView,
          onPreviewViewChange: ui.setPreviewView,
          onCodeDraftChange: ui.setCodeDraft,
          onCodeLangChange: actions.handleCodeLangChange,
          onJsonDraftChange: ui.setJsonDraft,
          onApplyJson: actions.handleApplyJson,
          onExportJson: actions.handleExportJson,
        },
        aiModels: {
          aiModels,
          aiModelsOpen: ui.aiModelsOpen,
          selectedAIModelIds,
          onAIModelsOpenChange: ui.setAIModelsOpen,
          onSelectedAIModelIdsChange: (modelIds) =>
            commands.updateMissionFromPanel(
              { ...mission, selectedAIModelIds: modelIds },
              "AI model selection updated.",
            ),
          onImportAIModel,
          onDeleteAIModel,
        },
        handlers: {
          onDetailEditStateChange: ui.setDetailEditActive,
          onCollapsePane: collapseInspectorPane,
          onAnnounce: ui.say,
          previewPositionRef: scene.previewPositionRef,
          previewFleetPositionsRef: scene.previewFleetPositionsRef,
          previewCaptureRef: scene.previewCaptureRef,
        },
      }}
      inspectorWidth={inspectorWidth}
      simulation={{
        sceneRef: scene.sceneRef,
        mission,
        onUpdateMission: commands.updateMissionFromPanel,
        onWindPreviewChange,
        windVisualization,
        onWindVisualizationChange,
        plan: simulation.plan,
        gateReason: simulation.gate.reason,
        telemetry: simulation.telemetry,
        status: simulation.sim.status,
        simT: simulation.sim.simT,
        totalT: simulation.totalT,
        runIndex: simulation.sim.runIndex,
        log: simulation.sim.log,
        fired: simulation.sim.fired,
        settings: ui.settings,
        settingsOpen: ui.simSettingsOpen,
        onSettingsOpenChange: ui.setSimSettingsOpen,
        onSettingsChange: (nextSettings) => {
          ui.setSettings(nextSettings);
          ui.say("Simulation settings updated.");
        },
        showConsole: ui.codeView,
        onRun: simulation.sim.start,
        onPause: simulation.sim.pause,
        onResume: simulation.sim.resume,
        onAbort: simulation.sim.abort,
        onRestart: simulation.sim.restart,
        onSelectEvent,
        tab: ui.simTab,
        onTabChange: ui.setSimTab,
      }}
    />
  );
}
