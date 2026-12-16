import { ArrowUUpLeftIcon, ArrowUUpRightIcon } from "@phosphor-icons/react";
import skytrackLogo from "@/assets/skytrack-logo.svg";
import { Button } from "skytrack-ui/button";
import { BreadcrumbItem, BreadcrumbLink, BreadcrumbPage, BreadcrumbSeparator } from "skytrack-ui/breadcrumb";
import { Toolbar, ToolbarButton, ToolbarGroup } from "skytrack-ui/toolbar";
import { WorkbenchBreadcrumb, WorkbenchTopBar } from "@/ui/layout/workbench-chrome";
import type { WorkspaceWorldRecord } from "@/features/library/database/workspace-resources-store";
import { ShareWorldButton } from "./share-world-button";

export function WorldCalibrationTopNavigation({
  world,
  dirty,
  saving,
  canUndo,
  canRedo,
  persist,
  onBackToWorlds,
  onExportModel,
  onExportSdf,
  onSync,
  onUndo,
  onRedo,
}: {
  world: WorkspaceWorldRecord;
  dirty: boolean;
  saving: boolean;
  canUndo: boolean;
  canRedo: boolean;
  persist: (world: WorkspaceWorldRecord) => boolean;
  onBackToWorlds: () => void;
  onExportModel: () => void;
  onExportSdf: () => void;
  onSync: () => void;
  onUndo: () => void;
  onRedo: () => void;
}) {
  return (
    <WorkbenchTopBar
      breadcrumb={
        <WorkbenchBreadcrumb className="flex-[1_1_auto]" listClassName="items-center">
          <BreadcrumbItem className="shrink-0">
            <BreadcrumbLink
              render={
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  className="size-6 items-center justify-center rounded-(--radius) bg-transparent p-0 text-inherit"
                />
              }
              onClick={onBackToWorlds}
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
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="items-center rounded-(--radius) bg-transparent text-[0.8125rem] text-muted-foreground"
                />
              }
              onClick={onBackToWorlds}
              aria-label="Open Worlds"
            >
              Worlds
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator className="text-muted-foreground" />
          <BreadcrumbItem className="min-w-0">
            <BreadcrumbPage className="block max-w-56 truncate text-[0.8125rem]">
              {world.worldCode ?? world.id}
            </BreadcrumbPage>
          </BreadcrumbItem>
        </WorkbenchBreadcrumb>
      }
      actions={
        <div className="flex shrink-0 items-center gap-2">
          <Button variant="outline" size="sm" disabled={saving} onClick={onExportModel}>
            Export (.GLB)
          </Button>
          <Button variant="outline" size="sm" onClick={onExportSdf}>
            Export SDF
          </Button>
          <ShareWorldButton world={world} persist={persist} disabled={dirty} />
          {world.syncStatus !== "synced" ? (
            <Button size="sm" disabled={dirty} onClick={onSync}>
              Sync
            </Button>
          ) : null}
          <Toolbar aria-label="Revision history actions" className="bg-transparent">
            <ToolbarGroup>
              <ToolbarButton
                type="button"
                size="icon"
                aria-label="Undo"
                title="Undo"
                disabled={!canUndo}
                onClick={onUndo}
              >
                <ArrowUUpLeftIcon aria-hidden="true" />
              </ToolbarButton>
              <ToolbarButton
                type="button"
                size="icon"
                aria-label="Redo"
                title="Redo"
                disabled={!canRedo}
                onClick={onRedo}
              >
                <ArrowUUpRightIcon aria-hidden="true" />
              </ToolbarButton>
            </ToolbarGroup>
          </Toolbar>
        </div>
      }
    />
  );
}
