import { CloudArrowUpIcon, DotsThreeIcon, PencilSimpleIcon } from "@phosphor-icons/react";
import skytrackLogo from "@/assets/skytrack-logo.svg";
import { Button } from "skytrack-ui/button";
import { BreadcrumbItem, BreadcrumbLink, BreadcrumbPage, BreadcrumbSeparator } from "skytrack-ui/breadcrumb";
import { Menu, MenuItem, MenuPopup, MenuPortal, MenuPositioner, MenuTrigger } from "skytrack-ui/menu";
import { SplitButton, SplitButtonAction, SplitButtonTrigger } from "skytrack-ui/split-button";
import { WorkbenchBreadcrumb, WorkbenchTopBar, type WorkbenchTopBarAccount } from "@/ui/layout/workbench-chrome";
import type { WorkspaceWorldRecord } from "@/features/library/database/workspace-resources-store";

export function WorldCalibrationTopNavigation({
  world,
  account,
  dirty,
  saving,
  readOnly = false,
  reconstructionLocked = false,
  onBackToWorlds,
  onEditName,
  onDeleteWorld,
  onExportModel,
  onExportSdf,
  onSync,
}: {
  world: WorkspaceWorldRecord;
  account?: WorkbenchTopBarAccount;
  dirty: boolean;
  saving: boolean;
  readOnly?: boolean;
  reconstructionLocked?: boolean;
  onBackToWorlds: () => void;
  onEditName: () => void;
  onDeleteWorld: () => void;
  onExportModel: () => void;
  onExportSdf: () => void;
  onSync: () => void;
}) {
  return (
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
                <button
                  type="button"
                  className="ms-crumb-btn ms-crumb-dim bg-transparent [border:0] [font:inherit] cursor-pointer rounded-(--radius) hover:text-(--primary) focus-visible:outline-2 focus-visible:outline-(--primary) focus-visible:outline-offset-1 text-muted-foreground"
                />
              }
              data-testid="ms-crumb-worlds"
              onClick={onBackToWorlds}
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
          <SplitButton
            variant="outline"
            size="default"
            disabled={saving || reconstructionLocked}
            aria-label="Export world"
          >
            <SplitButtonAction disabled={saving || reconstructionLocked} onClick={onExportModel}>
              Export (.GLB)
            </SplitButtonAction>
            <Menu>
              <MenuTrigger render={<SplitButtonTrigger aria-label="Export options" />} />
              <MenuPortal>
                <MenuPositioner side="bottom" align="end" sideOffset={4}>
                  <MenuPopup>
                    <MenuItem onClick={onExportModel}>Export GLB</MenuItem>
                    <MenuItem onClick={onExportSdf}>Export Gazebo SDF</MenuItem>
                  </MenuPopup>
                </MenuPositioner>
              </MenuPortal>
            </Menu>
          </SplitButton>
          <Button
            variant="outline"
            disabled={readOnly}
            onClick={onEditName}
            aria-label="Rename World"
            title="Rename World"
            data-testid="world-topbar-edit"
          >
            <PencilSimpleIcon aria-hidden="true" /> Edit
          </Button>
          {world.syncStatus !== "synced" ? (
            <Button
              variant="outline"
              disabled={dirty || readOnly || reconstructionLocked}
              onClick={onSync}
              data-testid="world-topbar-sync"
            >
              <CloudArrowUpIcon aria-hidden="true" /> Sync to Workspace
            </Button>
          ) : null}
          <Menu>
            <MenuTrigger
              aria-label="More world actions"
              data-testid="world-topbar-more"
              render={<Button type="button" variant="outline" size="icon" disabled={readOnly} />}
            >
              <DotsThreeIcon aria-hidden="true" weight="bold" />
            </MenuTrigger>
            <MenuPortal>
              <MenuPositioner side="bottom" align="end" sideOffset={4}>
                <MenuPopup aria-label="World actions">
                  <MenuItem
                    variant="destructive"
                    disabled={readOnly}
                    data-testid="world-topbar-delete"
                    onClick={onDeleteWorld}
                  >
                    Delete World
                  </MenuItem>
                </MenuPopup>
              </MenuPositioner>
            </MenuPortal>
          </Menu>
        </div>
      }
    />
  );
}
