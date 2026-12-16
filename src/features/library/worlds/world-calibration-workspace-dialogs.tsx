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
import {
  Dialog,
  DialogBackdrop,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPopup,
  DialogPortal,
  DialogTitle,
} from "skytrack-ui/dialog";
import type { WorkspaceWorldRecord } from "@/features/library/database/workspace-resources-store";
import { WorldSyncDialog } from "./world-sync-dialog";

function Shortcut({ keys, action }: { keys: string; action: string }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <kbd className="rounded-(--radius) border border-border bg-background px-2 py-1 font-mono">{keys}</kbd>
      <span className="text-muted-foreground">{action}</span>
    </div>
  );
}

export function WorldCalibrationWorkspaceDialogs({
  dirtyOpen,
  setDirtyOpen,
  collisionOpen,
  setCollisionOpen,
  shortcutsOpen,
  setShortcutsOpen,
  syncOpen,
  world,
  worlds,
  persist,
  onCloseSync,
  onCancel,
  onDiscard,
  onSave,
  onReviewSpawn,
  onSaveAnyway,
}: {
  dirtyOpen: boolean;
  setDirtyOpen: (open: boolean) => void;
  collisionOpen: boolean;
  setCollisionOpen: (open: boolean) => void;
  shortcutsOpen: boolean;
  setShortcutsOpen: (open: boolean) => void;
  syncOpen: boolean;
  world: WorkspaceWorldRecord;
  worlds: WorkspaceWorldRecord[];
  persist: (world: WorkspaceWorldRecord) => boolean;
  onCloseSync: () => void;
  onCancel: () => void;
  onDiscard: () => void;
  onSave: () => void;
  onReviewSpawn: () => void;
  onSaveAnyway: () => void;
}) {
  return (
    <>
      <AlertDialog open={dirtyOpen} onOpenChange={setDirtyOpen}>
        <AlertDialogPortal>
          <AlertDialogBackdrop />
          <AlertDialogPopup>
            <AlertDialogHeader>
              <AlertDialogTitle>Unsaved changes</AlertDialogTitle>
              <AlertDialogDescription>Save this World revision before leaving the current step?</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <Button variant="ghost" onClick={onCancel}>
                Cancel
              </Button>
              <Button variant="outline" onClick={onDiscard}>
                Discard
              </Button>
              <Button onClick={onSave}>Save</Button>
            </AlertDialogFooter>
          </AlertDialogPopup>
        </AlertDialogPortal>
      </AlertDialog>
      <AlertDialog open={collisionOpen} onOpenChange={setCollisionOpen}>
        <AlertDialogPortal>
          <AlertDialogBackdrop />
          <AlertDialogPopup>
            <AlertDialogHeader>
              <AlertDialogTitle>Spawn point has no collision surface</AlertDialogTitle>
              <AlertDialogDescription>
                Review the spawn position or save this revision with the current coordinates.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <Button variant="outline" onClick={onReviewSpawn}>
                Review Spawn
              </Button>
              <Button variant="destructive" onClick={onSaveAnyway}>
                Save anyway
              </Button>
            </AlertDialogFooter>
          </AlertDialogPopup>
        </AlertDialogPortal>
      </AlertDialog>
      <Dialog open={shortcutsOpen} onOpenChange={setShortcutsOpen}>
        <DialogPortal>
          <DialogBackdrop />
          <DialogPopup>
            <DialogHeader>
              <DialogTitle>Keyboard shortcuts</DialogTitle>
              <DialogDescription>Use these controls while editing a World.</DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-3 p-4 text-sm">
              <Shortcut keys="W" action="Move the World in Ground." />
              <Shortcut keys="E" action="Rotate the World in Ground." />
              <Shortcut keys="⌘ Z / Ctrl Z" action="Undo the last calibration change." />
              <Shortcut keys="⌘ ⇧ Z / Ctrl Shift Z" action="Redo the last calibration change." />
            </div>
            <DialogFooter>
              <Button onClick={() => setShortcutsOpen(false)}>Done</Button>
            </DialogFooter>
          </DialogPopup>
        </DialogPortal>
      </Dialog>
      <WorldSyncDialog open={syncOpen} world={world} worlds={worlds} persist={persist} onClose={onCloseSync} />
    </>
  );
}
