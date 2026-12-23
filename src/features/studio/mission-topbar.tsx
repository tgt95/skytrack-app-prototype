import { memo } from "react";
import { DotsThreeIcon, FloppyDiskIcon, PencilSimpleIcon } from "@phosphor-icons/react";
import { Button } from "skytrack-ui/button";
import { Menu, MenuItem, MenuPopup, MenuPortal, MenuPositioner, MenuTrigger } from "skytrack-ui/menu";
import { BreadcrumbItem, BreadcrumbPage, BreadcrumbSeparator } from "skytrack-ui/breadcrumb";
import { TabsList, TabsTab } from "skytrack-ui/tabs";
import type { LibraryEntry } from "@/features/library/library-types";
import { SkyTooltip } from "@/ui/components/sky-tooltip";
import {
  WorkbenchBreadcrumb,
  WorkbenchTopBar,
  type WorkbenchTopBarAccount,
  type WorkbenchRightPaneControl,
} from "@/ui/layout/workbench-chrome";
import {
  WORKBENCH_CRUMB_BTN_CLASS,
  WORKBENCH_CRUMB_DIM_CLASS,
  WorkbenchCrumbDimLink,
  WorkbenchCrumbHomeButton,
} from "@/ui/layout/workbench-crumb";
import skytrackLogo from "@/assets/skytrack-logo.svg";
import partnershipSymbol from "@/assets/logoipsum-395-symbol.svg?raw";
import { DEV_SCENARIO_IDS, useDevScenarioEnabled } from "@/shared/dev-scenario-state";

export interface MissionTopbarProps {
  missionName: string;
  libraryEntry: LibraryEntry | null;
  dirty: boolean;
  reportSubpageOpen: boolean;
  account?: WorkbenchTopBarAccount;
  rightPane?: WorkbenchRightPaneControl;
  onBackToLibrary: () => void;
  onOpenCrumbProject: () => void;
  onOpenCrumbMission: () => void;
  onOpenEdit: () => void;
  onSaveLocal: () => void;
}

