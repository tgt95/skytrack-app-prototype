import { useEffect } from "react";
import { createToastManager } from "skytrack-ui/toast";
import { ToastHost } from "@/ui/components/toast-host";

export function isValidationAlertMessage(message: string): boolean {
  return /(?:block.*Take-off|Take-off.*inside|overlaps Take-off|unavailable|changed during|could not|collision|intersects|failed|must resolve|redraw|cannot)/i.test(
    message,
  );
}

export const sceneValidationToastManager = createToastManager();
let activeValidationToastId: string | undefined;

export function notifySceneValidation(message: string, type: "error" | "warning" = "error") {
  if (activeValidationToastId !== undefined) {
    sceneValidationToastManager.close(activeValidationToastId);
  }
  activeValidationToastId = sceneValidationToastManager.add({ title: message, type, timeout: 6500 });
}

export function SceneActionAlert({ message, seq }: { message: string; seq?: number }) {
  useEffect(() => {
    if (isValidationAlertMessage(message) && (seq !== undefined || message.length > 0)) {
      notifySceneValidation(message, "error");
    }
  }, [message, seq]);

  return (
    <ToastHost
      toastManager={sceneValidationToastManager}
      viewportClassName="fixed bottom-4 left-4 right-auto z-50 mx-0 flex max-w-md flex-col-reverse"
    />
  );
}
