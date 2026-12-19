import { useCallback, useMemo } from "react";
import type { ReactNode } from "react";
import type { useAddressSearch } from "@/features/search/use-address-search";
import type { StudioMission } from "@/domain/mission-model";
import type { WindEnvironmentSettings } from "@/domain/mission-model";
import type { WindVisualizationMode } from "@/features/simulation/wind-visualization";
import type { MissionWorldModelSource } from "@/features/scene/mission-scene-types";
import type { StudioCommandsModel } from "./use-mission-commands";
import type { useStudioRouting } from "./use-studio-routing";
import type { useStudioSceneSession } from "./use-studio-scene-session";
import type { useStudioSimulationModel } from "./use-studio-simulation-model";
import type { StudioUiState } from "./use-studio-ui-state";
import type { useDrawingSession } from "./use-drawing-session";
import { clampSnapRuler } from "@/features/design/drawing/drawing-altitude-utils";
import { useDialogFocusReturn } from "./use-dialog-focus-return";
import { useStableCallback } from "@/shared/use-stable-callback";
import StudioSceneViewport from "./studio-scene-viewport";

interface StudioShellSceneViewportProps {
  mission: StudioMission;
  windPreview: WindEnvironmentSettings | null;
  windVisualization: WindVisualizationMode;
  ui: StudioUiState;
  drawing: ReturnType<typeof useDrawingSession>;
  routing: ReturnType<typeof useStudioRouting>;
  simulation: ReturnType<typeof useStudioSimulationModel>;
  scene: ReturnType<typeof useStudioSceneSession>;
  addressSearch: ReturnType<typeof useAddressSearch>;
  commands: StudioCommandsModel;
  worldModel: MissionWorldModelSource;
  sceneDrawingAltitudeM: number;
  dialogFocus: ReturnType<typeof useDialogFocusReturn>;
  designToolbar: ReactNode;
}

