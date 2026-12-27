import { useCallback, type ComponentProps, type ReactNode, type RefObject } from "react";
import MissionScene, { type MissionSceneHandle } from "@/features/scene/mission-scene";
import SensorPreview from "@/features/scene/sensor-preview";
import { DrawingAltitudeRuler } from "@/features/design/drawing/drawing-altitude-ruler";
import {
  clampExclusionFloor,
  clampSnapRuler,
  EXCLUSION_FLOOR_MIN,
} from "@/features/design/drawing/drawing-altitude-utils";
import type { MissionBasemapStyle } from "@/features/scene/basemaps";
import type { StudioMission } from "@/domain/mission-model";
import type { WindEnvironmentSettings } from "@/domain/mission-model";
import type { WindVisualizationMode } from "@/features/simulation/wind-visualization";
import type { SimPlan } from "@/features/simulation/simulation";
import type { SimStatus } from "@/features/simulation/simulation";
import type { SimDroneTelemetry } from "@/features/simulation/simulation";
import { WindParticleOverlay } from "@/features/simulation/wind-particle-overlay";
import { TelemetryOverlay } from "@/features/simulation/telemetry-overlay";
import type { useAddressSearch } from "@/features/search/use-address-search";
import { MissionContextCards, type DroneChoice } from "./mission-context-cards";
import { StudioMapControls } from "./studio-map-controls";
import { SceneActionAlert } from "./scene-action-alert";
import type { EditedAvoidRuler } from "@/features/design/exclusion-edit-ruler";
import type { ActiveTargetMoveBridge } from "@/features/design/target-move-bridge";
import { TargetMoveOverlay } from "@/features/studio/target-move-overlay";

type SceneProps = Omit<ComponentProps<typeof MissionScene>, "ref">;

interface StudioSceneViewportProps {
  mission: StudioMission;
  designToolbar: ReactNode;
  windPreview: WindEnvironmentSettings | null;
  windVisualization: WindVisualizationMode;
  hideContextCards?: boolean;
  sceneRef: RefObject<MissionSceneHandle | null>;
  sceneProps: SceneProps;
  editModeActive: boolean;
  drawing: boolean;
  stageIsDesign: boolean;
  toolIsArea: boolean;
  toolIsExclusionPolygon: boolean;
  hideDrawingRuler?: boolean;
  exclusionPlacementMode: "surface" | "offset";
  simActive: boolean;
  simulationStatus: SimStatus;
  telemetry: SimDroneTelemetry[];
  sensorPreviewOn: boolean;
  plan: SimPlan | null;
  simClockRef: { current: number };
  reducedMotion: boolean;
  drawingAltM: number;
  onDrawingAltitudeCommit: (altitudeM: number) => void;
  editedExclusionRuler?: EditedAvoidRuler | null;
  onAnnounce: (message: string) => void;
  actionAlert: string;
  actionAlertSeq?: number;
  droneChoices: DroneChoice[];
  selectedDroneValue: string;
  worldAssetId?: string;
  onSelectVehicle: (droneId: string, label: string, airframe?: string) => void;
  onUpdateMission: (next: StudioMission, label?: string) => void;
  onOpenWorldPicker: () => void;
  addressSearch: ReturnType<typeof useAddressSearch>;
  stage: "design" | "simulation";
  showPhotoMarkers: boolean;
  onShowPhotoMarkersChange: (show: boolean) => void;
  showCameraFootprint: boolean;
  onShowCameraFootprintChange: (show: boolean) => void;
  showWindVisualization: boolean;
  onShowWindVisualizationChange: (show: boolean) => void;
  footprintOpacity: number;
  onFootprintOpacityChange: (opacity: number) => void;
  basemapStyle: MissionBasemapStyle;
  onBasemapStyleChange: (style: MissionBasemapStyle) => void;
  targetMoveBridge?: ActiveTargetMoveBridge | null;
}

