import { useEffect, useState } from "react";
import { ChartBarIcon, ClockCounterClockwiseIcon, ListBulletsIcon } from "@phosphor-icons/react";
import { Button } from "skytrack-ui/button";
import { Tabs, TabsList, TabsTab } from "skytrack-ui/tabs";
import { Toolbar, ToolbarButton, ToolbarGroup } from "skytrack-ui/toolbar";
import { BreadcrumbItem, BreadcrumbLink, BreadcrumbPage, BreadcrumbSeparator } from "skytrack-ui/breadcrumb";
import skytrackLogo from "@/assets/skytrack-logo.svg";
import {
  WorkbenchBreadcrumb,
  WorkbenchLeftRail,
  WorkbenchTopBar,
  type WorkbenchTopBarAccount,
} from "@/ui/layout/workbench-chrome";
import { WorkbenchShell } from "@/ui/layout/workbench-shell";
import { libraryToastManager } from "@/features/library/library-toast-manager";
import type { WorkspaceWorldRecord } from "@/features/library/database/workspace-resources-store";
import { resolveWorldDetails } from "@/features/library/database/world-management-store";
import {
  applyUniformScaleToBbox,
  createDefaultWorldRevision,
  generateGazeboSdfPackageFiles,
} from "@/domain/world-management";
import { loadWorldGlbAssetBlob } from "@/features/library/database/world-glb-assets";
import { WorldEditorViewport } from "./world-editor-viewport";
import { WorldSyncDialog } from "./world-sync-dialog";
import { WorldDetailInspector, type WorldDetailSection } from "./world-detail-inspector";
import { WorldWorkbenchStatusBar } from "./world-workbench-status-bar";

const SECTIONS = [
  { id: "overview", label: "Overview", icon: ListBulletsIcon },
  { id: "revisions", label: "Revisions", icon: ClockCounterClockwiseIcon },
  { id: "reports", label: "Reports", icon: ChartBarIcon },
] as const;

