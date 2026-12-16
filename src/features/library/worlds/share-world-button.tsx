import { Button } from "skytrack-ui/button";
import { libraryToastManager } from "@/features/library/library-toast-manager";
import type { WorkspaceWorldRecord } from "@/features/library/database/workspace-resources-store";
import { SkyTooltip } from "@/ui/components/sky-tooltip";

export function ShareWorldButton({
  world,
  persist,
  disabled = false,
}: {
  world: WorkspaceWorldRecord;
  persist: (world: WorkspaceWorldRecord) => boolean;
  disabled?: boolean;
}) {
  return (
    <SkyTooltip>
      <Button
        variant="outline"
        disabled={disabled || world.syncStatus !== "synced" || world.sharedToWorkspace}
        title={world.syncStatus !== "synced" ? "Sync the world first" : undefined}
        onClick={() => {
          const shared = persist({ ...world, sharedToWorkspace: true });
          libraryToastManager.add({
            title: shared ? `${world.name} shared to workspace.` : `${world.name} could not be shared.`,
          });
        }}
      >
        {world.sharedToWorkspace ? "Shared to Workspace" : "Share to Workspace"}
      </Button>
    </SkyTooltip>
  );
}
