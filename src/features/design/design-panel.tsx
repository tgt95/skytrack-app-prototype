/* design-panel.tsx — right inspector for the Design stage: route card,
   waypoint/END sequence, zones, validation, mission props, code view. */

import { memo, useState } from "react";
import {
  getSelectedAIModels,
  openAIModelManager as requestAIModelManager,
} from "./panels/ai-model-manager-toast";
import { DesignPanelTabs } from "./panels/design-panel-tabs";
import {
  windEnvironmentOf,
  zoneKindOf,
  type CameraActionKind,
  type SceneSelection,
  type StudioMission,
  type ValidationIssue,
  type WindEnvironmentSettings,
} from "@/domain/mission-model";
import type { DerivedTransfer } from "@/domain/transfer-planner";
import type { WindVisualizationMode } from "@/features/simulation/wind-visualization";
import MissionPreview from "@/features/simulation/mission-preview";
import { ReconSettingsPage } from "./panels/reconnaissance-inspector";
import { DesignSequenceBlocks } from "./sequence/design-sequence-blocks";
import MissionSettingsCard, {
  MissionChecksCard,
} from "./panels/mission-settings-card";
import { MissionSettingsToastHost } from "./panels/mission-settings-toast";
import CodeInspectorPanel from "./panels/code-inspector-panel";
import type { AIModelCardModel } from "@/ui/components/ai-model-card";
import AvoidInspectorCard from "./panels/avoid-inspector-card";
import type { SequenceDropPosition } from "./sequence/sequence-drag";
import useDesignPanelState from "./use-design-panel-state";
import { WindEnvironmentSettingsSubpage } from "./panels/wind-environment-settings-subpage";
import { AreaEditPanel } from "./panels/area-edit-panel";
import { useAreaEditActions } from "./use-area-edit-actions";
import { FlightZoneCard } from "./panels/flight-zone-card";
export { ZoneDraftPanel } from "./drawing/zone-draft-panel";

export interface DesignPanelProps {
  mission: StudioMission;
  worldType: "2D" | "3D";
  transfers: DerivedTransfer[];
  issues: ValidationIssue[];
  selection: SceneSelection | null;
  codeView: boolean;
  previewView: boolean;
  codeDraft: string;
  codeLang: "python" | "json";
  aiModels: AIModelCardModel[];
  aiModelsOpen: boolean;
  selectedAIModelIds: string[];
  onAIModelsOpenChange: (open: boolean) => void;
  onSelectedAIModelIdsChange: (modelIds: string[]) => void;
  onImportAIModel: () => void;
  onDeleteAIModel: (modelId: string) => boolean;
  jsonDraft: string;
  jsonError: string | null;
  onCodeViewChange: (code: boolean) => void;
  onPreviewViewChange: (preview: boolean) => void;
  onCodeDraftChange: (text: string) => void;
  onCodeLangChange: (lang: "python" | "json") => void;
  onJsonDraftChange: (text: string) => void;
  onApplyJson: () => void;
  onExportJson: () => void;
  onSelect: (sel: SceneSelection | null) => void;
  onUpdateMission: (next: StudioMission, label?: string) => void;
  onWindPreviewChange: (value: WindEnvironmentSettings | null) => void;
  windVisualization: WindVisualizationMode;
  onWindVisualizationChange: (mode: WindVisualizationMode) => void;
  onPreviewMission: (next: StudioMission, options?: { skipRoutingRefresh?: boolean }) => void;
  onCommitPreview: (next: StudioMission, label?: string) => void;
  onCancelPreview: () => void;
  onDetailEditStateChange: (active: boolean) => void;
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
  onInsertActionAt: (
    wpId: string,
    actionIndex: number,
    kind: CameraActionKind,
  ) => void;
  onDeleteAction: (wpId: string, actionId: string) => void;
  onAddZone: (kind: "area" | "avoid") => void;
  onDeleteZone: (kind: "area" | "avoid", id: string) => void;
  onRenameZone: (kind: "area" | "avoid", id: string, label: string) => void;
  onCollapsePane: () => void;
  onAnnounce: (text: string) => void;
  previewPositionRef: { current: { x: number; y: number; z: number } | null };
  previewCaptureRef: { current: string | null };
}

