import { memo, useState } from "react";
import {
  getSelectedAIModels,
  openAIModelManager as requestAIModelManager,
} from "@/features/design/panels/ai-model-manager-toast";
import { DesignPanelTabs } from "@/features/design/panels/design-panel-tabs";
import {
  zoneKindOf,
  type CameraActionKind,
  type SceneSelection,
  type StudioMission,
  type ValidationIssue,
} from "@/domain/mission-model";
import type { DerivedTransfer } from "@/domain/transfer-planner";
import MissionPreview from "@/features/simulation/mission-preview";
import type { PreviewDronePose } from "@/features/simulation/mission-preview-model";
import { ReconSettingsPage } from "@/features/design/panels/reconnaissance-inspector";
import { DesignSequenceBlocks } from "@/features/design/sequence/design-sequence-blocks";
import MissionSettingsCard, { MissionChecksCard } from "@/features/design/panels/mission-settings-card";
import { MissionSettingsToastHost } from "@/features/design/panels/mission-settings-toast";
import CodeInspectorPanel from "@/features/design/panels/code-inspector-panel";
import type { AIModelCardModel } from "@/ui/components/ai-model-card";
import AvoidInspectorCard from "@/features/design/panels/avoid-inspector-card";
import { AvoidEditPanel } from "@/features/design/panels/avoid-edit-panel";
import type { SequenceDropPosition } from "@/features/design/sequence/sequence-drag";
import useDesignPanelState from "./use-design-panel-state";
import { AreaEditPanel } from "@/features/design/panels/area-edit-panel";
import { RouteEditPanel } from "@/features/design/panels/route-edit-panel";
import { MoveTargetPanel } from "@/features/design/panels/move-target-panel";
import useTargetMoveActions from "./use-target-move-actions";
import type { MissionMoveTarget } from "@/domain/mission-move";
import { FlightZoneCard } from "@/features/design/panels/flight-zone-card";
import { resolveMissionBlockCameraProfile } from "@/shared/drone-camera";
import type { EditedAvoidRuler } from "./exclusion-edit-ruler";
export { ZoneDraftPanel } from "@/features/design/drawing/zone-draft-panel";
export interface DesignPanelMissionProps {
  mission: StudioMission;
  worldType: "2D" | "3D";
  transfers: DerivedTransfer[];
  issues: ValidationIssue[];
  selection: SceneSelection | null;
}
export interface DesignPanelSequenceProps {
  onSelect: (sel: SceneSelection | null) => void;
  onUpdateMission: (next: StudioMission, label?: string) => void;
  onPreviewMission: (next: StudioMission, options?: { skipRoutingRefresh?: boolean }) => void;
  onCommitPreview: (next: StudioMission, label?: string) => void;
  onCancelPreview: () => void;
  onAddWaypoint: (routeId?: string) => void;
  onDeleteRoute: (routeId: string) => void;
  onDeleteWaypoint: (id: string) => void;
  onMoveWaypoint: (id: string, dir: -1 | 1) => void;
  onReorderWaypoint: (id: string, toIndex: number) => void;
  onMoveAction: (
    fromWpId: string,
    actionId: string,
    toWpId: string,
    toActionId?: string,
    position?: SequenceDropPosition,
  ) => void;
  onInsertActionAt: (wpId: string, actionIndex: number, kind: CameraActionKind) => void;
  onDeleteAction: (wpId: string, actionId: string) => void;
  onAddZone: (kind: "area" | "avoid") => void;
  onDeleteZone: (kind: "area" | "avoid", id: string) => void;
  onRenameZone: (kind: "area" | "avoid", id: string, label: string) => void;
}
export interface DesignPanelCodeProps {
  codeView: boolean;
  previewView: boolean;
  codeDraft: string;
  codeLang: "python" | "json";
  jsonDraft: string;
  jsonError: string | null;
  onCodeViewChange: (code: boolean) => void;
  onPreviewViewChange: (preview: boolean) => void;
  onCodeDraftChange: (text: string) => void;
  onCodeLangChange: (lang: "python" | "json") => void;
  onJsonDraftChange: (text: string) => void;
  onApplyJson: () => void;
  onExportJson: () => void;
}
export interface DesignPanelAIModelsProps {
  aiModels: AIModelCardModel[];
  aiModelsOpen: boolean;
  selectedAIModelIds: string[];
  onAIModelsOpenChange: (open: boolean) => void;
  onSelectedAIModelIdsChange: (modelIds: string[]) => void;
  onImportAIModel: () => void;
  onDeleteAIModel: (modelId: string) => boolean;
}
export interface DesignPanelHandlersProps {
  onDetailEditStateChange: (active: boolean) => void;
  onCollapsePane: () => void;
  onAnnounce: (text: string) => void;
  previewPositionRef: { current: { x: number; y: number; z: number } | null };
  previewFleetPositionsRef?: { current: PreviewDronePose[] };
  previewCaptureRef: { current: string | null };
}
export interface DesignPanelProps {
  mission: DesignPanelMissionProps;
  sequence: DesignPanelSequenceProps;
  code: DesignPanelCodeProps;
  aiModels: DesignPanelAIModelsProps;
  handlers: DesignPanelHandlersProps;
  exclusionResolver?: import("@/features/studio/use-exclusion-placement-resolver").ExclusionPlacementResolverHandle;
  onEditedAvoidRulerChange?: (ruler: EditedAvoidRuler | null) => void;
  onTargetMoveBridgeChange?: (
    bridge: import("@/features/design/target-move-bridge").ActiveTargetMoveBridge | null,
  ) => void;
}
function DesignPanel({
  mission: missionProps,
  sequence,
  code,
  aiModels,
  handlers,
  exclusionResolver,
  onEditedAvoidRulerChange,
  onTargetMoveBridgeChange,
}: DesignPanelProps) {
  const { mission, worldType, issues, selection } = missionProps;
  const {
    codeView,
    previewView,
    codeDraft,
    codeLang,
    jsonDraft,
    jsonError,
    onCodeViewChange,
    onPreviewViewChange,
    onCodeDraftChange,
    onCodeLangChange,
    onJsonDraftChange,
    onApplyJson,
    onExportJson,
  } = code;
  const { aiModels: modelList, aiModelsOpen, selectedAIModelIds, onAIModelsOpenChange, onDeleteAIModel } = aiModels;
  const {
    onSelect,
    onUpdateMission,
    onPreviewMission,
    onCommitPreview,
    onDeleteRoute,
    onDeleteWaypoint,
    onReorderWaypoint,
    onMoveAction,
    onInsertActionAt,
    onDeleteAction,
    onDeleteZone,
  } = sequence;
  const { onAnnounce, previewPositionRef, previewFleetPositionsRef, previewCaptureRef } = handlers;
  const openAIModelManager = () => requestAIModelManager(aiModelsOpen, onAIModelsOpenChange);
  const availableAIModels = getSelectedAIModels(modelList, selectedAIModelIds);
  const settingsTooltip =
    "These settings are packaged into the mission file and sent to the drone for autonomous execution.";
  const {
    routes,
    missionSequence,
    isFinalSequenceItem,
    transferFrom,
    isCollapsed,
    toggleCollapsed,
    editingAreaId,
    setEditingAreaId,
    editingAvoidId,
    setEditingAvoidId,
    areaDraft,
    setAreaDraft,
    startAreaEdit,
    previewAreaDraft,
    cancelAreaEdit,
    commitAreaEdit,
    routeEdit,
    avoidDraft,
    setAvoidDraft,
    startAvoidEdit,
    syncAvoidDraftChange,
    cancelAvoidEdit,
    commitAvoidEdit,
    avoidEditPlacementProps,
    reconTarget,
    reconDraft,
    openReconSettings,
    updateReconDraft,
    cancelReconSettings,
    commitReconSettings,
    routeRecon,
    areaRecon,
    grabValid,
    orderedWaypoints,
    pickUpWaypoint,
    previewMoveWaypoint,
    dropPreviewWaypoint,
    cancelPreviewWaypoint,
  } = useDesignPanelState({
    mission: missionProps,
    sequence,
    handlers,
    exclusionResolver,
    onEditedAvoidRulerChange,
  });
  const move = useTargetMoveActions({
    ...sequence,
    mission,
    worldType,
    onDetailEditStateChange: handlers.onDetailEditStateChange,
    exclusionResolver,
    onTargetMoveBridgeChange,
  });
  const startMoveTarget = (target: MissionMoveTarget) => {
    routeEdit.clearRouteEditState();
    [setEditingAreaId, setAreaDraft, setEditingAvoidId, setAvoidDraft].forEach((clear) => clear(null));
    move.startMoveTarget(target);
  };
  const startMoveZone = (zone: StudioMission["avoids"][number]) =>
    startMoveTarget({ kind: zoneKindOf(zone) === "noLanding" ? "noLanding" : "inclusion", id: zone.id });
  const [settingsOpen, setSettingsOpen] = useState(true);
  if (move.movingTarget) return <MoveTargetPanel mission={mission} move={move} />;
  if (reconTarget !== null) {
    return (
      <>
        <MissionSettingsToastHost />
        <ReconSettingsPage
          codeView={codeView}
          target={reconTarget}
          value={reconDraft}
          cameraProfile={
            reconTarget.kind === "area"
              ? resolveMissionBlockCameraProfile(
                  mission,
                  mission.areas.find((area) => area.id === reconTarget.id)?.assignedDroneId,
                )
              : resolveMissionBlockCameraProfile(
                  mission,
                  mission.routes?.find((route) => route.id === reconTarget.id)?.assignedDroneId,
                )
          }
          onChange={updateReconDraft}
          onBack={cancelReconSettings}
          onCancel={cancelReconSettings}
          onSave={commitReconSettings}
        />
      </>
    );
  }
  if (editingAreaId !== null && areaDraft !== null) {
    return (
      <>
        <MissionSettingsToastHost />
        <AreaEditPanel
          draft={areaDraft}
          cameraProfile={resolveMissionBlockCameraProfile(mission, areaDraft.assignedDroneId)}
          onDraftChange={(nextDraft) => previewAreaDraft(areaDraft.id, nextDraft)}
          onCancel={cancelAreaEdit}
          onCommit={() => commitAreaEdit(areaDraft.id, areaDraft)}
        />
      </>
    );
  }
  if (routeEdit.editingRouteId !== null) {
    return (
      <RouteEditPanel
        routeId={routeEdit.editingRouteId}
        mission={mission}
        worldType={worldType}
        onFloorChange={routeEdit.previewRouteFloor}
        onCancel={routeEdit.cancelRouteEdit}
        onCommit={routeEdit.commitRouteEdit}
      />
    );
  }
  if (editingAvoidId !== null && avoidDraft !== null) {
    return (
      <>
        <MissionSettingsToastHost />
        <AvoidEditPanel
          draft={avoidDraft}
          placement={avoidEditPlacementProps}
          onDraftChange={syncAvoidDraftChange}
          onCancel={cancelAvoidEdit}
          onCommit={() => commitAvoidEdit(avoidDraft)}
        />
      </>
    );
  }
  return (
    <>
      <MissionSettingsToastHost />
      <div
        className={`ms-inspector box-border flex h-full min-h-0 flex-col gap-0 overflow-hidden${codeView ? " ms-inspector-code" : ""}`}
        data-testid="ms-design-panel"
      >
        <div className="ms-inspector-main flex min-h-0 flex-1 flex-col">
          {/* Pane tabs: Design, Code and the photogrammetry route Preview. */}
          <div className="ms-pane-head shrink-0 bg-card z-2 in-[.ms-inspector]:bg-card">
            <DesignPanelTabs
              codeView={codeView}
              previewView={previewView}
              canChangeView={editingAreaId === null && editingAvoidId === null && move.movingTarget === null}
              aiModelsOpen={aiModelsOpen}
              onCodeViewChange={onCodeViewChange}
              onPreviewViewChange={onPreviewViewChange}
              onAIModelsOpenChange={onAIModelsOpenChange}
            />
            {!codeView &&
              !previewView &&
              editingAreaId === null &&
              editingAvoidId === null &&
              move.movingTarget === null && (
                <MissionSettingsCard
                  mission={mission}
                  open={settingsOpen}
                  tooltip={settingsTooltip}
                  onOpenChange={setSettingsOpen}
                  onUpdateMission={onUpdateMission}
                  onAnnounce={onAnnounce}
                />
              )}
          </div>
          <div
            className={`${codeView ? "flex flex-1 flex-col overflow-hidden" : previewView ? "flex-1 overflow-y-auto p-3" : "flex flex-1 flex-col gap-3 overflow-y-auto p-3"} min-h-0`}
          >
            {codeView ? (
              <CodeInspectorPanel
                codeLang={codeLang}
                codeDraft={codeDraft}
                jsonDraft={jsonDraft}
                jsonError={jsonError}
                onCodeLangChange={onCodeLangChange}
                onCodeDraftChange={onCodeDraftChange}
                onJsonDraftChange={onJsonDraftChange}
                onApplyJson={onApplyJson}
                onExportJson={onExportJson}
              />
            ) : previewView ? (
              <MissionPreview
                mission={mission}
                onSelectWaypoint={(id) => onSelect({ kind: "waypoint", id })}
                previewPositionRef={previewPositionRef}
                previewFleetPositionsRef={previewFleetPositionsRef}
                previewCaptureRef={previewCaptureRef}
              />
            ) : (
              <>
                <DesignSequenceBlocks
                  mission={mission}
                  worldType={worldType}
                  selection={selection}
                  missionSequence={missionSequence}
                  routes={routes}
                  orderedWaypoints={orderedWaypoints}
                  grabbedWaypointId={grabValid?.id ?? null}
                  editingAreaId={editingAreaId}
                  editingAvoidId={editingAvoidId}
                  areaDraft={areaDraft}
                  isCollapsed={isCollapsed}
                  toggleCollapsed={toggleCollapsed}
                  routeRecon={routeRecon}
                  areaRecon={areaRecon}
                  transferFrom={transferFrom}
                  isFinalSequenceItem={isFinalSequenceItem}
                  onOpenRecon={openReconSettings}
                  onUpdateMission={onUpdateMission}
                  onPreviewMission={onPreviewMission}
                  onCommitPreview={onCommitPreview}
                  onSelect={onSelect}
                  onDeleteRoute={onDeleteRoute}
                  onEditRoute={routeEdit.startRouteEdit}
                  onMoveRoute={(route) => startMoveTarget({ kind: "route", id: route.id })}
                  onMoveArea={(area) => startMoveTarget({ kind: "area", id: area.id })}
                  onDeleteWaypoint={onDeleteWaypoint}
                  onReorderWaypoint={onReorderWaypoint}
                  onMoveAction={onMoveAction}
                  onInsertActionAt={onInsertActionAt}
                  aiModels={availableAIModels}
                  onManageAIModels={openAIModelManager}
                  onDeleteAIModel={onDeleteAIModel}
                  onDeleteAction={onDeleteAction}
                  onDeleteZone={onDeleteZone}
                  onAnnounce={onAnnounce}
                  onPickUpWaypoint={pickUpWaypoint}
                  onPreviewMoveWaypoint={previewMoveWaypoint}
                  onDropPreviewWaypoint={dropPreviewWaypoint}
                  onCancelPreviewWaypoint={cancelPreviewWaypoint}
                  onStartAreaEdit={startAreaEdit}
                  onPreviewAreaDraft={previewAreaDraft}
                  onCancelAreaEdit={cancelAreaEdit}
                  onCommitAreaEdit={commitAreaEdit}
                />
                {mission.avoids
                  .filter((zone) => editingAreaId === null && (editingAvoidId === null || editingAvoidId === zone.id))
                  .map((zone) =>
                    zoneKindOf(zone) !== "exclusion" ? (
                      <FlightZoneCard
                        key={zone.id}
                        zone={zone}
                        onMove={() => startMoveZone(zone)}
                        onDelete={() => onDeleteZone("avoid", zone.id)}
                        onEdit={zoneKindOf(zone) === "inclusion" ? () => startAvoidEdit(zone) : undefined}
                      />
                    ) : (
                      <AvoidInspectorCard
                        key={zone.id}
                        zone={zone}
                        onMove={() => startMoveTarget({ kind: "avoid", id: zone.id })}
                        onEdit={() => startAvoidEdit(zone)}
                        onDelete={() => onDeleteZone("avoid", zone.id)}
                      />
                    ),
                  )}
                <MissionChecksCard issues={issues} hidden={editingAreaId !== null || editingAvoidId !== null} />
              </>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
export default memo(DesignPanel);
