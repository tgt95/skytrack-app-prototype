import { useEffect, useState } from "react";
import { Button } from "skytrack-ui/button";
import { Alert, AlertDescription, AlertTitle } from "skytrack-ui/alert";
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
import { Meter, MeterIndicator, MeterTrack } from "skytrack-ui/meter";
import { Tabs, TabsList, TabsPanel, TabsTab } from "skytrack-ui/tabs";
import {
  evaluateWorldChecklist,
  classifyWorldWeight,
  type WorldGlbMetrics,
} from "@/domain/world-management";
import { inspectWorldGlbBuffer } from "../database/world-glb-inspector";
import { useWorldGlbImport } from "../use-world-glb-import";
import { libraryToastManager } from "../library-toast-manager";
import { formatMegabytes } from "@/shared/file-size";

const metricRows: [keyof WorldGlbMetrics, string][] = [
  ["fileSizeBytes", "File size"],
  ["gltfVersion", "glTF version"],
  ["generator", "Generator"],
  ["triangles", "Triangles"],
  ["vertices", "Vertices"],
  ["meshes", "Meshes"],
  ["materials", "Materials"],
  ["textures", "Textures"],
  ["maxTextureWidth", "Largest texture width"],
  ["estimatedTextureMemoryMb", "Texture memory"],
  ["nodes", "Nodes"],
  ["collisionTriangles", "Collision triangles"],
];
const fmt = (
  key: keyof WorldGlbMetrics,
  value: WorldGlbMetrics[keyof WorldGlbMetrics],
) =>
  key === "fileSizeBytes"
    ? formatMegabytes(Number(value))
    : typeof value === "number"
      ? value.toLocaleString()
      : String(value || "—");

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
      const result = await inspectWorldGlbBuffer(
        await candidate.arrayBuffer(),
        candidate.size,
      );
      setMetrics(result.metrics);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "This GLB could not be inspected.",
      );
    } finally {
      setBusy(false);
    }
  };
  const report = metrics ? evaluateWorldChecklist(metrics) : null;
  const qualityGroups =
    metrics && report
      ? [
          {
            title: "Materials & textures",
            detail: `${metrics.materials} materials · ${metrics.textures} textures · largest ${metrics.maxTextureWidth} × ${metrics.maxTextureHeight} · ${metrics.estimatedTextureMemoryMb} MB estimated memory`,
            status:
              report.groups.find((group) => group.id === "weight")?.status ??
              "pass",
          },
          {
            title: "Geometry",
            detail:
              report.groups.find((group) => group.id === "geometry")?.detail ??
              "Geometry not available",
            status:
              report.groups.find((group) => group.id === "geometry")?.status ??
              "blocker",
          },
          {
            title: "GLB import & structure",
            detail: `${metrics.gltfVersion === 2 ? "glTF 2.0" : `glTF ${metrics.gltfVersion}`} · ${metrics.nodes} nodes · ${metrics.emptyPrimitiveCount} empty primitives · ${metrics.decoderExtensions.join(", ") || "No decoder extensions"}`,
            status:
              report.groups.find((group) => group.id === "primitives")
                ?.status ?? "pass",
          },
          {
            title: "Coordinate & floor (Z-up)",
            detail: "Y-up (glTF) to Z-up (Gazebo), fixed +90° about X",
            status: "pass",
          },
        ]
      : [];
  const addWorld = async () => {
    if (
      !file ||
      !metrics ||
      !name.trim() ||
      (report?.blockers.length && !blockersCleared)
    )
      return;
    setBusy(true);
    try {
      const world = await importWorld(file, name.trim());
      libraryToastManager.add({
        title: `${world.name} added to World Library`,
      });
      onClose();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "World could not be imported.",
      );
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
          className="max-h-[min(90dvh,100%)] overflow-y-auto sm:max-w-3xl"
          aria-label="Import world"
        >
          <DialogHeader>
            <DialogTitle>Import world</DialogTitle>
            <DialogDescription>
              Inspect a GLB locally before adding it to your World Library.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <Dropzone
              accept=".glb,model/gltf-binary"
              hint="Drop .glb file to upload"
              buttonLabel="Browse files"
              onFilesSelected={(files) => void chooseFile(files[0])}
            />
            {file ? (
              <p className="text-sm text-muted-foreground">
                Selected: {file.name} · {formatMegabytes(file.size)}
              </p>
            ) : null}
            <FieldRoot>
              <FieldLabel>World name</FieldLabel>
              <FieldControl
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Enter world name"
              />
            </FieldRoot>
            {busy ? <p role="status">Inspecting GLB…</p> : null}
            {error ? (
              <Alert variant="destructive">
                <AlertTitle>Import needs attention</AlertTitle>
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            ) : null}
            {metrics ? (
              <Tabs defaultValue="analysis">
                <TabsList variant="line">
                  <TabsTab value="analysis">Analysis</TabsTab>
                  <TabsTab value="checklist">Quality checklist</TabsTab>
                </TabsList>
                <TabsPanel
                  value="analysis"
                  className="flex flex-col gap-4 pt-4"
                >
                  <section className="rounded-(--radius) border border-border p-4">
                    <div className="flex justify-between">
                      <strong>
                        {classifyWorldWeight(
                          metrics.triangles,
                          metrics.estimatedTextureMemoryMb,
                        ).toUpperCase()}{" "}
                        weight
                      </strong>
                      <span>
                        {metrics.triangles.toLocaleString()} triangles ·{" "}
                        {metrics.estimatedTextureMemoryMb} MB textures
                      </span>
                    </div>
                    <Meter
                      aria-label="Weight rating"
                      value={
                        classifyWorldWeight(
                          metrics.triangles,
                          metrics.estimatedTextureMemoryMb,
                        ) === "heavy"
                          ? 100
                          : classifyWorldWeight(
                                metrics.triangles,
                                metrics.estimatedTextureMemoryMb,
                              ) === "medium"
                            ? 55
                            : 25
                      }
                    >
                      <MeterTrack>
                        <MeterIndicator />
                      </MeterTrack>
                    </Meter>
                  </section>
                  <dl className="grid grid-cols-2 gap-3 md:grid-cols-3">
                    {metricRows.map(([key, label]) => (
                      <div key={key}>
                        <dt className="text-xs text-muted-foreground">
                          {label}
                        </dt>
                        <dd className="m-0 text-sm">
                          {fmt(key, metrics[key])}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  <Alert>
                    <AlertTitle>Coordinate frame</AlertTitle>
                    <AlertDescription>
                      Y-up (glTF) to Z-up (Gazebo), fixed +90° about X.
                    </AlertDescription>
                  </Alert>
                </TabsPanel>
                <TabsPanel
                  value="checklist"
                  className="flex flex-col gap-3 pt-4"
                >
                  {qualityGroups.map((group) => (
                    <div
                      key={group.title}
                      className="flex flex-col gap-1 border-b border-border py-3"
                    >
                      <strong>{group.title}</strong>
                      <span className="text-sm text-muted-foreground">
                        {group.status} · {group.detail}
                      </span>
                    </div>
                  ))}
                  {report?.blockers.length && !blockersCleared ? (
                    <Alert variant="destructive">
                      <AlertTitle>Upload blockers detected</AlertTitle>
                      <AlertDescription>
                        {report.blockers.join(", ")}
                      </AlertDescription>
                      <div className="mt-3 flex gap-2">
                        <Button
                          size="sm"
                          onClick={() => setBlockersCleared(true)}
                        >
                          Remove blockers &amp; continue
                        </Button>
                        <Button size="sm" variant="outline" onClick={onClose}>
                          Cancel import
                        </Button>
                      </div>
                    </Alert>
                  ) : null}
                </TabsPanel>
              </Tabs>
            ) : null}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              onClick={() => void addWorld()}
              disabled={
                !file ||
                !metrics ||
                !name.trim() ||
                busy ||
                Boolean(report?.blockers.length && !blockersCleared)
              }
            >
              Add to library
            </Button>
          </DialogFooter>
        </DialogPopup>
      </DialogPortal>
    </Dialog>
  );
}
