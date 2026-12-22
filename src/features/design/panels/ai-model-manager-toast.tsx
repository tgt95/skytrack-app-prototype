import { PackageIcon } from "@phosphor-icons/react";
import { Button } from "skytrack-ui/button";
import { SkyTooltip } from "@/ui/components/sky-tooltip";
import { createToastManager } from "skytrack-ui/toast";
import type { AIModelCardModel } from "@/ui/components/ai-model-card";
import { ToastHost } from "@/ui/components/toast-host";

const aiModelToastManager = createToastManager();

function AIModelManagerToastHost() {
  return <ToastHost toastManager={aiModelToastManager} />;
}

function notifyAIModelsAlreadyOpen() {
  aiModelToastManager.add({ title: "AI models are already open." });
}

export function getSelectedAIModels(models: AIModelCardModel[], selectedModelIds: string[]) {
  return models.filter((model) => selectedModelIds.includes(model.id));
}

export function AIModelManagerControl({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <>
      <SkyTooltip>
        <Button
          size="icon"
          variant="ghost"
          aria-label={open ? "Close AI models" : "Manage AI models"}
          aria-pressed={open}
          onClick={() => onOpenChange(!open)}
        >
          <PackageIcon aria-hidden="true" className="size-5" />
        </Button>
      </SkyTooltip>
      <AIModelManagerToastHost />
    </>
  );
}

export function openAIModelManager(isOpen: boolean, onOpenChange: (open: boolean) => void) {
  if (isOpen) notifyAIModelsAlreadyOpen();
  else onOpenChange(true);
}
