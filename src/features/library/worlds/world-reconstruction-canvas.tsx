import { useEffect, useRef, useState } from "react";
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

const DARK_LOADER_COLOR = "#f5f5f7";
const LIGHT_LOADER_COLOR = "#111113";
const LOADER_CONTRAST = 0.88;
const STATIC_SAMPLE_TIME = 1.65;

function readIsDarkTheme() {
  return typeof document !== "undefined" && document.documentElement.classList.contains("dark");
}

function drawLatitudeScan(ctx: CanvasRenderingContext2D, size: number, t: number, color: string, contrast: number) {
  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1, size / 70);

  const r = size / 2 - 2;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.clip();

  const alpha = (x: number) => Math.min(1, x * (0.35 + contrast * 0.9));
  const head = (((t * 0.55) % 1.4) - 0.2) * 2 - 1;
  for (let i = -6; i <= 6; i++) {
    const y = (i / 6.6) * r;
    const w = Math.sqrt(Math.max(0, r * r - y * y));
    const lit = Math.exp(-((y / r - head) ** 2) / 0.04);
    ctx.globalAlpha = alpha(0.18 + 0.82 * lit);
    ctx.beginPath();
    ctx.ellipse(0, y, w, w * 0.12, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

function LatitudeScanLoader({ size = 128, paused = false }: { size?: number; paused?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDark, setIsDark] = useState(readIsDarkTheme);

  useEffect(() => {
    const syncTheme = () => setIsDark(readIsDarkTheme());
    syncTheme();
    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const color = isDark ? DARK_LOADER_COLOR : LIGHT_LOADER_COLOR;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = size * dpr;
    canvas.height = size * dpr;

    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    if (paused || reducedMotion) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawLatitudeScan(ctx, size, STATIC_SAMPLE_TIME, color, paused ? 0.25 : LOADER_CONTRAST);
      return;
    }

    let raf = 0;
    let last = 0;
    let clock = 0;

    const frame = (now: number) => {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      clock += dt;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawLatitudeScan(ctx, size, clock, color, LOADER_CONTRAST);
      raf = requestAnimationFrame(frame);
    };

    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [size, paused, isDark]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="world-reconstruction-loader"
      style={{ width: size, height: size, opacity: paused ? 0.45 : 1 }}
      className="block shrink-0"
    />
  );
}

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
        <LatitudeScanLoader size={128} paused={failed} />

        <div className="flex flex-col items-center gap-1">
          <div className="font-medium text-foreground text-balance text-lg">
            {failed
              ? isCancelled
                ? "Reconstruction cancelled"
                : "Could not reconstruct World"
              : "Reconstructing 3D World…"}
          </div>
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
          <AlertDialogPopup aria-label="Cancel reconstruction">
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
