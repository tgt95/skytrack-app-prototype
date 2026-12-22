import { createToastManager } from "skytrack-ui/toast";
import { ToastHost } from "@/ui/components/toast-host";

const missionSettingsToastManager = createToastManager();

export function MissionSettingsToastHost() {
  return <ToastHost toastManager={missionSettingsToastManager} />;
}

export function notifyMissionSettingsApplied() {
  missionSettingsToastManager.add({
    title: "Wind environment applied.",
    type: "success",
  });
}

export function notifyAIModelsAlreadyOpen() {
  missionSettingsToastManager.add({
    title: "AI models are already open.",
  });
}