export default function StudioSceneViewport({
  mission,
  designToolbar,
  windPreview,
  windVisualization,
  hideContextCards = false,
  sceneRef,
  sceneProps,
  editModeActive,
  drawing,
  stageIsDesign,
  toolIsArea,
  toolIsExclusionPolygon,
  hideDrawingRuler = false,
  exclusionPlacementMode,
  simActive,
  simulationStatus,
  telemetry,
  sensorPreviewOn,
  plan,
  simClockRef,
  reducedMotion,
  drawingAltM,
  onDrawingAltitudeCommit,
  editedExclusionRuler,
  onAnnounce,
  actionAlert,
  actionAlertSeq,
  droneChoices,
  selectedDroneValue,
  worldAssetId,
  onSelectVehicle,
  onUpdateMission,
  onOpenWorldPicker,
  addressSearch,
  stage,
  showPhotoMarkers,
  onShowPhotoMarkersChange,
  showCameraFootprint,
  onShowCameraFootprintChange,
  showWindVisualization,
  onShowWindVisualizationChange,
  footprintOpacity,
  onFootprintOpacityChange,
  basemapStyle,
  onBasemapStyleChange,
  targetMoveBridge,
}: StudioSceneViewportProps) {
  const attachTargetMoveBridge = useCallback(
    (bridge: typeof targetMoveBridge) => sceneRef.current?.setTargetMoveBridge?.(bridge ?? null),
    [sceneRef],
  );
  const syncTargetMoveGuides = useCallback(() => sceneRef.current?.syncTargetMoveGuides?.(), [sceneRef]);
  const rulerActive =
    (stageIsDesign && editedExclusionRuler !== null && editedExclusionRuler !== undefined) ||
    (drawing &&
      stageIsDesign &&
      !hideDrawingRuler &&
      !(toolIsArea && mission.worldType === "2D") &&
      !(toolIsExclusionPolygon && mission.worldType === "3D" && exclusionPlacementMode === "surface"));
  return (
    <div
      className={[
        `ms-scene-wrap${rulerActive ? " has-alt-ruler" : ""}${editModeActive ? " is-editing-mode" : ""}`,
        "[@media_(max-width:_61.25rem)]:grow-0 shrink-0 basis-105 relative flex-[1_1_auto] min-h-0 bg-background",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <SceneActionAlert message={actionAlert} seq={actionAlertSeq} />
      {!editModeActive && !hideContextCards ? (
        <div
          className=" absolute inset-0 z-4 pointer-events-none [&_.ms-drone-trigger]:flex-[1_1_auto] [&_.ms-drone-trigger]:min-w-0 [&_.ms-drone-trigger]:w-auto [&_.ms-drone-trigger]:min-h-0 [&_.ms-drone-trigger]:flex [&_.ms-drone-trigger]:items-center [&_.ms-drone-trigger]:gap-1.5 [&_.ms-drone-trigger]:pt-0.5 [&_.ms-drone-trigger]:pr-2 [&_.ms-drone-trigger]:pb-0.5 [&_.ms-drone-trigger]:pl-0.5 [&_.ms-drone-trigger]:[border:0] [&_.ms-drone-trigger]:rounded-(--radius) [&_.ms-drone-trigger]:bg-transparent [&_.ms-drone-trigger]:[box-shadow:none] [&_.ms-drone-trigger]:text-inherit [&_.ms-drone-trigger]:[font:inherit] [&_.ms-drone-trigger]:text-left [&_.ms-drone-trigger]:cursor-pointer [&_.ms-drone-trigger:focus-visible]:outline-2 [&_.ms-drone-trigger:focus-visible]:outline-(--primary) [&_.ms-drone-trigger:focus-visible]:outline-offset-1"
          data-testid="ms-map-overlays"
        >
          {!editModeActive && !hideContextCards ? (
            <MissionContextCards
              mission={mission}
              droneChoices={droneChoices}
              selectedDroneValue={selectedDroneValue}
              onSelectVehicle={onSelectVehicle}
              onUpdateMission={onUpdateMission}
              onOpenWorldPicker={onOpenWorldPicker}
              worldAssetId={worldAssetId}
            />
          ) : null}
        </div>
      ) : null}
      <div
        className=" absolute inset-0 z-1 [&.is-hidden]:invisible [&.is-hidden]:pointer-events-none"
        data-testid="ms-3d-layer"
      >
        {mission.worldType !== "2D" && mission.origin?.attribution ? (
          <a
            className=" absolute left-28 bottom-2.5 z-6 max-w-[min(19.375rem,calc(100%-8.25rem))] overflow-hidden py-0.75 px-1.75 border border-border rounded-(--radius) bg-card text-muted-foreground text-[0.6875rem] leading-[1.35] text-ellipsis [text-decoration:none] whitespace-nowrap [box-shadow:0_0.0625rem_0.25rem_color-mix(in_srgb,var(--foreground)_12%,transparent)] [&:hover]:text-foreground [&:hover]:[text-decoration:underline]"
            href={mission.origin.attribution.href}
            target="_blank"
            rel="noreferrer"
            aria-label={`Geocoded origin attribution: ${mission.origin.attribution.label}`}
          >
            {mission.origin.attribution.label}
          </a>
        ) : null}
        <MissionScene ref={sceneRef} {...sceneProps} />
      </div>
      {stageIsDesign && targetMoveBridge ? (
        <TargetMoveOverlay
          bridge={targetMoveBridge}
          mission={mission}
          onAttachToScene={attachTargetMoveBridge}
          onSyncGuides={syncTargetMoveGuides}
        />
      ) : null}
      {showWindVisualization ? (
        <WindParticleOverlay
          mission={mission}
          windPreview={windPreview}
          visualizationMode={windVisualization}
          sceneRef={sceneRef}
          status={simulationStatus}
          reducedMotion={reducedMotion}
          designMode={stage === "design"}
        />
      ) : null}
      {simActive && sensorPreviewOn && plan ? (
        <SensorPreview
          plan={plan}
          clockRef={simClockRef}
          reducedMotion={reducedMotion}
          sensors={droneChoices.find((choice) => choice.value === selectedDroneValue)?.sensors ?? []}
          mission={mission}
          basemapStyle={basemapStyle}
          worldModel={sceneProps.worldModel}
        />
      ) : null}
      {rulerActive ? (
        <DrawingAltitudeRuler
          value={editedExclusionRuler?.valueM ?? drawingAltM}
          onCommit={editedExclusionRuler?.onChange ?? onDrawingAltitudeCommit}
          onAnnounce={onAnnounce}
          {...(editedExclusionRuler
            ? {
                min: editedExclusionRuler.min ?? EXCLUSION_FLOOR_MIN,
                clampValue:
                  (editedExclusionRuler.min ?? EXCLUSION_FLOOR_MIN) >= 0 ? clampSnapRuler : clampExclusionFloor,
              }
            : toolIsExclusionPolygon && mission.worldType === "3D" && exclusionPlacementMode === "offset"
              ? { min: EXCLUSION_FLOOR_MIN, clampValue: clampExclusionFloor }
              : {})}
        />
      ) : null}
      {stageIsDesign && designToolbar ? (
        <div
          className="absolute left-3 top-1/2 z-6 max-h-[calc(100%-1.5rem)] -translate-y-1/2 overflow-y-auto"
          data-testid="ms-design-tools-overlay"
        >
          {designToolbar}
        </div>
      ) : null}
      <div
        className={`absolute ${stageIsDesign ? "bottom-[calc(64px+1.375rem)] right-[calc(0.75rem+11px)]" : "bottom-3 right-3"} z-5 pointer-events-none flex flex-row justify-end gap-3 [.ms-scene-wrap.has-alt-ruler_&]:right-[calc(112px+0.75rem+11px)]`}
        data-testid="ms-map-hud-layer"
      >
        {simActive ? <TelemetryOverlay telemetry={telemetry} /> : null}
        <StudioMapControls
          worldType={mission.worldType}
          drones={mission.drones ?? []}
          sceneRef={sceneRef}
          addressSearch={addressSearch}
          onAnnounce={onAnnounce}
          stageIsDesign={stage === "design"}
          showPhotoMarkers={showPhotoMarkers}
          onShowPhotoMarkersChange={onShowPhotoMarkersChange}
          showCameraFootprint={showCameraFootprint}
          onShowCameraFootprintChange={onShowCameraFootprintChange}
          showWindVisualization={showWindVisualization}
          onShowWindVisualizationChange={onShowWindVisualizationChange}
          footprintOpacity={footprintOpacity}
          onFootprintOpacityChange={onFootprintOpacityChange}
          basemapStyle={basemapStyle}
          onBasemapStyleChange={onBasemapStyleChange}
        />
      </div>
    </div>
  );
}