function MissionTopbarImpl({
  missionName,
  libraryEntry,
  dirty,
  reportSubpageOpen,
  account,
  rightPane,
  onBackToLibrary,
  onOpenCrumbProject,
  onOpenCrumbMission,
  onOpenEdit,
  onSaveLocal,
}: MissionTopbarProps) {
  const isPartnershipBrandingEnabled = useDevScenarioEnabled(DEV_SCENARIO_IDS.partnershipBranding);

  return (
    <WorkbenchTopBar
      className="[@media_(max-width:_61.25rem)]:flex-wrap flex-[0_0_auto]"
      dataTestId="ms-top"
      account={account}
      rightPane={rightPane}
      breadcrumb={
        <WorkbenchBreadcrumb className="flex-[1_1_auto]">
          <BreadcrumbItem className="shrink-0">
            <SkyTooltip>
              <WorkbenchCrumbHomeButton
                dataTestId="ms-crumb-home"
                onClick={onBackToLibrary}
                ariaLabel="Back to library home"
                title="Back to library home"
                logo={
                  isPartnershipBrandingEnabled ? (
                    <span
                      className="inline-flex h-6 w-6 items-center [&_svg]:block [&_svg]:h-6 [&_svg]:w-6"
                      aria-hidden="true"
                      data-testid="ms-crumb-partnership-symbol"
                      dangerouslySetInnerHTML={{ __html: partnershipSymbol }}
                    />
                  ) : (
                    <img
                      src={skytrackLogo}
                      alt=""
                      aria-hidden="true"
                      className=" flex-[0_0_auto] block w-6 h-6"
                      data-testid="ms-crumb-logo"
                    />
                  )
                }
              />
            </SkyTooltip>
          </BreadcrumbItem>
          <BreadcrumbSeparator className="ms-crumb-separator text-muted-foreground" />
          {reportSubpageOpen ? (
            <>
              <BreadcrumbItem className="shrink-0">
                <Menu>
                  <MenuTrigger
                    aria-label="Show parent routes"
                    data-testid="ms-crumb-more"
                    render={
                      <button
                        type="button"
                        className={`${WORKBENCH_CRUMB_BTN_CLASS} inline-flex items-center justify-center text-inherit`}
                      />
                    }
                  >
                    <DotsThreeIcon aria-hidden="true" />
                  </MenuTrigger>
                  <MenuPortal>
                    <MenuPositioner side="bottom" align="start" sideOffset={4}>
                      <MenuPopup aria-label="Parent routes">
                        <MenuItem onClick={onOpenCrumbProject}>{libraryEntry?.project ?? "Project"}</MenuItem>
                        <MenuItem onClick={onOpenCrumbMission}>{libraryEntry?.mission ?? missionName}</MenuItem>
                      </MenuPopup>
                    </MenuPositioner>
                  </MenuPortal>
                </Menu>
              </BreadcrumbItem>
              <BreadcrumbSeparator className="ms-crumb-separator text-muted-foreground" />
              <BreadcrumbItem>
                <WorkbenchCrumbDimLink
                  dataTestId="ms-crumb-reports"
                  onClick={() => window.dispatchEvent(new Event("ms:back-to-mission-reports"))}
                >
                  Mission Reports
                </WorkbenchCrumbDimLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator className="ms-crumb-separator text-muted-foreground" />
              <BreadcrumbItem className="min-w-0">
                <BreadcrumbPage className="overflow-hidden text-ellipsis whitespace-nowrap max-w-80 [@media_(max-width:_73.75rem)]:max-w-45">
                  Mission Insights
                </BreadcrumbPage>
              </BreadcrumbItem>
            </>
          ) : libraryEntry ? (
            <>
              <BreadcrumbItem className="min-w-0">
                <WorkbenchCrumbDimLink
                  dataTestId="ms-crumb-project"
                  onClick={onOpenCrumbProject}
                  ariaLabel={`Open project ${libraryEntry.project} with its missions`}
                  title={`Open project ${libraryEntry.project} with its missions`}
                >
                  {libraryEntry.project}
                </WorkbenchCrumbDimLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator className="ms-crumb-separator text-muted-foreground" />
              <BreadcrumbItem className="min-w-0">
                <BreadcrumbPage className="overflow-hidden text-ellipsis whitespace-nowrap max-w-80 [@media_(max-width:_73.75rem)]:max-w-45">
                  {libraryEntry.mission}
                </BreadcrumbPage>
              </BreadcrumbItem>
            </>
          ) : (
            <>
              <BreadcrumbItem>
                <span className={WORKBENCH_CRUMB_DIM_CLASS}>Missions</span>
              </BreadcrumbItem>
              <BreadcrumbSeparator className="ms-crumb-separator text-muted-foreground" />
              <BreadcrumbItem className="min-w-0">
                <BreadcrumbPage className="overflow-hidden text-ellipsis whitespace-nowrap max-w-80 [@media_(max-width:_73.75rem)]:max-w-45">
                  {missionName}
                </BreadcrumbPage>
              </BreadcrumbItem>
            </>
          )}
        </WorkbenchBreadcrumb>
      }
      actions={
        <>
          {reportSubpageOpen ? (
            <TabsList
              aria-label="Mission report views"
              data-testid="ms-report-view-nav"
              variant="filled"
              showIndicator={false}
              className="shrink-0"
            >
              <TabsTab value="insights" data-testid="ms-report-view-insights">
                Insights
              </TabsTab>
              <TabsTab
                value="post-flight"
                disabled
                aria-describedby="ms-pfa-unavailable"
                title="Post Flight is not available in this Mission Studio preview."
                data-testid="ms-report-view-post-flight"
              >
                Post Flight
              </TabsTab>
            </TabsList>
          ) : null}
          {!reportSubpageOpen ? (
            <div className=" flex items-center gap-1.5 flex-[0_0_auto]" data-testid="ms-top-actions">
              <Button variant="outline" onClick={onOpenEdit}>
                <PencilSimpleIcon aria-hidden="true" /> Edit
              </Button>
              <Button onClick={onSaveLocal} disabled={!dirty} aria-label="Save local state (Ctrl+S)">
                <FloppyDiskIcon aria-hidden="true" /> Save
              </Button>
            </div>
          ) : null}
        </>
      }
    />
  );
}

export const MissionTopbar = memo(MissionTopbarImpl);
