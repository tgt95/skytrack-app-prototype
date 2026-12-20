import type { ReactNode } from "react";
import { InfoIcon } from "@phosphor-icons/react";
import { Alert, AlertDescription, AlertTitle } from "skytrack-ui/alert";
import { Badge } from "skytrack-ui/badge";
import { Button } from "skytrack-ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "skytrack-ui/card";
import { Menu, MenuItem, MenuPopup, MenuPortal, MenuPositioner, MenuTrigger } from "skytrack-ui/menu";
import { SplitButton, SplitButtonAction, SplitButtonTrigger } from "skytrack-ui/split-button";
import { libraryToastManager } from "@/features/library/library-toast-manager";
import type { WorkspaceWorldRecord } from "@/features/library/database/workspace-resources-store";
import { WorkbenchInspectorFrame } from "@/ui/layout/workbench-shell";
import { formatLocalDate } from "@/shared/date-time";
import { formatWorldBytes } from "@/shared/file-size";
import { WorldStatusBadge } from "./world-status-badge";
import { ShareWorldButton } from "./share-world-button";

export type WorldDetailSection = "overview" | "revisions" | "reports";

export function WorldDetailInspector({
  world,
  section,
  scale,
  spawn,
  scaledBbox,
  location,
  localPath,
  syncLabel,
  shared,
  busy,
  persist,
  onNavigate,
  onOpenRevision,
  onDuplicate,
  onSync,
  onExportModel,
  onExportSdf,
}: {
  world: WorkspaceWorldRecord;
  section: WorldDetailSection;
  scale: number;
  spawn: { x: number; y: number; z: number };
  scaledBbox: { x: number; y: number; z: number };
  location?: { lat: number; lon: number; altM: number; northDeg: number };
  localPath: string;
  syncLabel: string;
  shared: boolean;
  busy: boolean;
  persist: (world: WorkspaceWorldRecord) => boolean;
  onNavigate: (mode: "library" | "edit") => void;
  onOpenRevision: (revision: number) => void;
  onDuplicate: () => void;
  onSync: () => void;
  onExportModel: () => void;
  onExportSdf: () => void;
}) {
  const header = (
    <header role="group" aria-labelledby="world-detail-heading" className="shrink-0 border-b border-border bg-card p-5">
      <div className="mb-2 flex flex-wrap gap-2">
        <Badge className="rounded-(--radius)" count={world.lane?.toUpperCase() ?? "GLB"} variant="subtle" size="sm" />
        <WorldStatusBadge status={world.status} reconstructionJobStatus={world.reconstructionJob?.status} />
        <Badge
          count={syncLabel}
          status={world.syncStatus === "failed" ? "error" : world.syncStatus === "synced" ? "success" : "default"}
          variant="subtle"
          size="sm"
          className="rounded-(--radius)"
        />
      </div>
      <h1 id="world-detail-heading" className="h3 m-0">
        {world.name}
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        World ID {world.worldCode} · Revision {world.activeRevision} · {world.reconstructionReference || "Local import"}{" "}
        · {formatLocalDate(world.createdAt ?? 0)}
      </p>
    </header>
  );
  const body = (
    <div className="flex w-full min-w-0 flex-col gap-5 p-5">
      {section === "overview" ? (
        <>
          {shared ? (
            <Alert>
              <InfoIcon className="size-5 shrink-0" aria-hidden="true" />
              <div className="grid gap-1">
                <AlertTitle>Shared World · Read only</AlertTitle>
                <AlertDescription>Duplicate this World to edit its parameters in My Worlds.</AlertDescription>
              </div>
            </Alert>
          ) : null}
          <InfoCard title="World">
            <dl>
              <Row label="World code" value={world.worldCode ?? world.id} />
              <Row
                label="Source file"
                value={world.glbFileName ?? world.reconstructionJob?.fileName ?? "Reconstruction"}
              />
              <Row label="Size" value={formatWorldBytes(world.glbFileSize ?? world.metrics?.fileSizeBytes ?? 0)} />
              <Row label="Imported" value={formatLocalDate(world.createdAt ?? 0)} />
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
                    .then(() => libraryToastManager.add({ title: "World path copied." }))
                    .catch(() => libraryToastManager.add({ title: "Could not copy World path." }));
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
                  location ? `${location.lat.toFixed(5)}, ${location.lon.toFixed(5)} · ${location.altM} m` : "Not set"
                }
              />
              <Row label="North" value={`${location?.northDeg ?? 0}°`} />
              <Row label="Scale" value={`${scale}× (${scaledBbox.x} × ${scaledBbox.y} × ${scaledBbox.z} m)`} />
              <Row label="Spawn" value={`(${spawn.x}, ${spawn.y}, ${spawn.z}) m`} />
            </dl>
          </InfoCard>
          <InfoCard title="Sync">
            <p>
              {syncLabel} · {world.sharedToWorkspace ? "Shared to workspace" : "Not shared"}
            </p>
            <p>
              {formatWorldBytes(
                world.syncStatus === "synced" ? (world.glbFileSize ?? world.metrics?.fileSizeBytes ?? 0) : 0,
              )}{" "}
              of 10 GB used
            </p>
          </InfoCard>
        </>
      ) : section === "revisions" ? (
        <InfoCard title="Revisions">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  <th scope="col">Revision</th>
                  <th scope="col">Saved</th>
                  <th scope="col">Summary</th>
                  <th scope="col">Actions</th>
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
                        <Button size="sm" variant="outline" onClick={() => onOpenRevision(item.revision)}>
                          Open
                        </Button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted-foreground">Parameter revisions preserve the original file.</p>
        </InfoCard>
      ) : (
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
      )}
    </div>
  );
  const footer = (
    <footer className="shrink-0 border-t border-border bg-card p-4">
      <div className="mb-3 flex items-center justify-between gap-3 text-xs text-muted-foreground">
        <span className="min-w-0 truncate">
          {shared ? "Shared World · Read only" : `${syncLabel} · Revision ${world.activeRevision}`}
        </span>
      </div>
      <div className="flex flex-wrap gap-2">
        <SplitButton variant="outline" size="default" aria-label="Export world">
          <SplitButtonAction disabled={busy} onClick={onExportModel}>
            Export GLB
          </SplitButtonAction>
          <Menu>
            <MenuTrigger render={<SplitButtonTrigger aria-label="Export options" />} />
            <MenuPortal>
              <MenuPositioner side="top" align="end" sideOffset={4}>
                <MenuPopup>
                  <MenuItem onClick={onExportModel}>Export GLB (default)</MenuItem>
                  <MenuItem onClick={onExportSdf}>Export SDF</MenuItem>
                </MenuPopup>
              </MenuPositioner>
            </MenuPortal>
          </Menu>
        </SplitButton>
        {shared ? (
          <Button size="default" onClick={onDuplicate}>
            Duplicate to My Worlds
          </Button>
        ) : (
          <>
            <ShareWorldButton world={world} persist={persist} />
            {world.syncStatus !== "synced" ? (
              <Button size="default" variant="outline" onClick={onSync}>
                Sync to Workspace
              </Button>
            ) : null}
            <Button size="default" onClick={() => onNavigate("edit")}>
              Edit world
            </Button>
          </>
        )}
      </div>
    </footer>
  );
  return <WorkbenchInspectorFrame header={header} body={body} footer={footer} />;
}

function InfoCard({ title, children }: { title: string; children: ReactNode }) {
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
