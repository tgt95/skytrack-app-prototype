import { useEffect, useState } from "react";
import { Button } from "skytrack-ui/button";
import { Alert, AlertDescription } from "skytrack-ui/alert";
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
import { Dropzone } from "skytrack-ui/dropzone";
import { FieldControl, FieldLabel, FieldRoot } from "skytrack-ui/field";
import { Tabs, TabsList, TabsTab } from "skytrack-ui/tabs";
import { useDevRouteScenarioEnabled } from "@/shared/dev-scenario-state";
import { formatMegabytes } from "@/shared/file-size";
import type { WorkspaceWorldRecord } from "../database/workspace-resources-store";

const stages = [
  "Preparing captures",
  "Aligning images",
  "Building geometry",
  "Generating textures",
  "Packaging World",
];
export function WorldReconstructDialog({
  open,
  workspaceId,
  persistWorld,
  onClose,
  onNavigate,
}: {
  open: boolean;
  workspaceId: string;
  persistWorld: (
    world: WorkspaceWorldRecord,
    mode: "create" | "edit",
  ) => boolean;
  onClose: () => void;
  onNavigate: (path: string) => void;
}) {
  const [lane, setLane] = useState<"video" | "images">("video");
  const [file, setFile] = useState<File | null>(null);
  const [frameCount, setFrameCount] = useState<number | undefined>();
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const noEntitlement = useDevRouteScenarioEnabled(
    "world-reconstruct-no-entitlement",
  );
  const signedOut = useDevRouteScenarioEnabled("world-reconstruct-signed-out");
  const tooLong = useDevRouteScenarioEnabled(
    "world-reconstruct-video-too-long",
  );
  useEffect(() => {
    if (!open) return;
    setLane("video");
    setFile(null);
    setFrameCount(undefined);
    setName("");
    setError("");
  }, [open]);
  const choose = (files: File[]) => {
    const next = files[0];
    setFile(next ?? null);
    setFrameCount(lane === "images" ? files.length : undefined);
    setError("");
    if (next && !name)
      setName(next.name.replace(/\.[^.]+$/u, "").replace(/[_-]+/gu, " "));
  };
  const submit = () => {
    if (!file || !name.trim()) {
      setError("Add a capture file and World name to continue.");
      return;
    }
    if (lane === "video" && tooLong) {
      setError("This video is longer than the 10 minute reconstruction limit.");
      return;
    }
    const id = `world-reconstruction-${crypto.randomUUID()}`;
    const job = {
      jobId: id,
      sourceType: lane,
      fileName: file.name,
      fileSizeBytes: file.size,
      durationLabel: lane === "video" ? "06:42" : undefined,
      frameCount: lane === "images" ? (frameCount ?? 0) : undefined,
      status: "running" as const,
      overallProgress: 0,
      stageLabel: stages[0],
      etaLabel: "About 8 minutes",
      stages: stages.map((label, index) => ({
        id: `stage-${index}`,
        label,
        progress: 0,
        status: index === 0 ? ("running" as const) : ("pending" as const),
      })),
    };
    const record: WorkspaceWorldRecord = {
      id,
      workspaceId,
      name: name.trim(),
      location: "",
      status: "Draft",
      sourceType: "none",
      sourceMissionId: "",
      sourceMissionLabel: "",
      sourceFlightReference: "",
      reconstructionReference: "Cloud reconstruction",
      note: "",
      lane,
      syncStatus: "syncing",
      reconstructionJob: job,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    if (!persistWorld(record, "create")) {
      setError("World could not be saved in this browser.");
      return;
    }
    onClose();
    onNavigate(`/worlds/${encodeURIComponent(id)}/reconstruct`);
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!value) onClose();
      }}
    >
      <DialogPortal>
        <DialogBackdrop />
        <DialogPopup className="sm:max-w-xl" aria-label="Reconstruct world">
          <DialogHeader>
            <DialogTitle>Reconstruct world</DialogTitle>
            <DialogDescription>
              Build a 3D World from video or image captures.
            </DialogDescription>
          </DialogHeader>
          {noEntitlement ? (
            <Alert variant="destructive">
              <AlertDescription>
                Reconstruction is not included in the Community plan.
              </AlertDescription>
            </Alert>
          ) : null}
          {signedOut ? (
            <Alert>
              <AlertDescription>
                Sign in to reconstruct worlds in SkyTrack Cloud. Importing a 3D
                model works offline.
              </AlertDescription>
            </Alert>
          ) : null}
          <div className="flex flex-col gap-4">
            <Tabs
              value={lane}
              onValueChange={(value) => {
                setLane(value as "video" | "images");
                setFile(null);
                setFrameCount(value === "images" ? 0 : undefined);
                setError("");
              }}
            >
              <TabsList variant="filled">
                <TabsTab value="video">Video</TabsTab>
                <TabsTab value="images">Images</TabsTab>
              </TabsList>
            </Tabs>
            <FieldRoot>
              <FieldLabel>World name</FieldLabel>
              <FieldControl
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Enter world name"
              />
            </FieldRoot>
            <Dropzone
              accept={
                lane === "video"
                  ? ".mp4,.mov,video/mp4,video/quicktime"
                  : ".jpg,.jpeg,.png,image/jpeg,image/png"
              }
              multiple={lane === "images"}
              onFilesSelected={choose}
              hint={
                lane === "video"
                  ? "Drop MP4 or MOV video to upload"
                  : "Drop JPG or PNG images to upload"
              }
              buttonLabel="Browse files"
            />
            {file ? (
              <p className="text-sm text-muted-foreground">
                Selected:{" "}
                {lane === "images" ? `${frameCount ?? 0} files · ` : ""}
                {file.name} · {formatMegabytes(file.size)}
              </p>
            ) : null}
            {error ? (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            ) : null}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={submit} disabled={noEntitlement || signedOut}>
              Start reconstruction
            </Button>
          </DialogFooter>
        </DialogPopup>
      </DialogPortal>
    </Dialog>
  );
}
