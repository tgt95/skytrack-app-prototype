import type { RefObject } from "react";
import type { CameraViewSource } from "@/shared/camera-view-basis";
import { useState } from "react";
import type { StudioMission, WindEnvironmentSettings } from "@/domain/mission-model";
import { windEnvironmentOf } from "@/domain/mission-model";
import { WindEnvironmentSettingsPage } from "./wind-environment-settings-page";
import { MissionSettingsToastHost, notifyMissionSettingsApplied } from "./mission-settings-toast";
import type { WindVisualizationMode } from "@/features/simulation/wind-visualization";

export function WindEnvironmentSettingsSubpage({
  sceneRef,
  mission,
  onUpdateMission,
  onWindPreviewChange,
  windVisualization,
  onWindVisualizationChange,
  onClose,
}: {
  sceneRef: RefObject<CameraViewSource | null>;
  mission: StudioMission;
  onUpdateMission: (next: StudioMission, label?: string) => void;
  onWindPreviewChange: (value: WindEnvironmentSettings | null) => void;
  windVisualization: WindVisualizationMode;
  onWindVisualizationChange: (mode: WindVisualizationMode) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(() => ({ ...windEnvironmentOf(mission) }));
  const apply = () => {
    onUpdateMission({ ...mission, windEnvironment: { ...draft } }, "Wind environment settings updated.");
    onWindPreviewChange(null);
    notifyMissionSettingsApplied();
    onClose();
  };

  return (
    <>
      <MissionSettingsToastHost />
      <WindEnvironmentSettingsPage
        sceneRef={sceneRef}
        value={draft}
        onChange={(next) => {
          setDraft(next);
          onWindPreviewChange(next);
        }}
        visualizationMode={windVisualization}
        onVisualizationModeChange={onWindVisualizationChange}
        onCancel={onClose}
        onApply={apply}
      />
    </>
  );
}
