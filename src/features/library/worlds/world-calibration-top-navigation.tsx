import { CloudArrowUpIcon, DotsThreeIcon, PencilSimpleIcon } from "@phosphor-icons/react";
import skytrackLogo from "@/assets/skytrack-logo.svg";
import { Button } from "skytrack-ui/button";
import { BreadcrumbItem, BreadcrumbPage, BreadcrumbSeparator } from "skytrack-ui/breadcrumb";
import {
  Menu,
  MenuItem,
  MenuPopup,
  MenuPortal,
  MenuPositioner,
  MenuTrigger,
  MenuSeparator,
  MenuSubmenuRoot,
  MenuSubmenuTrigger,
} from "skytrack-ui/menu";
import {
  WorkbenchBreadcrumb,
  WorkbenchTopBar,
  type WorkbenchTopBarAccount,
  type WorkbenchRightPaneControl,
} from "@/ui/layout/workbench-chrome";
import { WorkbenchCrumbDimLink, WorkbenchCrumbHomeButton } from "@/ui/layout/workbench-crumb";
import type { WorkspaceWorldRecord } from "@/features/library/database/workspace-resources-store";

export function WorldCalibrationTopNavigation({
  world,
  account,
  rightPane,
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
  rightPane?: WorkbenchRightPaneControl;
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
      rightPane={rightPane}
      breadcrumb={
        <WorkbenchBreadcrumb className="flex-[1_1_auto]" listClassName="items-center">
          <BreadcrumbItem className="shrink-0">
            <WorkbenchCrumbHomeButton
              dataTestId="ms-crumb-home"
              onClick={onBackToWorlds}
              ariaLabel="Back to Worlds"
              title="Back to Worlds"
              logo={<img src={skytrackLogo} alt="" aria-hidden="true" className="block size-6 shrink-0" />}
            />
          </BreadcrumbItem>
          <BreadcrumbSeparator className="text-muted-foreground" />
          <BreadcrumbItem className="shrink-0">
            <WorkbenchCrumbDimLink dataTestId="ms-crumb-worlds" onClick={onBackToWorlds} ariaLabel="Open Worlds">
              Worlds
            </WorkbenchCrumbDimLink>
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
              render={<Button type="button" variant="outline" size="icon" />}
            >
              <DotsThreeIcon aria-hidden="true" weight="bold" />
            </MenuTrigger>
            <MenuPortal>
              <MenuPositioner side="bottom" align="end" sideOffset={4}>
                <MenuPopup aria-label="World actions">
                  <MenuSubmenuRoot>
                    <MenuSubmenuTrigger
                      openOnHover
                      disabled={saving || reconstructionLocked}
                      data-testid="world-topbar-export"
                    >
                      Export
                    </MenuSubmenuTrigger>
                    <MenuPortal>
                      <MenuPositioner side="right" align="start" sideOffset={4}>
                        <MenuPopup aria-label="Export options">
                          <MenuItem disabled={saving || reconstructionLocked} onClick={onExportModel}>
                            Export GLB
                          </MenuItem>
                          <MenuItem disabled={saving || reconstructionLocked} onClick={onExportSdf}>
                            Export Gazebo SDF
                          </MenuItem>
                        </MenuPopup>
                      </MenuPositioner>
                    </MenuPortal>
                  </MenuSubmenuRoot>
                  <MenuSeparator />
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
