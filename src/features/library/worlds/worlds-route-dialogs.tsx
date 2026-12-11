import { Button } from "skytrack-ui/button";
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPopup,
  AlertDialogPortal,
  AlertDialogTitle,
} from "skytrack-ui/alert-dialog";
import type { WorkspaceWorldRecord } from "../database/workspace-resources-store";
import type { WorldRouteView } from "../router";
import { WorldImportDialog } from "./world-import-dialog";
import { WorldReconstructDialog } from "./world-reconstruct-dialog";

export function WorldsRouteDialogs({
  workspaceId,
  persistWorld,
  updateWorld,
  onNavigate,
  importOpen,
  reconstructOpen,
  cancelWorld,
  onImportOpenChange,
  onReconstructOpenChange,
  onCancelWorldChange,
}: {
  workspaceId: string;
  persistWorld: (
    world: WorkspaceWorldRecord,
    mode: "create" | "edit",
  ) => boolean;
  updateWorld: (world: WorkspaceWorldRecord) => boolean;
  onNavigate: (worldId: string, mode: WorldRouteView["mode"]) => void;
  importOpen: boolean;
  reconstructOpen: boolean;
  cancelWorld: WorkspaceWorldRecord | null;
  onImportOpenChange: (open: boolean) => void;
  onReconstructOpenChange: (open: boolean) => void;
  onCancelWorldChange: (world: WorkspaceWorldRecord | null) => void;
}) {
  return (
    <>
      <WorldImportDialog
        open={importOpen}
        workspaceId={workspaceId}
        persistWorld={persistWorld}
        onClose={() => onImportOpenChange(false)}
      />
      <WorldReconstructDialog
        open={reconstructOpen}
        workspaceId={workspaceId}
        persistWorld={persistWorld}
        onClose={() => onReconstructOpenChange(false)}
        onNavigate={(path) =>
          onNavigate(path.split("/")[2] ?? "", "reconstruct")
        }
      />
      <AlertDialog
        open={cancelWorld !== null}
        onOpenChange={(open) => {
          if (!open) onCancelWorldChange(null);
        }}
      >
        <AlertDialogPortal>
          <AlertDialogBackdrop />
          <AlertDialogPopup aria-label="Cancel reconstruction">
            <AlertDialogHeader>
              <AlertDialogTitle>Cancel reconstruction?</AlertDialogTitle>
              <AlertDialogDescription>
                This will stop processing for {cancelWorld?.name}.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <Button
                variant="outline"
                onClick={() => onCancelWorldChange(null)}
              >
                Keep running
              </Button>
              <Button
                variant="destructive"
                onClick={() => {
                  if (cancelWorld?.reconstructionJob)
                    updateWorld({
                      ...cancelWorld,
                      reconstructionJob: {
                        ...cancelWorld.reconstructionJob,
                        status: "failed",
                        errorMessage: "Reconstruction cancelled.",
                      },
                    });
                  onCancelWorldChange(null);
                }}
              >
                Cancel reconstruction
              </Button>
            </AlertDialogFooter>
          </AlertDialogPopup>
        </AlertDialogPortal>
      </AlertDialog>
    </>
  );
}
