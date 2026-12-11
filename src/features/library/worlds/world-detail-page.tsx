import { useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "skytrack-ui/alert";
import { Badge } from "skytrack-ui/badge";
import { Button } from "skytrack-ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardHeading,
  CardTitle,
  CardToolbar,
} from "skytrack-ui/card";
import { Tabs, TabsList, TabsTab } from "skytrack-ui/tabs";
import { libraryToastManager } from "../library-toast-manager";
import type { WorkspaceWorldRecord } from "../database/workspace-resources-store";
import { resolveWorldDetails } from "../database/world-management-store";
import {
  applyUniformScaleToBbox,
  createDefaultWorldRevision,
  generateGazeboSdfPackageFiles,
} from "@/domain/world-management";
import { loadWorldGlbAssetBlob } from "../database/world-glb-assets";
import { WorldEditorViewport } from "./world-editor-viewport";
import { WorldSyncDialog } from "./world-sync-dialog";
import { WorldStatusBadge } from "./world-status-badge";
import { ShareWorldButton } from "./share-world-button";
import { formatLocalDate } from "@/shared/date-time";
import { formatWorldBytes } from "@/shared/file-size";

export function WorldDetailPage({
  world: input,
  worlds,
  shared = false,
  persist,
  onNavigate,
  onOpenRevision,
  onDuplicate,
}: {
  world: WorkspaceWorldRecord;
  worlds: WorkspaceWorldRecord[];
  shared?: boolean;
  persist: (world: WorkspaceWorldRecord) => boolean;
  onNavigate: (mode: "library" | "edit") => void;
  onOpenRevision: (revision: number) => void;
  onDuplicate: () => void;
}) {
  const world = resolveWorldDetails(input);
  const revision =
    world.revisions?.find((item) => item.revision === world.activeRevision) ??
    createDefaultWorldRevision(world.metrics?.bboxM);
  const scaledBbox = applyUniformScaleToBbox(
    revision.params.bboxM,
    revision.params.scale,
  );
  const [layer, setLayer] = useState<"visual" | "collision">("visual");
  const [syncOpen, setSyncOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const syncLabel =
    world.syncStatus === "synced"
      ? "Synced"
      : world.syncStatus === "failed"
        ? "Sync failed"
        : "Local only";
  const downloadText = (name: string, text: string, type: string) => {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = name;
    anchor.click();
    URL.revokeObjectURL(url);
  };
  const exportModel = async () => {
    if (!world.glbAssetId) {
      libraryToastManager.add({ title: "Original GLB is unavailable." });
      return;
    }
    setBusy(true);
    try {
      const blob = await loadWorldGlbAssetBlob(world.glbAssetId, "model");
      if (!blob) throw new Error();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = world.glbFileName ?? `${world.worldCode}.glb`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch {
      libraryToastManager.add({ title: "Original GLB could not be exported." });
    } finally {
      setBusy(false);
    }
  };
  const exportSdf = () => {
    const files = generateGazeboSdfPackageFiles({
      worldCode: world.worldCode ?? world.id,
      name: world.name,
      glbFileName: world.glbFileName ?? "world.glb",
      revision,
    });
    downloadText("model.sdf", files.modelSdf, "application/sdf+xml");
    downloadText("model.config", files.modelConfig, "application/xml");
  };
  const localPath = `~/SkyTrack/worlds/${world.worldCode}/original/${world.glbFileName ?? "world.glb"}`;
  const location = revision.params.geo;
  return (
    <div className="flex flex-col gap-5 p-6">
      <Button
        variant="ghost"
        className="self-start"
        onClick={() => onNavigate("library")}
      >
        ← World Library
      </Button>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="mb-2 flex flex-wrap gap-2">
            <Badge
              count={world.lane?.toUpperCase() ?? "GLB"}
              variant="subtle"
              size="sm"
            />
            <WorldStatusBadge status={world.status} />
            <Badge
              count={syncLabel}
              status={
                world.syncStatus === "failed"
                  ? "error"
                  : world.syncStatus === "synced"
                    ? "success"
                    : "default"
              }
              variant="subtle"
              size="sm"
            />
          </div>
          <h1 className="h3 m-0">{world.name}</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            World ID {world.worldCode} · Revision {world.activeRevision} ·{" "}
            {world.reconstructionReference || "Local import"} ·{" "}
            {formatLocalDate(world.createdAt ?? 0)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => void exportModel()}
          >
            Export GLB
          </Button>
          <Button variant="outline" onClick={exportSdf}>
            Export SDF
          </Button>
          {shared ? (
            <Button onClick={onDuplicate}>Duplicate to My Worlds</Button>
          ) : (
            <>
              <ShareWorldButton world={world} persist={persist} />
              {world.syncStatus !== "synced" ? (
                <Button variant="outline" onClick={() => setSyncOpen(true)}>
                  Sync to cloud
                </Button>
              ) : null}
              <Button onClick={() => onNavigate("edit")}>Edit world</Button>
            </>
          )}
        </div>
      </header>
      {shared ? (
        <Alert>
          <AlertTitle>Shared World · Read only</AlertTitle>
          <AlertDescription>
            Duplicate this World to edit its parameters in My Worlds.
          </AlertDescription>
        </Alert>
      ) : null}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(320px,1fr)]">
        <Card>
          <CardHeader>
            <CardHeading>
              <CardTitle>3D preview</CardTitle>
            </CardHeading>
            <CardToolbar>
              <Tabs
                value={layer}
                onValueChange={(value) => setLayer(value as typeof layer)}
              >
                <TabsList variant="filled">
                  <TabsTab value="visual">Visual</TabsTab>
                  <TabsTab value="collision">Collision</TabsTab>
                </TabsList>
              </Tabs>
            </CardToolbar>
          </CardHeader>
          <CardContent>
            <WorldEditorViewport
              world={world}
              params={revision.params}
              mode="detail"
              collision={layer === "collision"}
            />
          </CardContent>
        </Card>
        <div className="grid content-start gap-4 sm:grid-cols-2 xl:grid-cols-1">
          <InfoCard title="World">
            <dl>
              <Row label="World code" value={world.worldCode ?? world.id} />
              <Row
                label="Source file"
                value={
                  world.glbFileName ??
                  world.reconstructionJob?.fileName ??
                  "Reconstruction"
                }
              />
              <Row
                label="Size"
                value={formatWorldBytes(
                  world.glbFileSize ?? world.metrics?.fileSizeBytes ?? 0,
                )}
              />
              <Row
                label="Imported"
                value={formatLocalDate(world.createdAt ?? 0)}
              />
              <Row label="Weight" value={world.weight ?? "light"} />
            </dl>
            <div className="mt-3 flex gap-2">
              <code className="truncate text-xs">{localPath}</code>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  void navigator.clipboard
                    .writeText(localPath)
                    .then(() =>
                      libraryToastManager.add({ title: "World path copied." }),
                    )
                    .catch(() =>
                      libraryToastManager.add({
                        title: "Could not copy World path.",
                      }),
                    );
                }}
              >
                Copy path
              </Button>
            </div>
          </InfoCard>
          <InfoCard title="Location">
            <dl>
              <Row
                label="Origin"
                value={
                  location
                    ? `${location.lat.toFixed(5)}, ${location.lon.toFixed(5)} · ${location.altM} m`
                    : "Not set"
                }
              />
              <Row label="North" value={`${location?.northDeg ?? 0}°`} />
              <Row
                label="Scale"
                value={`${revision.params.scale}× (${scaledBbox.x} × ${scaledBbox.y} × ${scaledBbox.z} m)`}
              />
              <Row
                label="Spawn"
                value={`(${revision.params.spawnM.x}, ${revision.params.spawnM.y}, ${revision.params.spawnM.z}) m`}
              />
            </dl>
          </InfoCard>
          <InfoCard title="Sync">
            <p>
              {syncLabel} ·{" "}
              {world.sharedToWorkspace ? "Shared to workspace" : "Not shared"}
            </p>
            <p>
              {formatWorldBytes(
                world.syncStatus === "synced"
                  ? (world.glbFileSize ?? world.metrics?.fileSizeBytes ?? 0)
                  : 0,
              )}{" "}
              of 10 GB used
            </p>
            {!shared && world.syncStatus !== "synced" ? (
              <Button size="sm" onClick={() => setSyncOpen(true)}>
                Sync to cloud
              </Button>
            ) : null}
          </InfoCard>
        </div>
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <InfoCard title="Revisions">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  <th>Revision</th>
                  <th>Saved</th>
                  <th>Summary</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {[...(world.revisions ?? [])]
                  .sort((a, b) => b.revision - a.revision)
                  .map((item) => (
                    <tr key={item.revision}>
                      <td>Revision {item.revision}</td>
                      <td>{formatLocalDate(item.savedAt)}</td>
                      <td>{item.summary}</td>
                      <td>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => onOpenRevision(item.revision)}
                        >
                          Open
                        </Button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted-foreground">
            Parameter revisions preserve the original file.
          </p>
        </InfoCard>
        <InfoCard title="Used in reports">
          {world.usedInReports?.length ? (
            <ul>
              {world.usedInReports.map((report) => (
                <li key={report.id}>
                  {report.title} · Revision {report.revision}
                </li>
              ))}
            </ul>
          ) : (
            <p>No simulation runs yet</p>
          )}
        </InfoCard>
      </div>
      <InfoCard title="Export">
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => void exportModel()}>
            Export original (.glb)
          </Button>
          <Button variant="outline" onClick={exportSdf}>
            Export SDF package
          </Button>
        </div>
      </InfoCard>
      <WorldSyncDialog
        open={syncOpen}
        world={world}
        worlds={worlds}
        persist={persist}
        onClose={() => setSyncOpen(false)}
      />
    </div>
  );
}
function InfoCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}
function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3 border-b border-border py-1.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="m-0 text-right">{value}</dd>
    </div>
  );
}
