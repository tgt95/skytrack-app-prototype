import { useEffect, useState } from "react";
import { CheckCircleIcon, FileIcon, WarningCircleIcon, WarningIcon } from "@phosphor-icons/react";
import { Alert, AlertDescription, AlertTitle } from "skytrack-ui/alert";
import {
  Attachment,
  AttachmentContent,
  AttachmentDescription,
  AttachmentMedia,
  AttachmentTitle,
} from "skytrack-ui/attachment";
import { Button } from "skytrack-ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "skytrack-ui/card";
import {
  Dialog,
  DialogBackdrop,
  DialogFooter,
  DialogHeader,
  DialogPopup,
  DialogPortal,
  DialogTitle,
} from "skytrack-ui/dialog";
import { Dropzone } from "skytrack-ui/dropzone";
import { Empty, EmptyDescription, EmptyMedia } from "skytrack-ui/empty";
import { FieldControl, FieldLabel, FieldRoot } from "skytrack-ui/field";
import inspectionClipboardArtwork from "@/assets/artworks/inspection-clipboard.svg?raw";
import {
  classifyWorldWeight,
  evaluateWorldChecklist,
  type WorldChecklistStatus,
  type WorldGlbMetrics,
} from "@/domain/world-management";
import { inspectWorldGlbBuffer } from "@/features/library/database/world-glb-inspector";
import { useWorldGlbImport } from "@/features/library/use-world-glb-import";
import { libraryToastManager } from "@/features/library/library-toast-manager";
import { formatMegabytes } from "@/shared/file-size";

type WorldChecklistCard = {
  id: string;
  title: string;
  status: WorldChecklistStatus;
  details: { label: string; value: string }[];
};

function buildChecklistCards(metrics: WorldGlbMetrics): WorldChecklistCard[] {
  const report = evaluateWorldChecklist(metrics);
  const statusFor = (id: string): WorldChecklistStatus =>
    report.groups.find((group) => group.id === id)?.status ?? "blocker";
  const weight = classifyWorldWeight(metrics.triangles, metrics.estimatedTextureMemoryMb);
  const weightLabel = weight.charAt(0).toUpperCase() + weight.slice(1);
  const coreGroups = new Set(["geometry", "weight", "primitives"]);

  return [
    {
      id: "materials-textures",
      title: "Materials & textures",
      status: statusFor("weight"),
      details: [
        { label: "Model weight", value: weightLabel },
        { label: "Materials", value: metrics.materials.toLocaleString() },
        { label: "Textures", value: metrics.textures.toLocaleString() },
        { label: "Texture memory", value: `${metrics.estimatedTextureMemoryMb} MB` },
        { label: "Largest texture", value: `${metrics.maxTextureWidth} × ${metrics.maxTextureHeight}` },
      ],
    },
    {
      id: "geometry",
      title: "Geometry",
      status: statusFor("geometry"),
      details: [
        { label: "Triangles", value: metrics.triangles.toLocaleString() },
        { label: "Vertices", value: metrics.vertices.toLocaleString() },
        { label: "Meshes", value: metrics.meshes.toLocaleString() },
      ],
    },
    {
      id: "glb-structure",
      title: "GLB import & structure",
      status: statusFor("primitives"),
      details: [
        { label: "Format", value: metrics.gltfVersion === 2 ? "glTF 2.0" : `glTF ${metrics.gltfVersion}` },
        { label: "Nodes", value: metrics.nodes.toLocaleString() },
        { label: "Empty primitives", value: metrics.emptyPrimitiveCount.toLocaleString() },
      ],
    },
    {
      id: "coordinate-frame",
      title: "Coordinate & floor (Z-up)",
      status: "pass",
      details: [
        { label: "Source axis", value: "Y-up (glTF)" },
        { label: "Target axis", value: "Z-up (Gazebo)" },
        { label: "Conversion", value: "+90° about X" },
      ],
    },
    ...report.groups
      .filter((group) => !coreGroups.has(group.id))
      .map((group) => ({
        id: group.id,
        title: group.label,
        status: group.status,
        details: [{ label: "Finding", value: group.detail }],
      })),
  ];
}

