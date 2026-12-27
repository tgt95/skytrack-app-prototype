import { useCallback, useMemo } from "react";
import type { ReactNode } from "react";
import type { useAddressSearch } from "@/features/search/use-address-search";
import type { EnuPoint, StudioMission, SurfaceRay, WindEnvironmentSettings } from "@/domain/mission-model";
import type { WindVisualizationMode } from "@/features/simulation/wind-visualization";
import type { MissionWorldModelSource } from "@/features/scene/mission-scene-types";
import type { ExclusionDraftPreview } from "@/features/scene/exclusion-volume-mesh";
import type { StudioCommandsModel } from "./use-mission-commands";
import type { useStudioRouting } from "./use-studio-routing";
import type { useStudioSceneSession } from "./use-studio-scene-session";
import type { useStudioSimulationModel } from "./use-studio-simulation-model";
import type { StudioUiState } from "./use-studio-ui-state";
import type { useDrawingSession } from "./use-drawing-session";
import type { EditedAvoidRuler } from "@/features/design/exclusion-edit-ruler";
import type { ActiveTargetMoveBridge } from "@/features/design/target-move-bridge";
import { clampSnapRuler } from "@/features/design/drawing/drawing-altitude-utils";
import { useDialogFocusReturn } from "./use-dialog-focus-return";
import { useStableCallback } from "@/shared/use-stable-callback";
import { resolveMissionDroneVisuals } from "./resolve-mission-drone-visual";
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
  worldBoundsXY?: { minX: number; minY: number; maxX: number; maxY: number } | null;
  sceneDrawingAltitudeM: number;
  dialogFocus: ReturnType<typeof useDialogFocusReturn>;
  designToolbar: ReactNode;
  exclusionDraftPreview?: ExclusionDraftPreview | null;
  editedExclusionRuler?: EditedAvoidRuler | null;
  exclusionPlacementMode: "surface" | "offset";
  onPickExclusionOffsetPoint?: (point: { x: number; y: number; z: number }) => void;
  onPickExclusionSurface?: (ray: SurfaceRay) => void;
  onRemoveExclusionPendingPoint?: (index: number) => void;
  onInsertExclusionPendingPoint?: (index: number, point: { x: number; y: number; z: number }) => void;
  onCloseExclusionPending?: () => void;
  onCommitExclusionCylinder?: (center: EnuPoint, radiusM: number) => void;
  onAvoidHeightChange?: (id: string, heightM: number, options?: { signal?: AbortSignal }) => void | Promise<boolean>;
  onAvoidBaseChange?: (id: string, bottomZ: number, options?: { signal?: AbortSignal }) => void | Promise<boolean>;
  targetMoveBridge?: ActiveTargetMoveBridge | null;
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
  worldBoundsXY,
  sceneDrawingAltitudeM,
  dialogFocus,
  designToolbar,
  exclusionDraftPreview,
  editedExclusionRuler,
  exclusionPlacementMode,
  onPickExclusionOffsetPoint,
  onPickExclusionSurface,
  onRemoveExclusionPendingPoint,
  onInsertExclusionPendingPoint,
  onCloseExclusionPending,
  onCommitExclusionCylinder,
  onAvoidHeightChange: onPlacedAvoidHeightChange,
  onAvoidBaseChange: onPlacedAvoidBaseChange,
  targetMoveBridge,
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
  const { missionDroneValue, missionDroneChoices, selectableMissionWorlds, availableDrones } = routing;
  const { primaryDroneVisual, fleetDroneVisuals } = useMemo(
    () =>
      resolveMissionDroneVisuals(
        { droneId: mission.droneId, vehicle: mission.vehicle, drones: mission.drones },
        availableDrones,
      ),
    [availableDrones, mission.droneId, mission.drones, mission.vehicle],
  );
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
  const onScenePoint = useStableCallback((point: EnuPoint) => {
    if (
      (tool === "avoid" || tool === "inclusion") &&
      pendingShape === "cylinder" &&
      pending.length === 1 &&
      onCommitExclusionCylinder
    ) {
      const center = pending[0];
      if (center) {
        const x = Math.round(point.x * 10) / 10;
        const y = Math.round(point.y * 10) / 10;
        const radiusM = Math.hypot(x - center.x, y - center.y);
        if (radiusM >= 0.5) {
          onCommitExclusionCylinder(center, radiusM);
          return;
        }
      }
    }
    commands.onScenePoint(point);
  });
  const onDraftHover = useCallback(drawing.onDraftHover, [drawing.onDraftHover]);
  const onClosePending = useStableCallback(onCloseExclusionPending ?? commands.closePendingShape);
  const onInsertWaypoint = useStableCallback(commands.insertWaypointAt);
  const onRemoveWaypoint = useStableCallback(commands.removeWaypointById);
  const onWaypointAltitudeChange = useStableCallback(commands.onWaypointAltitudeChange);
  const onWaypointPositionChange = useStableCallback(commands.onWaypointPositionChange);
  const onAvoidHeightChange = useStableCallback(onPlacedAvoidHeightChange ?? commands.onAvoidHeightChange);
  const onPendingPositionChange = useCallback(drawing.onPendingPositionChange, [drawing.onPendingPositionChange]);
  const onPendingAltitudeChange = useCallback(drawing.onPendingAltitudeChange, [drawing.onPendingAltitudeChange]);
  const onInsertPendingPoint = useStableCallback(onInsertExclusionPendingPoint ?? drawing.onInsertPendingPoint);
  const onRemovePendingPoint = useStableCallback(onRemoveExclusionPendingPoint ?? drawing.onRemovePendingPoint);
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
        showAreaSurface: editModeActive || targetMoveBridge?.target.kind === "area",
        basemap: basemapStyle,
        primaryDroneVisual,
        fleetDroneVisuals,
        searchMarker,
        worldModel,
        worldBoundsXY,
        pendingPoints: pending,
        pendingShape,
        draftCursor,
        closeDraftAtStart,
        draftAreaSettings,
        draftAvoidSettings,
        exclusionDraftPreview,
        floorPreview: editedExclusionRuler
          ? { points: editedExclusionRuler.points, altitudeM: editedExclusionRuler.valueM }
          : null,
        drawingAltM: sceneDrawingAltitudeM,
        planeVisible:
          (drawingActive || Boolean(editedExclusionRuler)) &&
          stage === "design" &&
          !(tool === "noLanding" && mission.worldType === "3D" && mission.world !== "Blank space") &&
          !(
            (tool === "avoid" || tool === "inclusion") &&
            mission.worldType === "3D" &&
            exclusionPlacementMode === "surface"
          ),
        onPickWaypoint,
        onPickZone,
        onClearSelection,
        onScenePoint,
        onPickExclusionSurface,
        onPickExclusionOffsetPoint,
        onDraftHover,
        onClosePending,
        onInsertWaypoint,
        onRemoveWaypoint,
        onWaypointAltitudeChange,
        onWaypointPositionChange,
        onAvoidHeightChange,
        onAvoidBaseChange: onPlacedAvoidBaseChange,
        onPendingPositionChange,
        onPendingAltitudeChange,
        onInsertPendingPoint,
        onRemovePendingPoint,
        onReadinessChange,
      }}
      editModeActive={editModeActive}
      drawing={drawingActive}
      stageIsDesign={stage === "design"}
      toolIsArea={tool === "area"}
      toolIsExclusionPolygon={tool === "avoid" || tool === "inclusion"}
      hideDrawingRuler={tool === "noLanding" && mission.worldType === "3D" && mission.world !== "Blank space"}
      exclusionPlacementMode={exclusionPlacementMode}
      simActive={simActive}
      simulationStatus={sim.status}
      telemetry={simulation.telemetry}
      sensorPreviewOn={ui.sensorPreviewOn}
      plan={plan}
      simClockRef={sim.clockRef}
      reducedMotion={settings.reducedMotion}
      drawingAltM={drawingAltM}
      onDrawingAltitudeCommit={(value) =>
        drawing.setDrawingAltM(
          (tool === "avoid" || tool === "inclusion") &&
            mission.worldType === "3D" &&
            exclusionPlacementMode === "offset"
            ? Math.min(500, Math.max(-100, Math.round(value * 10) / 10))
            : clampSnapRuler(value),
        )
      }
      editedExclusionRuler={editedExclusionRuler}
      onAnnounce={ui.say}
      actionAlert={ui.announce}
      actionAlertSeq={ui.announceSeq}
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
      targetMoveBridge={targetMoveBridge}
    />
  );
}