export function StudioShellSceneViewport({
  mission,
  windPreview,
  windVisualization,
  ui,
  drawing,
  routing,
  simulation,
  scene,
  addressSearch,
  commands,
  worldModel,
  sceneDrawingAltitudeM,
  dialogFocus,
  designToolbar,
}: StudioShellSceneViewportProps) {
  const {
    stage,
    selection,
    settings,
    basemapStyle,
    showPhotoMarkers,
    showCameraFootprint,
    showWindVisualization,
    footprintOpacity,
  } = ui;
  const {
    tool,
    pending,
    pendingShape,
    draftCursor,
    closeDraftAtStart,
    drawingAltM,
    draftAreaSettings,
    draftAvoidSettings,
  } = drawing;
  const { missionDroneValue, missionDroneChoices, selectableMissionWorlds } = routing;
  const selectedWorld = selectableMissionWorlds.find((world) =>
    mission.worldId ? world.id === mission.worldId : world.name === mission.world,
  );
  const { plan, sim } = simulation;
  const { sceneRef, previewPositionRef, previewFleetPositionsRef, previewCaptureRef, onSceneReadinessChange } = scene;
  const drawingActive =
    tool === "route" || tool === "area" || tool === "avoid" || tool === "inclusion" || tool === "noLanding";
  const editModeActive = stage === "design" && (drawingActive || ui.detailEditActive);
  const simActive = stage === "simulation";
  const searchMarker = useMemo(() => addressSearch.visibleSearchMarker, [addressSearch.visibleSearchMarker]);
  const onPickWaypoint = useCallback(
    (id: string) => {
      ui.setSelection({ kind: "waypoint", id });
      const waypoint = mission.waypoints.find((item) => item.id === id);
      if (waypoint) ui.say(`Waypoint ${waypoint.seq} selected.`);
    },
    [mission.waypoints, ui.say, ui.setSelection],
  );
  const onPickZone = useCallback(
    (kind: "area" | "avoid", id: string) => {
      ui.setSelection({ kind, id });
      const zone = mission.avoids.find((item) => item.id === id);
      const label =
        kind === "area"
          ? "Area"
          : zone?.zoneKind === "inclusion"
            ? "Inclusion zone"
            : zone?.zoneKind === "noLanding"
              ? "No landing zone"
              : "Exclusion zone";
      ui.say(`${label} selected.`);
    },
    [mission.avoids, ui.say, ui.setSelection],
  );
  const onClearSelection = useCallback(() => ui.setSelection(null), [ui.setSelection]);
  const onScenePoint = useStableCallback(commands.onScenePoint);
  const onDraftHover = useCallback(drawing.onDraftHover, [drawing.onDraftHover]);
  const onClosePending = useStableCallback(commands.closePendingShape);
  const onInsertWaypoint = useStableCallback(commands.insertWaypointAt);
  const onRemoveWaypoint = useStableCallback(commands.removeWaypointById);
  const onWaypointAltitudeChange = useStableCallback(commands.onWaypointAltitudeChange);
  const onWaypointPositionChange = useStableCallback(commands.onWaypointPositionChange);
  const onAvoidHeightChange = useStableCallback(commands.onAvoidHeightChange);
  const onPendingPositionChange = useCallback(drawing.onPendingPositionChange, [drawing.onPendingPositionChange]);
  const onPendingAltitudeChange = useCallback(drawing.onPendingAltitudeChange, [drawing.onPendingAltitudeChange]);
  const onInsertPendingPoint = useCallback(drawing.onInsertPendingPoint, [drawing.onInsertPendingPoint]);
  const onRemovePendingPoint = useCallback(drawing.onRemovePendingPoint, [drawing.onRemovePendingPoint]);
  const onReadinessChange = useCallback(onSceneReadinessChange, [onSceneReadinessChange]);

  return (
    <StudioSceneViewport
      mission={mission}
      designToolbar={designToolbar}
      windPreview={windPreview}
      windVisualization={windVisualization}
      hideContextCards={ui.aiModelsOpen || stage === "simulation"}
      sceneRef={sceneRef}
      sceneProps={{
        mission,
        tool: stage === "design" ? tool : "select",
        selection,
        simActive,
        simulationRunning: sim.status === "running",
        clockRef: sim.clockRef,
        previewPositionRef,
        previewFleetPositionsRef,
        previewCaptureRef,
        plan,
        reducedMotion: settings.reducedMotion,
        showPhotoMarkers,
        showCameraFootprint,
        footprintOpacity,
        showAreaSurface: editModeActive,
        basemap: basemapStyle,
        searchMarker,
        worldModel,
        pendingPoints: pending,
        pendingShape,
        draftCursor,
        closeDraftAtStart,
        draftAreaSettings,
        draftAvoidSettings,
        drawingAltM: sceneDrawingAltitudeM,
        planeVisible: drawingActive && stage === "design",
        onPickWaypoint,
        onPickZone,
        onClearSelection,
        onScenePoint,
        onDraftHover,
        onClosePending,
        onInsertWaypoint,
        onRemoveWaypoint,
        onWaypointAltitudeChange,
        onWaypointPositionChange,
        onAvoidHeightChange,
        onPendingPositionChange,
        onPendingAltitudeChange,
        onInsertPendingPoint,
        onRemovePendingPoint,
        onReadinessChange,
      }}
      editModeActive={editModeActive}
      drawing={drawingActive}
      stageIsDesign={stage === "design"}
      toolIsArea={tool === "area" && mission.worldType === "2D"}
      simActive={simActive}
      simulationStatus={sim.status}
      telemetry={simulation.telemetry}
      sensorPreviewOn={ui.sensorPreviewOn}
      plan={plan}
      simClockRef={sim.clockRef}
      reducedMotion={settings.reducedMotion}
      drawingAltM={drawingAltM}
      onDrawingAltitudeCommit={(value) => drawing.setDrawingAltM(clampSnapRuler(value))}
      onAnnounce={ui.say}
      droneChoices={missionDroneChoices}
      selectedDroneValue={missionDroneValue}
      worldAssetId={selectedWorld?.glbAssetId}
      onSelectVehicle={commands.onSelectVehicle}
      onUpdateMission={commands.updateMissionFromPanel}
      onOpenWorldPicker={() => dialogFocus.openWithFocusReturn(() => ui.setWorldPickerOpen(true))}
      addressSearch={addressSearch}
      stage={stage}
      showPhotoMarkers={showPhotoMarkers}
      onShowPhotoMarkersChange={ui.setShowPhotoMarkers}
      showCameraFootprint={showCameraFootprint}
      onShowCameraFootprintChange={ui.setShowCameraFootprint}
      showWindVisualization={showWindVisualization}
      onShowWindVisualizationChange={ui.setShowWindVisualization}
      footprintOpacity={footprintOpacity}
      onFootprintOpacityChange={ui.setFootprintOpacity}
      basemapStyle={basemapStyle}
      onBasemapStyleChange={ui.setBasemapStyle}
    />
  );
}
