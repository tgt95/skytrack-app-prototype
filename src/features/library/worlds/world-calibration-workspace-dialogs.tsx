import { useEffect, useState } from "react";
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
import { FieldControl, FieldError, FieldLabel, FieldRoot } from "skytrack-ui/field";
import type { WorkspaceWorldRecord } from "@/features/library/database/workspace-resources-store";
import type { WorldMissionUse } from "./world-calibration-inspector-types";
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
  renameOpen,
  setRenameOpen,
  deleteOpen,
  setDeleteOpen,
  syncOpen,
  world,
  worlds,
  missions,
  persist,
  onCloseSync,
  onCancel,
  onDiscard,
  onSave,
  onReviewSpawn,
  onSaveAnyway,
  onRenameWorld,
  onConfirmDeleteWorld,
}: {
  dirtyOpen: boolean;
  setDirtyOpen: (open: boolean) => void;
  collisionOpen: boolean;
  setCollisionOpen: (open: boolean) => void;
  shortcutsOpen: boolean;
  setShortcutsOpen: (open: boolean) => void;
  renameOpen: boolean;
  setRenameOpen: (open: boolean) => void;
  deleteOpen: boolean;
  setDeleteOpen: (open: boolean) => void;
  syncOpen: boolean;
  world: WorkspaceWorldRecord;
  worlds: WorkspaceWorldRecord[];
  missions: WorldMissionUse[];
  persist: (world: WorkspaceWorldRecord) => boolean;
  onCloseSync: () => void;
  onCancel: () => void;
  onDiscard: () => void;
  onSave: () => void;
  onReviewSpawn: () => void;
  onSaveAnyway: () => void;
  onRenameWorld: (name: string) => void;
  onConfirmDeleteWorld: () => void;
}) {
  const [nameDraft, setNameDraft] = useState(world.name);
  const [nameError, setNameError] = useState("");

  useEffect(() => {
    if (renameOpen) {
      setNameDraft(world.name);
      setNameError("");
    }
  }, [renameOpen, world.name]);

  const submitRename = () => {
    const trimmed = nameDraft.trim();
    if (!trimmed) {
      setNameError("Enter a World name.");
      return;
    }
    onRenameWorld(trimmed);
  };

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
              <Button variant="outline" onClick={onCancel}>
                Cancel
              </Button>
              <div className="ml-auto flex gap-2">
                <Button variant="outline" onClick={onDiscard}>
                  Discard
                </Button>
                <Button onClick={onSave}>Save</Button>
              </div>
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
      <Dialog open={renameOpen} onOpenChange={setRenameOpen}>
        <DialogPortal>
          <DialogBackdrop />
          <DialogPopup aria-label="Edit World name">
            <DialogHeader>
              <DialogTitle>Edit World</DialogTitle>
            </DialogHeader>
            <div className="flex flex-col gap-3">
              <FieldRoot invalid={Boolean(nameError)}>
                <FieldLabel>World name</FieldLabel>
                <FieldControl
                  value={nameDraft}
                  onChange={(event) => {
                    setNameDraft(event.currentTarget.value);
                    setNameError("");
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      submitRename();
                    }
                  }}
                  autoFocus
                  data-testid="world-rename-input"
                />
                {nameError ? <FieldError>{nameError}</FieldError> : null}
              </FieldRoot>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setRenameOpen(false)}>
                Cancel
              </Button>
              <Button onClick={submitRename} data-testid="world-rename-save">
                Save
              </Button>
            </DialogFooter>
          </DialogPopup>
        </DialogPortal>
      </Dialog>
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogPortal>
          <AlertDialogBackdrop />
          <AlertDialogPopup data-testid="world-delete-dialog">
            <AlertDialogHeader>
              <AlertDialogTitle>{missions.length > 0 ? "World is in use" : "Delete World?"}</AlertDialogTitle>
              <AlertDialogDescription>
                {missions.length > 0
                  ? `This World is used by ${missions.length} mission${missions.length === 1 ? "" : "s"}. Reassign those missions before deleting it.`
                  : `Delete "${world.name}"? This removes the World and its stored 3D model from this browser.`}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <Button variant="outline" onClick={() => setDeleteOpen(false)}>
                {missions.length > 0 ? "Close" : "Cancel"}
              </Button>
              {missions.length === 0 ? (
                <Button variant="destructive" onClick={onConfirmDeleteWorld} data-testid="world-delete-confirm">
                  Delete World
                </Button>
              ) : null}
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
