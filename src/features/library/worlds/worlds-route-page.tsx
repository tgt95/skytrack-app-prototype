import { useMemo, useState } from "react";
import { ArrowCircleUpIcon, InfoIcon } from "@phosphor-icons/react";
import { Badge } from "skytrack-ui/badge";
import { Separator } from "skytrack-ui/separator";
import { Button } from "skytrack-ui/button";
import { Alert, AlertDescription, AlertTitle } from "skytrack-ui/alert";
import { Search } from "skytrack-ui/search";
import { Tabs, TabsList, TabsTab } from "skytrack-ui/tabs";
import { Meter, MeterIndicator, MeterLabel, MeterTrack, MeterValue } from "skytrack-ui/meter";
import type { WorkspaceWorldRecord } from "@/features/library/database/workspace-resources-store";
import type { LibProject } from "@/features/library/database/store";
import type { WorldRouteView } from "@/features/library/router";
import type { WorkbenchTopBarAccount } from "@/ui/layout/workbench-chrome";
import {
  SHARED_WORKSPACE_WORLDS,
  buildWorldFallbackSdfDownload,
  computeWorkspaceWorldStorage,
  duplicateSharedWorldRecord,
  resolveWorldDetails,
  worldsForLibraryTab,
} from "@/features/library/database/world-management-store";
import { formatWorldBytes } from "@/shared/file-size";
import { WorldsRouteDialogs } from "./worlds-route-dialogs";
import { WorldRouteDestination } from "./world-route-destination";
import { WorldLibraryPageHeader } from "./world-library-page-header";
import { WorldThumbnail } from "@/features/library/cards/world-thumbnail";
import { LibraryCardFrame } from "@/features/library/cards/library-presentation.tsx";
import { getWorldCardActions } from "./world-card-actions";
import { WorldsEmptyState } from "./worlds-empty-state";
import { DEV_SCENARIO_IDS, useDevRouteScenarioEnabled, useDevScenarioEnabled } from "@/shared/dev-scenario-state";
import { loadWorldGlbAssetBlob } from "@/features/library/database/world-glb-assets";