function DesignPanel(props: DesignPanelProps) {
  const {
    mission,
    worldType,
    issues,
    selection,
    codeView,
    previewView,
    codeDraft,
    codeLang,
    aiModelsOpen,
    onAIModelsOpenChange,
    jsonDraft,
    jsonError,
    onCodeViewChange,
    onPreviewViewChange,
    onCodeDraftChange,
    onCodeLangChange,
    onJsonDraftChange,
    onApplyJson,
    onExportJson,
    onSelect,
    onUpdateMission,
    onWindPreviewChange,
    windVisualization,
    onWindVisualizationChange,
    onPreviewMission,
    onCommitPreview,
    onCancelPreview,
    onDetailEditStateChange,
    onDeleteRoute,
    onDeleteWaypoint,
    onReorderWaypoint,
    onMoveAction,
    onInsertActionAt,
    onDeleteAction,
    onDeleteZone,
    onAnnounce,
    previewPositionRef,
    previewCaptureRef,
  } = props;
  const openAIModelManager = () =>
    requestAIModelManager(aiModelsOpen, onAIModelsOpenChange);
  const availableAIModels = getSelectedAIModels(
    props.aiModels,
    props.selectedAIModelIds,
  );
  const missionSettingsTooltip =
    "These settings are packaged into the mission file and sent to the drone. They govern how the drone executes the route autonomously in the field.";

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
    avoidDraft,
    setAvoidDraft,
    reconTarget,
    reconDraft,
    openReconSettings,
    updateReconDraft,
    cancelReconSettings,
    commitReconSettings,
    routeRecon,
    areaRecon,
    toggleRouteRecon,
    grabValid,
    orderedWaypoints,
    pickUpWaypoint,
    previewMoveWaypoint,
    dropPreviewWaypoint,
    cancelPreviewWaypoint,
  } = useDesignPanelState(props);
  const [settingsOpen, setSettingsOpen] = useState(true);
  const [windSettingsOpen, setWindSettingsOpen] = useState(false);
  const { startAreaEdit, previewAreaDraft, cancelAreaEdit, commitAreaEdit } = useAreaEditActions({
    mission,
    editingAvoidId,
    onCancelPreview,
    onDetailEditStateChange,
    onPreviewMission,
    onCommitPreview,
    setEditingAreaId,
    setEditingAvoidId,
    setAreaDraft,
    setAvoidDraft,
  });

  const openWindSettings = () => {
    onWindPreviewChange(windEnvironmentOf(mission));
    setWindSettingsOpen(true);
  };

  if (reconTarget !== null) {
    return (
      <>
        <MissionSettingsToastHost />
        <ReconSettingsPage
          codeView={codeView}
          target={reconTarget}
          value={reconDraft}
          onChange={updateReconDraft}
          onBack={cancelReconSettings}
          onCancel={cancelReconSettings}
          onSave={commitReconSettings}
        />
      </>
    );
  }

  if (windSettingsOpen) {
    return (
      <WindEnvironmentSettingsSubpage
        mission={mission}
        onUpdateMission={onUpdateMission}
        onWindPreviewChange={onWindPreviewChange}
        windVisualization={windVisualization}
        onWindVisualizationChange={onWindVisualizationChange}
        onClose={() => {
          onWindPreviewChange(null);
          setWindSettingsOpen(false);
        }}
      />
    );
  }

  if (editingAreaId !== null && areaDraft !== null) {
    return (
      <>
        <MissionSettingsToastHost />
        <AreaEditPanel
          draft={areaDraft}
          onDraftChange={(nextDraft) =>
            previewAreaDraft(areaDraft.id, nextDraft)
          }
          onCancel={cancelAreaEdit}
          onCommit={() => commitAreaEdit(areaDraft.id, areaDraft)}
        />
      </>
    );
  }

  return (
    <>
    <MissionSettingsToastHost />
    <div
      className={`ms-inspector flex flex-col gap-3${codeView ? " ms-inspector-code h-full min-h-0 box-border" : ""}`}
      data-testid="ms-design-panel"
    >
      <div className="ms-inspector-main flex min-h-0 flex-1 flex-col">
        {/* Pane tabs: Design, Code and the photogrammetry route Preview. */}
        <div className="ms-pane-head sticky top-0 bg-(--card) z-2 in-[.ms-inspector]:bg-(--card)">
          <DesignPanelTabs
            codeView={codeView}
            previewView={previewView}
            canChangeView={editingAreaId === null && editingAvoidId === null}
            aiModelsOpen={aiModelsOpen}
            onCodeViewChange={onCodeViewChange}
            onPreviewViewChange={onPreviewViewChange}
            onAIModelsOpenChange={onAIModelsOpenChange}
          />
          {!codeView &&
            !previewView &&
            editingAreaId === null &&
            editingAvoidId === null && (
              <MissionSettingsCard
                mission={mission}
                open={settingsOpen}
                tooltip={missionSettingsTooltip}
                onOpenChange={setSettingsOpen}
                onUpdateMission={onUpdateMission}
                onAnnounce={onAnnounce}
                onOpenWindSettings={openWindSettings}
              />
            )}
        </div>

        <div className={`${!codeView ? 'p-3' : ''} ${(!codeView && !previewView) && 'flex flex-col gap-3'} min-h-0 h-full`}>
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
                onToggleRouteRecon={toggleRouteRecon}
                onOpenRecon={openReconSettings}
                onUpdateMission={onUpdateMission}
                onPreviewMission={onPreviewMission}
                onCommitPreview={onCommitPreview}
                onSelect={onSelect}
                onDeleteRoute={onDeleteRoute}
                onDeleteWaypoint={onDeleteWaypoint}
                onReorderWaypoint={onReorderWaypoint}
                onMoveAction={onMoveAction}
                onInsertActionAt={onInsertActionAt}
                aiModels={availableAIModels}
                onManageAIModels={openAIModelManager}
                onDeleteAIModel={props.onDeleteAIModel}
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
                .filter(
                  (zone) =>
                    editingAreaId === null &&
                    (editingAvoidId === null || editingAvoidId === zone.id),
                )
                .map((zone) => zoneKindOf(zone) !== "exclusion" ? <FlightZoneCard key={zone.id} zone={zone} onDelete={() => onDeleteZone("avoid", zone.id)} /> : (
                  <AvoidInspectorCard
                    key={zone.id}
                    zone={zone}
                    draft={avoidDraft?.id === zone.id ? avoidDraft : zone}
                    editing={editingAvoidId === zone.id}
                    onEdit={() => {
                      if (editingAreaId) onCancelPreview();
                      setEditingAreaId(null);
                      setAreaDraft(null);
                      onDetailEditStateChange(true);
                      setEditingAvoidId(zone.id);
                      setAvoidDraft({
                        ...zone,
                        type: zone.type ?? "obstacle",
                        heightM: zone.heightM ?? 15,
                        clearanceM: zone.clearanceM ?? 2,
                      });
                    }}
                    onDelete={() => onDeleteZone("avoid", zone.id)}
                    onPreviewDraft={(nextDraft) => {
                      setAvoidDraft(nextDraft);
                      onPreviewMission({
                        ...mission,
                        avoids: mission.avoids.map((item) =>
                          item.id === zone.id ? nextDraft : item,
                        ),
                      });
                    }}
                    onCancelEdit={() => {
                      onCancelPreview();
                      setEditingAvoidId(null);
                      setAvoidDraft(null);
                      onDetailEditStateChange(false);
                    }}
                    onCommitEdit={(nextDraft) => {
                      onCommitPreview(
                        {
                          ...mission,
                          avoids: mission.avoids.map((item) =>
                            item.id === zone.id ? nextDraft : item,
                          ),
                        },
                        "Exclusion zone updated.",
                      );
                      setEditingAvoidId(null);
                      setAvoidDraft(null);
                      onDetailEditStateChange(false);
                    }}
                  />
                ))}
              <MissionChecksCard
                issues={issues}
                hidden={editingAreaId !== null || editingAvoidId !== null}
              />
            </>
          )}
        </div>
      </div>
    </div>
    </>
  );
}

export default memo(DesignPanel);