export function WorldDetailPage({
  world: input,
  worlds,
  shared = false,
  account,
  persist,
  onNavigate,
  onOpenRevision,
  onDuplicate,
}: {
  world: WorkspaceWorldRecord;
  worlds: WorkspaceWorldRecord[];
  shared?: boolean;
  account?: WorkbenchTopBarAccount;
  persist: (world: WorkspaceWorldRecord) => boolean;
  onNavigate: (mode: "library" | "edit") => void;
  onOpenRevision: (revision: number) => void;
  onDuplicate: () => void;
}) {
  const world = resolveWorldDetails(input);
  const revision =
    world.revisions?.find((item) => item.revision === world.activeRevision) ??
    createDefaultWorldRevision(world.metrics?.bboxM);
  const scaledBbox = applyUniformScaleToBbox(revision.params.bboxM, revision.params.scale);
  const [layer, setLayer] = useState<"visual" | "collision">("visual");
  const [section, setSection] = useState<WorldDetailSection>("overview");
  const [syncOpen, setSyncOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [inspectorWidth, setInspectorWidth] = useState(400);
  const syncLabel =
    world.syncStatus === "synced" ? "Synced" : world.syncStatus === "failed" ? "Sync failed" : "Local only";
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.matches("input,textarea,select,[contenteditable=true]")) return;
      if (!event.metaKey && !event.ctrlKey && !event.altKey && event.key === "\\") {
        event.preventDefault();
        setInspectorOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);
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
  const topNavigation = (
    <WorkbenchTopBar
      account={account}
      breadcrumb={
        <WorkbenchBreadcrumb className="flex-[1_1_auto]" listClassName="items-center">
          <BreadcrumbItem className="shrink-0">
            <BreadcrumbLink
              render={
                <button
                  type="button"
                  className="ms-crumb-btn ms-crumb-home inline-flex items-center bg-transparent [border:0] [font:inherit] text-inherit cursor-pointer rounded-(--radius) hover:text-(--primary) focus-visible:outline-2 focus-visible:outline-(--primary) focus-visible:outline-offset-1"
                />
              }
              data-testid="ms-crumb-home"
              onClick={() => onNavigate("library")}
              aria-label="Back to Worlds"
              title="Back to Worlds"
            >
              <img src={skytrackLogo} alt="" aria-hidden="true" className="block size-6 shrink-0" />
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator className="text-muted-foreground" />
          <BreadcrumbItem className="shrink-0">
            <BreadcrumbLink
              render={
                <button
                  type="button"
                  className="ms-crumb-btn ms-crumb-dim bg-transparent [border:0] [font:inherit] cursor-pointer rounded-(--radius) hover:text-(--primary) focus-visible:outline-2 focus-visible:outline-(--primary) focus-visible:outline-offset-1 text-muted-foreground"
                />
              }
              data-testid="ms-crumb-worlds"
              onClick={() => onNavigate("library")}
              aria-label="Open Worlds"
            >
              Worlds
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator className="text-muted-foreground" />
          <BreadcrumbItem className="min-w-0">
            <BreadcrumbPage
              role={undefined}
              aria-current={undefined}
              aria-disabled={undefined}
              className="block max-w-56 truncate"
            >
              {world.name || world.worldCode || world.id}
            </BreadcrumbPage>
          </BreadcrumbItem>
        </WorkbenchBreadcrumb>
      }
      actions={
        <div className="flex shrink-0 items-center gap-2">
          {shared ? (
            <Button onClick={onDuplicate}>Duplicate</Button>
          ) : (
            <Button onClick={() => onNavigate("edit")}>Edit world</Button>
          )}
        </div>
      }
    />
  );
  const leftRail = (
    <WorkbenchLeftRail ariaLabel="World detail sections" dataTestId="workbench-rail">
      <nav aria-label="World detail sections" className="flex w-full flex-col items-center gap-2">
        <TabsList
          aria-label="World detail sections"
          variant="line"
          width="full"
          className="data-[orientation=vertical]:h-auto flex w-full flex-col items-stretch gap-0.5 rounded-none border-0 bg-transparent p-0"
        >
          {SECTIONS.map(({ id, label, icon: Icon }) => (
            <TabsTab
              key={id}
              value={id}
              aria-label={label}
              data-testid={`world-detail-section-${id}`}
              className="relative h-auto min-h-[58px] w-full flex-none flex-col gap-0.5 rounded-none px-0.5 py-1.5 text-xs"
            >
              <Icon aria-hidden="true" weight={section === id ? "fill" : "regular"} className="size-5" />
              <span>{label}</span>
            </TabsTab>
          ))}
        </TabsList>
      </nav>
    </WorkbenchLeftRail>
  );
  const viewportToolbar = (
    <div className="flex items-center gap-2 p-3">
      <Toolbar aria-label="World display layers">
        <ToolbarGroup aria-label="World layer">
          <ToolbarButton
            type="button"
            isActivated={layer === "visual"}
            aria-pressed={layer === "visual"}
            onClick={() => setLayer("visual")}
          >
            Visual
          </ToolbarButton>
          <ToolbarButton
            type="button"
            isActivated={layer === "collision"}
            aria-pressed={layer === "collision"}
            onClick={() => setLayer("collision")}
            data-testid="world-collision-tab"
          >
            {`Collision (${(world.metrics?.collisionTriangles ?? 0).toLocaleString()} layers)`}
          </ToolbarButton>
        </ToolbarGroup>
      </Toolbar>
    </div>
  );
  const viewport = (
    <section
      className="relative flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-canvas"
      aria-label={`${world.name} World viewport`}
    >
      <div className="relative min-h-0 flex-1">
        <WorldEditorViewport
          world={world}
          params={revision.params}
          mode="detail"
          fillViewport
          collision={layer === "collision"}
        />
      </div>
    </section>
  );
  const inspector = (
    <WorldDetailInspector
      world={world}
      section={section}
      scale={revision.params.scale}
      spawn={revision.params.spawnM}
      scaledBbox={scaledBbox}
      location={location}
      localPath={localPath}
      syncLabel={syncLabel}
      shared={shared}
      busy={busy}
      persist={persist}
      onNavigate={onNavigate}
      onOpenRevision={onOpenRevision}
      onDuplicate={onDuplicate}
      onSync={() => setSyncOpen(true)}
      onExportModel={() => void exportModel()}
      onExportSdf={exportSdf}
    />
  );
  const statusBar = (
    <WorldWorkbenchStatusBar
      panelOpen={inspectorOpen}
      onTogglePanel={() => setInspectorOpen((open) => !open)}
      gestureHint={layer === "collision" ? "Collision preview" : "Visual preview"}
    />
  );
  return (
    <>
      <Tabs
        value={section}
        orientation="vertical"
        onValueChange={(value) => setSection(value as WorldDetailSection)}
        className="h-full min-h-0 bg-canvas text-foreground"
      >
        <WorkbenchShell
          topNavigation={topNavigation}
          leftRail={leftRail}
          viewportToolbar={viewportToolbar}
          viewport={viewport}
          inspector={inspector}
          statusBar={statusBar}
          inspectorOpen={inspectorOpen}
          inspectorWidth={inspectorWidth}
          onInspectorWidthChange={setInspectorWidth}
          inspectorWidthLimits={{ min: 320, max: 520 }}
          inspectorAriaLabel="World inspector"
          className="h-full min-h-0 bg-canvas text-foreground"
        />
      </Tabs>
      <WorldSyncDialog
        open={syncOpen}
        world={world}
        worlds={worlds}
        persist={persist}
        onClose={() => setSyncOpen(false)}
      />
    </>
  );
}
