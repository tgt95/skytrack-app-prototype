import { useState } from "react";
import { WarningCircleIcon } from "@phosphor-icons/react";
import { Alert, AlertDescription, AlertTitle } from "skytrack-ui/alert";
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
import { Button } from "skytrack-ui/button";
import { Progress, ProgressIndicator, ProgressTrack } from "skytrack-ui/progress";
import { ProgressStepIndicator } from "skytrack-ui/progress-indicator";
import type { WorkspaceWorldRecord } from "@/features/library/database/workspace-resources-store";
import { formatMegabytes } from "@/shared/file-size";
import { ScrollMorphingLoader } from "@/ui/components/scroll-morphing-loader";

export function WorldReconstructionCanvas({
  world,
  readOnly = false,
  onRetry,
  onCancel,
}: {
  world: WorkspaceWorldRecord;
  readOnly?: boolean;
  onRetry: () => void;
  onCancel: () => void;
}) {
  const [confirmCancel, setConfirmCancel] = useState(false);
  const job = world.reconstructionJob;
  if (!job) return null;

  const progress = job.overallProgress ?? 0;
  const failed = job.status === "failed";
  const isCancelled = job.errorMessage === "Reconstruction cancelled.";
  const sourceCountLabel =
    job.sourceType === "images" && job.frameCount
      ? `${job.frameCount} ${job.frameCount === 1 ? "image" : "images"}`
      : job.sourceType === "video"
        ? "Video"
        : "Images";

  return (
    <div
      className="relative flex h-full min-h-0 w-full flex-col items-center justify-center overflow-y-auto bg-canvas px-6 py-8 text-foreground"
      data-testid="world-reconstruction-canvas"
      data-status={job.status}
    >
      <div className="flex w-full max-w-md flex-col items-center gap-5 text-center">
        <ScrollMorphingLoader size={320} speed={2} paused={failed} />

        <div className="flex flex-col items-center gap-1">
          <p className="m-0 text-lg font-medium text-foreground">
            {failed
              ? isCancelled
                ? "Reconstruction cancelled"
                : "Could not reconstruct World"
              : "Reconstructing 3D World…"}
          </p>
          <p className="m-0 text-sm text-muted-foreground">
            {sourceCountLabel} · {job.fileName} · {formatMegabytes(job.fileSizeBytes)}
          </p>
        </div>

        {failed ? (
          <Alert variant="destructive" className="w-full text-left">
            <WarningCircleIcon className="size-5 shrink-0" aria-hidden="true" />
            <div className="grid gap-1">
              <AlertTitle>{isCancelled ? "Stopped before completion" : "Alignment failed"}</AlertTitle>
              <AlertDescription>
                {isCancelled
                  ? "Retry to start reconstruction again."
                  : (job.errorMessage ?? "Check that captures overlap clearly, then try again.")}
              </AlertDescription>
            </div>
          </Alert>
        ) : null}

        <section
          className="w-full rounded-(--radius) border border-border bg-card p-5 text-left text-card-foreground hidden"
          aria-label="Reconstruction progress"
        >
          <Progress value={progress} aria-label="Reconstruction progress">
            <ProgressTrack>
              <ProgressIndicator />
            </ProgressTrack>
          </Progress>
          <div className="mt-2 flex items-center justify-between gap-3 text-sm">
            <span className="font-medium">
              {progress}% · {job.stageLabel}
            </span>
            <span className="shrink-0 text-muted-foreground">{job.etaLabel}</span>
          </div>
          <div className="mt-4">
            <ProgressStepIndicator
              orientation="vertical"
              aria-label="Reconstruction stages"
              steps={job.stages.map((stage) => ({
                label: stage.label,
                status:
                  stage.status === "complete"
                    ? ("complete" as const)
                    : stage.status === "failed"
                      ? ("error" as const)
                      : stage.status === "running"
                        ? ("current" as const)
                        : ("upcoming" as const),
              }))}
            />
          </div>
        </section>

        {!readOnly ? (
          <div className="flex items-center justify-center gap-2">
            {failed ? (
              <Button onClick={onRetry} data-testid="world-reconstruction-retry">
                Retry
              </Button>
            ) : (
              <Button
                variant="outline"
                onClick={() => setConfirmCancel(true)}
                data-testid="world-reconstruction-cancel"
              >
                Cancel reconstruction
              </Button>
            )}
          </div>
        ) : null}
      </div>

      <AlertDialog open={confirmCancel} onOpenChange={setConfirmCancel}>
        <AlertDialogPortal>
          <AlertDialogBackdrop />
          <AlertDialogPopup aria-label="Cancel reconstruction" variant="warning">
            <AlertDialogHeader>
              <AlertDialogTitle>Cancel reconstruction?</AlertDialogTitle>
              <AlertDialogDescription>Progress will be lost, and you will need to start again.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <Button variant="outline" onClick={() => setConfirmCancel(false)}>
                Keep running
              </Button>
              <Button
                variant="destructive"
                onClick={() => {
                  setConfirmCancel(false);
                  onCancel();
                }}
              >
                Cancel reconstruction
              </Button>
            </AlertDialogFooter>
          </AlertDialogPopup>
        </AlertDialogPortal>
      </AlertDialog>
    </div>
  );
}
