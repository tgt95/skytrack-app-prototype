import { useEffect, useState } from "react";
import { CheckCircleIcon, InfoIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { Alert, AlertDescription, AlertTitle } from "skytrack-ui/alert";
import { Button } from "skytrack-ui/button";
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
import { Progress, ProgressIndicator, ProgressTrack } from "skytrack-ui/progress";
import { useDevRouteScenarioEnabled } from "@/shared/dev-scenario-state";
import type { WorkspaceWorldRecord } from "@/features/library/database/workspace-resources-store";
import {
  computeWorkspaceWorldStorage,
  updateWorldSyncStatus,
} from "@/features/library/database/world-management-store";
import { libraryToastManager } from "@/features/library/library-toast-manager";
import { formatWorldBytes } from "@/shared/file-size";

export function WorldSyncDialog({
  open,
  world,
  worlds,
  persist,
  onClose,
}: {
  open: boolean;
  world: WorkspaceWorldRecord;
  worlds: WorkspaceWorldRecord[];
  persist: (world: WorkspaceWorldRecord) => boolean;
  onClose: () => void;
}) {
  const waf = useDevRouteScenarioEnabled("world-sync-waf-blocked");
  const full = useDevRouteScenarioEnabled("world-sync-storage-full");
  const plan = useDevRouteScenarioEnabled("world-sync-community-plan");
  const fail = useDevRouteScenarioEnabled("world-sync-failed");
  const [phase, setPhase] = useState<"confirm" | "checks" | "upload" | "done" | "failed">("confirm");
  const [progress, setProgress] = useState(0);
  const projected = computeWorkspaceWorldStorage([
    ...worlds.filter((item) => item.id !== world.id),
    { ...world, syncStatus: "synced" },
  ]);
  const projectedFull = projected.cloudBytes > projected.cloudAllowanceBytes;
  useEffect(() => {
    if (open) {
      setPhase("confirm");
      setProgress(0);
    }
  }, [open]);
  useEffect(() => {
    if (phase !== "upload") return;
    const timer = window.setInterval(() => setProgress((value) => Math.min(100, value + 20)), 350);
    return () => window.clearInterval(timer);
  }, [phase]);
  useEffect(() => {
    if (phase !== "upload" || progress < 100) return;
    if (fail) {
      setPhase("failed");
      persist(updateWorldSyncStatus(world, "failed"));
      return;
    }
    if (persist(updateWorldSyncStatus(world, "synced"))) {
      setPhase("done");
      libraryToastManager.add({
        title: `${world.name} synced · ${world.worldCode ?? world.id}`,
      });
    } else setPhase("failed");
  }, [fail, persist, progress, phase, world]);
  const begin = () => {
    if (plan) {
      setPhase("failed");
      return;
    }
    if (full || projectedFull) {
      setPhase("failed");
      return;
    }
    setPhase(waf ? "checks" : "upload");
  };
  const retry = () => {
    setProgress(0);
    setPhase("upload");
  };
  const usage = world.glbFileSize ?? world.metrics?.fileSizeBytes ?? 0;
  const gateTitle = plan
    ? "Community plan required"
    : full || projectedFull
      ? "Cloud storage is full"
      : phase === "failed"
        ? "Sync failed"
        : "";
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!value) onClose();
      }}
    >
      <DialogPortal>
        <DialogBackdrop />
        <DialogPopup aria-label="Sync world to workspace" className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {phase === "done"
                ? "World synced to Workspace"
                : phase === "upload"
                  ? "Syncing to Workspace"
                  : phase === "checks"
                    ? "Workspace upload checks"
                    : "Sync to Workspace"}
            </DialogTitle>
            <DialogDescription>
              {phase === "confirm"
                ? "Syncing uploads this World and shares it with all members in this workspace."
                : ""}
            </DialogDescription>
          </DialogHeader>
          {phase === "confirm" ? (
            <div className="space-y-3 text-sm">
              <p>
                <strong>Payload:</strong> {world.glbFileName ?? "Reconstruction package"} · {formatWorldBytes(usage)}
              </p>
              <p>
                <strong>Projected workspace usage:</strong> {formatWorldBytes(projected.cloudBytes)} of{" "}
                {formatWorldBytes(projected.cloudAllowanceBytes)}
              </p>
              {projectedFull ? (
                <Alert variant="destructive">
                  <WarningCircleIcon className="size-5 shrink-0" aria-hidden="true" />
                  <div className="grid gap-1">
                    <AlertTitle>Cloud storage limit exceeded</AlertTitle>
                    <AlertDescription>This World would exceed the workspace cloud allowance.</AlertDescription>
                  </div>
                </Alert>
              ) : null}
              <Alert>
                <InfoIcon className="size-5 shrink-0" aria-hidden="true" />
                <div className="grid gap-1">
                  <AlertTitle>Visible to workspace members</AlertTitle>
                  <AlertDescription>
                    Once synced, all members in this workspace can view and use this World in Missions. Metadata and
                    file size are checked before upload.
                  </AlertDescription>
                </div>
              </Alert>
            </div>
          ) : null}
          {phase === "checks" ? (
            <Alert variant="destructive">
              <WarningCircleIcon className="size-5 shrink-0" aria-hidden="true" />
              <div className="grid gap-1">
                <AlertTitle>Blocked metadata found</AlertTitle>
                <AlertDescription>
                  Embedded scripts or unsupported metadata must be removed before this World can sync.
                </AlertDescription>
              </div>
            </Alert>
          ) : null}
          {phase === "upload" ? (
            <div className="space-y-3">
              <p>Uploading {world.name}</p>
              <Progress value={progress}>
                <ProgressTrack>
                  <ProgressIndicator />
                </ProgressTrack>
              </Progress>
              <p className="text-sm text-muted-foreground">{progress}%</p>
            </div>
          ) : null}
          {phase === "done" ? (
            <Alert variant="success">
              <CheckCircleIcon className="size-5 shrink-0" aria-hidden="true" />
              <div className="grid gap-1">
                <AlertTitle>{world.name} is synced</AlertTitle>
                <AlertDescription>Workspace members can now use this World.</AlertDescription>
              </div>
            </Alert>
          ) : null}
          {phase === "failed" ? (
            <Alert variant="destructive">
              <WarningCircleIcon className="size-5 shrink-0" aria-hidden="true" />
              <div className="grid gap-1">
                <AlertTitle>{gateTitle || "Sync failed"}</AlertTitle>
                <AlertDescription>
                  {plan
                    ? "Cloud sync is not included in the Community plan."
                    : full || projectedFull
                      ? "Workspace cloud storage is full. Remove a synced World or upgrade your plan."
                      : "The upload did not complete. Try again."}
                </AlertDescription>
              </div>
            </Alert>
          ) : null}
          <DialogFooter>
            {phase === "confirm" ? (
              <>
                <Button variant="outline" onClick={onClose}>
                  Cancel
                </Button>
                <Button onClick={begin} disabled={projectedFull}>
                  Sync to Workspace
                </Button>
              </>
            ) : phase === "checks" ? (
              <>
                <Button variant="outline" onClick={onClose}>
                  Cancel
                </Button>
                <Button onClick={() => setPhase("upload")}>Strip blocked metadata &amp; sync</Button>
              </>
            ) : phase === "failed" ? (
              <>
                <Button variant="outline" onClick={onClose}>
                  Close
                </Button>
                {!full && !projectedFull && !plan ? <Button onClick={retry}>Retry sync</Button> : null}
              </>
            ) : (
              <Button onClick={onClose}>{phase === "done" ? "Done" : "Close"}</Button>
            )}
          </DialogFooter>
        </DialogPopup>
      </DialogPortal>
    </Dialog>
  );
}
