import { useEffect, useState } from "react";
import { InfoIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { Button } from "skytrack-ui/button";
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
import { Progress, ProgressIndicator, ProgressTrack } from "skytrack-ui/progress";
import { ProgressStepIndicator } from "skytrack-ui/progress-indicator";
import { Badge } from "skytrack-ui/badge";
import type { WorkspaceWorldRecord } from "@/features/library/database/workspace-resources-store";
import { resolveWorldDetails } from "@/features/library/database/world-management-store";
import { useDevRouteScenarioEnabled } from "@/shared/dev-scenario-state";
import { formatMegabytes } from "@/shared/file-size";

export function WorldReconstructProgressPage({
  world,
  onSave,
  readOnly = false,
  onNavigate,
}: {
  world: WorkspaceWorldRecord;
  onSave: (world: WorkspaceWorldRecord) => boolean;
  readOnly?: boolean;
  onNavigate: (mode: "library" | "edit" | "reconstruct") => void;
}) {
  const [confirmCancel, setConfirmCancel] = useState(false);
  const failScenario = useDevRouteScenarioEnabled("world-reconstruct-failed");
  const job = world.reconstructionJob;
  const progress = job?.overallProgress ?? 0;
  useEffect(() => {
    if (readOnly || !job || job.status !== "running") return;
    const timer = window.setInterval(() => {
      const next = Math.min(100, (job.overallProgress ?? 0) + 10);
      const active = Math.min(4, Math.floor(next / 20));
      const failed = failScenario && next >= 60;
      const status = failed ? ("failed" as const) : next >= 100 ? ("ready" as const) : ("running" as const);
      const stages = job.stages.map((stage, index) => ({
        ...stage,
        progress: index < active ? 100 : index === active ? (next % 20) * 5 : 0,
        status:
          failed && index === active
            ? ("failed" as const)
            : index < active
              ? ("complete" as const)
              : index === active
                ? ("running" as const)
                : ("pending" as const),
      }));
      const updated = resolveWorldDetails({
        ...world,
        status: status === "ready" ? "Registered" : "Draft",
        syncStatus: status === "ready" ? "local" : world.syncStatus,
        worldCode: status === "ready" ? world.worldCode : undefined,
        metrics: status === "ready" ? world.metrics : undefined,
        revisions: status === "ready" ? world.revisions : undefined,
        activeRevision: status === "ready" ? 1 : undefined,
        reconstructionJob: {
          ...job,
          status,
          overallProgress: failed ? next : next,
          stageLabel: failed
            ? "Reconstruction failed"
            : next >= 100
              ? "World ready"
              : (job.stages[active]?.label ?? "Packaging World"),
          etaLabel: next >= 100 || failed ? "Complete" : "About 2 minutes",
          stages,
          errorMessage: failed ? "The source captures could not be aligned." : undefined,
        },
        updatedAt: new Date().toISOString(),
      });
      if (status === "ready") {
        updated.worldCode = `wld_${world.id.slice(-6).toUpperCase()}`;
        updated.revisions = updated.revisions?.length
          ? updated.revisions
          : [
              {
                revision: 1,
                savedAt: new Date().toISOString(),
                savedBy: "You",
                summary: "Initial reconstruction",
                params: {
                  groundOffsetZ: 0,
                  groundTiltDeg: 0,
                  spawnM: { x: 0, y: 0, z: 0 },
                  spawnHasCollision: false,
                  scale: 1,
                  bboxM: { x: 1, y: 1, z: 1 },
                  flatGroundCollisionOnly: false,
                },
              },
            ];
      }
      onSave(updated);
    }, 1200);
    return () => window.clearInterval(timer);
  }, [job, world, failScenario, onSave, readOnly]);
  if (!job)
    return (
      <section className="p-6">
        <Button variant="outline" onClick={() => onNavigate("library")}>
          Back to World Library
        </Button>
        <p>Reconstruction details are unavailable.</p>
      </section>
    );
  const cancel = () => {
    onSave({
      ...world,
      reconstructionJob: {
        ...job,
        status: "failed",
        errorMessage: "Reconstruction cancelled.",
      },
    });
    setConfirmCancel(false);
    onNavigate("library");
  };
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 p-6">
      <Button variant="ghost" className="self-start" onClick={() => onNavigate("library")}>
        ← Back to World Library
      </Button>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="h3 m-0">{world.name}</h1>
          <div className="mt-2 flex gap-2">
            <Badge className="rounded-(--radius)" count={job.sourceType} variant="subtle" size="sm" />
            <Badge
              count={job.status}
              status={job.status === "failed" ? "error" : job.status === "running" ? "processing" : "success"}
              size="sm"
              className="rounded-(--radius)"
            />
            {world.worldCode ? <code>{world.worldCode}</code> : null}
          </div>
        </div>
        <div className="flex gap-2">
          {!readOnly && job.status === "ready" ? (
            <Button onClick={() => onNavigate("edit")}>Open World Editing</Button>
          ) : !readOnly && job.status === "failed" ? (
            <Button
              onClick={() =>
                onSave({
                  ...world,
                  reconstructionJob: {
                    ...job,
                    status: "running",
                    overallProgress: 0,
                    errorMessage: undefined,
                    retryCount: (job.retryCount ?? 0) + 1,
                    stages: job.stages.map((stage, index) => ({
                      ...stage,
                      progress: 0,
                      status: index === 0 ? "running" : "pending",
                    })),
                  },
                })
              }
            >
              Retry
            </Button>
          ) : !readOnly ? (
            <Button variant="outline" onClick={() => setConfirmCancel(true)}>
              Cancel reconstruction
            </Button>
          ) : null}
        </div>
      </header>
      {job.status === "running" ? (
        <Alert>
          <InfoIcon className="size-5 shrink-0" aria-hidden="true" />
          <div className="grid gap-1">
            <AlertTitle>Running in SkyTrack Cloud</AlertTitle>
            <AlertDescription>
              You can leave this page. Reconstruction continues while you work in the Library.
            </AlertDescription>
          </div>
        </Alert>
      ) : null}
      {job.status === "failed" ? (
        <Alert variant="destructive">
          <WarningCircleIcon className="size-5 shrink-0" aria-hidden="true" />
          <div className="grid gap-1">
            <AlertTitle>Reconstruction failed</AlertTitle>
            <AlertDescription>{job.errorMessage ?? "The reconstruction could not be completed."}</AlertDescription>
          </div>
        </Alert>
      ) : null}
      <div className="grid gap-5 md:grid-cols-2">
        <section className="rounded-(--radius) border border-border bg-card p-5">
          <h2 className="h4">Capture preview</h2>
          <p>
            {job.fileName} · {formatMegabytes(job.fileSizeBytes)}
          </p>
          <div className="grid min-h-48 place-items-center rounded-(--radius) bg-muted text-muted-foreground">
            {job.sourceType === "video" ? "Video capture" : "Image captures"}
          </div>
        </section>
        <section className="rounded-(--radius) border border-border bg-card p-5">
          <h2 className="h4">Progress</h2>
          <Progress value={progress}>
            <ProgressTrack>
              <ProgressIndicator />
            </ProgressTrack>
          </Progress>
          <p>
            {progress}% · {job.stageLabel}
          </p>
          <p className="text-sm text-muted-foreground">{job.etaLabel}</p>
          <h3 className="h4 mt-5">Pipeline</h3>
          <ProgressStepIndicator
            orientation="vertical"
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
        </section>
      </div>
      <AlertDialog open={confirmCancel} onOpenChange={setConfirmCancel}>
        <AlertDialogPortal>
          <AlertDialogBackdrop />
          <AlertDialogPopup aria-label="Cancel reconstruction">
            <AlertDialogHeader>
              <AlertDialogTitle>Cancel reconstruction?</AlertDialogTitle>
              <AlertDialogDescription>This will stop the current reconstruction.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <Button variant="outline" onClick={() => setConfirmCancel(false)}>
                Keep running
              </Button>
              <Button variant="destructive" onClick={cancel}>
                Cancel reconstruction
              </Button>
            </AlertDialogFooter>
          </AlertDialogPopup>
        </AlertDialogPortal>
      </AlertDialog>
    </div>
  );
}