function ChecklistStatusIcon({ status }: { status: WorldChecklistStatus }) {
  const label = status === "pass" ? "Passed" : status === "blocker" ? "Blocked" : "Needs review";
  const iconClassName = "size-5 shrink-0";

  if (status === "pass") {
    return (
      <span className="inline-flex size-5 shrink-0 items-center">
        <CheckCircleIcon className={`${iconClassName} text-success`} aria-hidden="true" />
        <span className="sr-only">{label}</span>
      </span>
    );
  }
  if (status === "blocker") {
    return (
      <span className="inline-flex size-5 shrink-0 items-center">
        <WarningCircleIcon className={`${iconClassName} text-destructive`} aria-hidden="true" />
        <span className="sr-only">{label}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex size-5 shrink-0 items-center">
      <WarningIcon className={`${iconClassName} text-warning`} aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function WorldImportDialog({
  open,
  workspaceId,
  persistWorld,
  onClose,
}: {
  open: boolean;
  workspaceId: string;
  persistWorld: (
    world: import("../database/workspace-resources-store").WorkspaceWorldRecord,
    mode: "create" | "edit",
  ) => boolean;
  onClose: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState("");
  const [metrics, setMetrics] = useState<WorldGlbMetrics | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [blockersCleared, setBlockersCleared] = useState(false);
  const { importWorld } = useWorldGlbImport({ workspaceId, persistWorld });
  useEffect(() => {
    if (open) {
      setFile(null);
      setMetrics(null);
      setName("");
      setError("");
      setBlockersCleared(false);
    }
  }, [open]);
  const chooseFile = async (candidate?: File) => {
    if (!candidate) return;
    setFile(candidate);
    setMetrics(null);
    setError("");
    setBlockersCleared(false);
    if (!candidate.name.toLowerCase().endsWith(".glb")) {
      setError("Choose a .glb file.");
      return;
    }
    setName(candidate.name.replace(/\.glb$/iu, "").replace(/[_-]+/gu, " "));
    setBusy(true);
    try {
      const result = await inspectWorldGlbBuffer(await candidate.arrayBuffer(), candidate.size);
      setMetrics(result.metrics);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "This GLB could not be inspected.");
    } finally {
      setBusy(false);
    }
  };
  const report = metrics ? evaluateWorldChecklist(metrics) : null;
  const qualityGroups = metrics ? buildChecklistCards(metrics) : [];
  const addWorld = async () => {
    if (!file || !metrics || !name.trim() || (report?.blockers.length && !blockersCleared)) return;
    setBusy(true);
    try {
      const qualityChecklistPassed = Boolean(report && report.passCount === report.totalCount);
      const world = await importWorld(file, name.trim(), {
        location: "",
        status: qualityChecklistPassed ? "Registered" : "Draft",
        sourceType: "none",
        sourceMissionId: "",
        sourceMissionLabel: "",
        sourceFlightReference: "",
        reconstructionReference: "",
        note: "Imported 3D World",
      });
      libraryToastManager.add({
        title: `${world.name} added to World Library`,
      });
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "World could not be imported.");
    } finally {
      setBusy(false);
    }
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
        <DialogPopup
          className="max-h-[min(90dvh,56rem)] max-w-7xl! gap-0 overflow-hidden p-0"
          aria-label="Import world"
        >
          <DialogHeader className="shrink-0 px-6 pb-5 pt-6">
            <DialogTitle>Import world</DialogTitle>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="grid min-h-[26rem] grid-cols-1 divide-y divide-border md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:divide-x md:divide-y-0 border-t">
              <section
                className="grid min-w-0 content-start gap-5 p-5 md:p-6"
                aria-label="World details and model file"
              >
                <FieldRoot>
                  <FieldLabel>World name</FieldLabel>
                  <FieldControl
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Enter world name"
                  />
                </FieldRoot>
                <div className="grid min-w-0 gap-2">
                  <p className="m-0 text-sm font-medium">3D model file</p>
                  <Dropzone
                    accept=".glb,model/gltf-binary"
                    hint="Select the GLB model file to upload"
                    buttonLabel="Upload file"
                    className="min-h-[16rem] min-w-0 w-full"
                    onFilesSelected={(files) => void chooseFile(files[0])}
                  />
                  {file ? (
                    <Attachment state={error ? "error" : busy ? "processing" : "done"} size="sm" className="min-w-0">
                      <AttachmentMedia>
                        <FileIcon aria-hidden="true" />
                      </AttachmentMedia>
                      <AttachmentContent>
                        <AttachmentTitle>{file.name}</AttachmentTitle>
                        <AttachmentDescription>
                          {busy ? "Inspecting GLB…" : `${formatMegabytes(file.size)} · GLB model`}
                        </AttachmentDescription>
                      </AttachmentContent>
                    </Attachment>
                  ) : null}
                </div>
                {busy ? (
                  <p role="status" className="m-0 text-sm text-muted-foreground">
                    Inspecting GLB…
                  </p>
                ) : null}
                {error ? (
                  <Alert variant="destructive">
                    <WarningCircleIcon className="size-5 shrink-0" aria-hidden="true" />
                    <div className="grid gap-1">
                      <AlertTitle>Import needs attention</AlertTitle>
                      <AlertDescription>{error}</AlertDescription>
                    </div>
                  </Alert>
                ) : null}
              </section>
              <section
                className="grid min-w-0 content-start gap-4 p-5 md:p-6"
                aria-labelledby="world-quality-checklist-title"
              >
                <div id="world-quality-checklist-title" className="h4">
                  Quality checklist
                </div>
                {metrics ? (
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    {qualityGroups.map((group) => (
                      <Card key={group.id} size="sm" className="gap-3 bg-muted/40">
                        <CardHeader className="flex-row items-start justify-between gap-3">
                          <CardTitle size="h5" className="whitespace-normal">
                            {group.title}
                          </CardTitle>
                          <ChecklistStatusIcon status={group.status} />
                        </CardHeader>
                        <CardContent>
                          <dl className="m-0 grid gap-2">
                            {group.details.map((detail) => (
                              <div key={detail.label} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 text-sm">
                                <dt className="text-muted-foreground">{detail.label}</dt>
                                <dd className="m-0 max-w-48 text-right">{detail.value}</dd>
                              </div>
                            ))}
                          </dl>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                ) : busy ? (
                  <div role="status" className="grid min-h-80 place-items-center text-sm text-muted-foreground">
                    Inspecting model quality…
                  </div>
                ) : (
                  <Empty className="min-h-80 gap-4">
                    <EmptyMedia className="text-foreground">
                      <span
                        className="block h-32 w-44 [&>svg]:block [&>svg]:size-full"
                        dangerouslySetInnerHTML={{ __html: inspectionClipboardArtwork }}
                      />
                    </EmptyMedia>
                    <EmptyDescription>Add the 3D model to analyze the quality.</EmptyDescription>
                  </Empty>
                )}
                {report?.blockers.length && !blockersCleared ? (
                  <Alert variant="destructive">
                    <WarningCircleIcon className="size-5 shrink-0" aria-hidden="true" />
                    <div className="grid min-w-0 flex-1 gap-1">
                      <AlertTitle>Upload blockers detected</AlertTitle>
                      <AlertDescription>{report.blockers.join(", ")}</AlertDescription>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <Button size="sm" onClick={() => setBlockersCleared(true)}>
                          Remove blockers &amp; continue
                        </Button>
                        <Button size="sm" variant="outline" onClick={onClose}>
                          Cancel import
                        </Button>
                      </div>
                    </div>
                  </Alert>
                ) : null}
              </section>
            </div>
          </div>
          <DialogFooter className="shrink-0 border-t border-border p-5 md:p-6">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              onClick={() => void addWorld()}
              disabled={
                !file || !metrics || !name.trim() || busy || Boolean(report?.blockers.length && !blockersCleared)
              }
            >
              Continue
            </Button>
          </DialogFooter>
        </DialogPopup>
      </DialogPortal>
    </Dialog>
  );
}