type Navigate = (section: "worlds", projectId: null, droneEditor?: undefined, worldView?: WorldRouteView) => void;
export function WorldsRoutePage({
  worldView,
  workspaceName,
  workspaceId,
  currentUserName,
  projects,
  worlds,
  account,
  persistWorld,
  removeWorld,
  onDeleteWorldDirect,
  onOpenMission,
  onOpenProject,
  onAnnounce,
  onNavigate,
}: {
  worldView?: WorldRouteView | null;
  workspaceName: string;
  workspaceId: string;
  currentUserName: string;
  projects: LibProject[];
  worlds: WorkspaceWorldRecord[];
  account?: WorkbenchTopBarAccount;
  persistWorld: (world: WorkspaceWorldRecord, mode: "create" | "edit") => boolean;
  removeWorld: (id: string) => void;
  onDeleteWorldDirect?: (id: string) => boolean | void;
  onOpenMission?: (projectId: string, projectName: string, missionId: string) => void;
  onOpenProject?: (projectId: string) => void;
  onAnnounce: (message: string) => void;
  onNavigate: Navigate;
}) {
  const [tab, setTab] = useState<"mine" | "shared">("mine");
  const [query, setQuery] = useState("");
  const [importOpen, setImportOpen] = useState(false);
  const [reconstructOpen, setReconstructOpen] = useState(false);
  const [cancelWorld, setCancelWorld] = useState<WorkspaceWorldRecord | null>(null);
  const libraryEmptyStateEnabled = useDevScenarioEnabled(DEV_SCENARIO_IDS.libraryEmptyState);
  const routeNoSearchResultsScenario = useDevRouteScenarioEnabled(DEV_SCENARIO_IDS.worldsNoSearchResults);
  const noSearchResultsScenario = libraryEmptyStateEnabled && routeNoSearchResultsScenario;
  const libraryWorldsEmpty = libraryEmptyStateEnabled && !noSearchResultsScenario;
  const effectiveQuery = noSearchResultsScenario ? "No matching worlds" : query;
  const badSpawn = useDevRouteScenarioEnabled("world-edit-bad-spawn");
  const sharedWorlds = libraryWorldsEmpty ? [] : worldsForLibraryTab(worlds, "shared");
  const activeWorld = worldView
    ? (worlds.find((world) => world.id === worldView.worldId) ??
      SHARED_WORKSPACE_WORLDS.find((world) => world.id === worldView.worldId) ??
      null)
    : null;
  const missionUses = activeWorld
    ? projects.flatMap((project) =>
        project.missions
          .filter(
            (mission) =>
              mission.worldId === activeWorld.id ||
              mission.world === activeWorld.name ||
              mission.world === activeWorld.location,
          )
          .map((mission) => ({ id: mission.id, name: mission.name, project: project.name, projectId: project.id })),
      )
    : [];
  const normalized = worlds.map(resolveWorldDetails);
  const list = libraryWorldsEmpty ? [] : worldsForLibraryTab(worlds, tab);
  const filtered = useMemo(
    () =>
      list.filter((world) =>
        `${world.name} ${world.worldCode}`.toLowerCase().includes(effectiveQuery.trim().toLowerCase()),
      ),
    [effectiveQuery, list],
  );
  const storage = computeWorkspaceWorldStorage(worlds);
  const routeTo = (id: string, mode: WorldRouteView["mode"]) =>
    onNavigate("worlds", null, undefined, {
      mode,
      worldId: id,
    } as WorldRouteView);
  const update = (world: WorkspaceWorldRecord) =>
    persistWorld({ ...world, updatedAt: new Date().toISOString() }, "edit");
  const exportWorld = async (world: WorkspaceWorldRecord) => {
    const assetBlob = world.glbAssetId
      ? await loadWorldGlbAssetBlob(world.glbAssetId, "model").catch(() => null)
      : null;
    const fallback = assetBlob ? null : buildWorldFallbackSdfDownload(world);
    const url = URL.createObjectURL(assetBlob ?? fallback!.blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = assetBlob ? (world.glbFileName ?? "world.glb") : fallback!.filename;
    anchor.click();
    URL.revokeObjectURL(url);
  };
  if (worldView && activeWorld)
    return (
      <WorldRouteDestination
        worldView={worldView}
        worlds={worlds}
        workspaceId={workspaceId}
        currentUserName={currentUserName}
        missions={missionUses}
        account={account}
        persistWorld={persistWorld}
        onDeleteWorld={onDeleteWorldDirect ?? removeWorld}
        onOpenMission={
          onOpenMission ? (mission) => onOpenMission(mission.projectId, mission.project, mission.id) : undefined
        }
        onOpenProject={onOpenProject}
        onNavigate={routeTo}
        onBackToLibrary={() => onNavigate("worlds", null)}
        badSpawn={badSpawn}
        shared={tab === "shared" || !worlds.some((world) => world.id === worldView.worldId)}
      />
    );
  const running = worlds.filter((world) => world.reconstructionJob?.status === "running");
  return (
    <div className="flex flex-col gap-4" aria-label={`${workspaceName} World Library`}>
      <div className="sticky top-0 z-20 flex flex-col gap-0 bg-background">
        <Tabs
          className="w-full max-w-none gap-0"
          value={tab}
          onValueChange={(value) => setTab(value as "mine" | "shared")}
        >
          <WorldLibraryPageHeader onReconstruct={() => setReconstructOpen(true)} onImport={() => setImportOpen(true)}>
            <TabsList aria-label="World ownership" className="border-b-0">
              <TabsTab value="mine">My worlds ({normalized.length})</TabsTab>
              <TabsTab value="shared">Shared ({sharedWorlds.length})</TabsTab>
            </TabsList>
          </WorldLibraryPageHeader>
        </Tabs>
        {tab === "mine" ? (
          <section
            className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-b-border bg-card px-6 py-4"
            aria-label="World storage"
          >
            <Meter
              className="min-w-0 flex-1 basis-64"
              value={storage.cloudPercent}
              aria-valuetext={`${formatWorldBytes(storage.cloudBytes)} of 10 GB used`}
            >
              <MeterLabel>Cloud storage</MeterLabel>
              <MeterValue>{() => `${formatWorldBytes(storage.cloudBytes)} of 10 GB used`}</MeterValue>
              <MeterTrack>
                <MeterIndicator />
              </MeterTrack>
            </Meter>
            <Separator orientation="vertical" className="mx-0.5 h-auto self-stretch" />
            <Button variant="outline" size="sm" className="shrink-0">
              <ArrowCircleUpIcon />
              Upgrade
            </Button>
          </section>
        ) : null}
      </div>
      <div className="mx-6">
        <Search
          value={effectiveQuery}
          onValueChange={setQuery}
          readOnly={noSearchResultsScenario}
          placeholder="Search worlds"
          aria-label="Search worlds"
          className="w-full min-w-0 md:max-w-70"
        />
      </div>
      {running.length ? (
        <Alert className="mx-6">
          <InfoIcon className="size-5 shrink-0" aria-hidden="true" />
          <div className="grid gap-1">
            <AlertTitle>World reconstruction in progress</AlertTitle>
            <AlertDescription>
              {running.map((world) => world.name).join(", ")} {running.length === 1 ? "is" : "are"} processing in
              SkyTrack Cloud.
            </AlertDescription>
          </div>
        </Alert>
      ) : null}
      {filtered.length ? (
        <div className="mx-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {filtered.map((rawWorld) => {
            const world = resolveWorldDetails(rawWorld);
            const processing = world.reconstructionJob?.status === "running";
            const failed = world.reconstructionJob?.status === "failed";
            const shared = tab === "shared";
            const onOpen = () => routeTo(world.id, "detail");
            const onProgress = () => routeTo(world.id, "reconstruct");
            const actions = getWorldCardActions({
              world,
              processing,
              failed,
              shared,
              onOpen,
              onProgress,
              onRetry: () =>
                update({
                  ...world,
                  reconstructionJob: world.reconstructionJob
                    ? {
                        ...world.reconstructionJob,
                        status: "running",
                        overallProgress: 0,
                        errorMessage: undefined,
                        stages: world.reconstructionJob.stages.map((stage, index) => ({
                          ...stage,
                          progress: 0,
                          status: index === 0 ? "running" : "pending",
                        })),
                      }
                    : undefined,
                }),
              onCancel: () => setCancelWorld(world),
              onDuplicate: () => {
                const copy = duplicateSharedWorldRecord(
                  world,
                  workspaceId,
                  currentUserName,
                  `world-${crypto.randomUUID()}`,
                );
                persistWorld(copy, "create");
                onAnnounce(`${copy.name} added to My Worlds.`);
                setTab("mine");
              },
              onExport: () => void exportWorld(world),
              onEdit: () => routeTo(world.id, "edit"),
              onSync: () => {
                onAnnounce(`${world.name} opened for cloud sync.`);
                onOpen();
              },
              onShare: () => {
                if (
                  update({
                    ...world,
                    sharedToWorkspace: true,
                    syncStatus: "synced",
                  })
                ) {
                  onAnnounce(`${world.name} shared to ${workspaceName}.`);
                }
              },
              onDelete: () => removeWorld(world.id),
            });
            const lane = (
              {
                glb: "GLB",
                video: "Video",
                images: "Images",
                bundled: "Sample",
              } as const
            )[world.lane ?? "bundled"];
            const sync = processing
              ? "Processing"
              : failed
                ? "Failed"
                : world.syncStatus === "synced"
                  ? "Synced"
                  : world.syncStatus === "failed"
                    ? "Sync failed"
                    : "Local only";
            const size = world.glbFileSize ?? world.metrics?.fileSizeBytes ?? 0;

            return (
              <LibraryCardFrame
                key={world.id}
                label={world.name}
                className="min-h-52"
                testId={`ms-lib-world-${world.id}`}
                actions={actions}
                onOpen={processing || failed ? onProgress : onOpen}
                thumbnail={
                  <WorldThumbnail
                    assetId={world.glbAssetId}
                    worldName={world.name}
                    onPreview={processing || failed ? onProgress : onOpen}
                  />
                }
                title={<div className="truncate">{world.name}</div>}
                titleAside={<Badge count={lane} variant="subtle" />}
                metadataClassName="ms-lib-card-metadata flex flex-col gap-1 text-xs text-muted-foreground"
                metadata={
                  <>
                    <span className="flex items-center justify-between text-xs text-muted-foreground">
                      <code>{world.worldCode}</code>
                      <span>
                        {processing ? `${world.reconstructionJob?.overallProgress ?? 0}%` : formatWorldBytes(size)}
                      </span>
                    </span>
                    <span className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>{world.weight} weight</span>
                      <span className="flex items-center gap-1">
                        {world.sharedToWorkspace ? <Badge count="Shared" status="success" /> : null}
                        <Badge
                          count={sync}
                          status={failed ? "error" : processing ? "processing" : "default"}
                          variant="subtle"
                        />
                      </span>
                    </span>
                  </>
                }
              />
            );
          })}
        </div>
      ) : (
        <WorldsEmptyState query={effectiveQuery} tab={tab} />
      )}
      <WorldsRouteDialogs
        workspaceId={workspaceId}
        persistWorld={persistWorld}
        updateWorld={update}
        onNavigate={routeTo}
        importOpen={importOpen}
        reconstructOpen={reconstructOpen}
        cancelWorld={cancelWorld}
        onImportOpenChange={setImportOpen}
        onReconstructOpenChange={setReconstructOpen}
        onCancelWorldChange={setCancelWorld}
      />
    </div>
  );
}
