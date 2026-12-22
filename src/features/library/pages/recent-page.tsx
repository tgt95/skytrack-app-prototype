import { useMemo, useState } from "react";
import { CaretDownIcon } from "@phosphor-icons/react";
import { Button } from "skytrack-ui/button";
import { Badge } from "skytrack-ui/badge";
import { FilterButton } from "skytrack-ui/filter-button";
import {
  ContentCardGrid,
  ContentEmptyState,
  ContentPageHeader,
  ContentPageLayout,
} from "@/ui/layout/content-page-layout";
import { LibraryEmptyStateThumbnail } from "@/ui/components/library-empty-state-thumbnail";
import { LibraryCardFrame } from "@/features/library/cards/library-presentation.tsx";
import type { LibraryCardActionHandlers } from "@/features/library/cards/library-card-actions";
import { getMissionCardActions } from "@/features/library/cards/library-card-actions";
import {
  missionFooter,
  missionMetadata,
  missionProjectCrumb,
  missionThumbnail,
} from "@/features/library/cards/mission-card-content";
import { resolveMissionWorldAssetId } from "@/features/library/cards/mission-world-asset";
import { LibraryCardThumbnail } from "@/ui/components/library-card-thumbnail";
import type { WorkspaceWorldRecord } from "@/features/library/database/workspace-resources-store";
import type { LibMission } from "@/features/library/database/store";
import { WORKSPACES } from "@/features/library/workspace/workspace-data";
import { DEV_SCENARIO_IDS, useDevRouteScenarioEnabled, useDevScenarioEnabled } from "@/shared/dev-scenario-state";

type MissionEntry = {
  projectId: string;
  project: string;
  mission: LibMission;
  workspaceId: string;
  workspaceName: string;
};

const NO_MATCHING_USER_FILTER = "__dev-no-matching-user__";

export default function RecentPage({
  missions,
  cardHandlers,
  currentUserName,
  worlds,
}: {
  missions: MissionEntry[];
  cardHandlers: LibraryCardActionHandlers;
  currentUserName: string;
  worlds: WorkspaceWorldRecord[];
}) {
  const libraryEmptyStateEnabled = useDevScenarioEnabled(DEV_SCENARIO_IDS.libraryEmptyState);
  const routeNoFilterResultsScenario = useDevRouteScenarioEnabled(DEV_SCENARIO_IDS.recentNoFilterResults);
  const noFilterResultsScenario = libraryEmptyStateEnabled && routeNoFilterResultsScenario;
  const [workspaceFilter, setWorkspaceFilter] = useState<string[]>([]);
  const [userFilter, setUserFilter] = useState<string[]>([]);
  const workspaceOptions = useMemo(
    () =>
      WORKSPACES.map((workspace) => ({
        value: workspace.id,
        label: workspace.name,
      })),
    [],
  );
  const userOptions = useMemo(
    () =>
      Array.from(new Set(missions.flatMap((entry) => entry.mission.sharedWith ?? [])))
        .sort((a, b) => a.localeCompare(b))
        .map((user) => ({ value: user, label: user })),
    [missions],
  );
  const effectiveUserOptions = noFilterResultsScenario
    ? [...userOptions, { value: NO_MATCHING_USER_FILTER, label: "No matching user" }]
    : userOptions;
  const effectiveUserFilter = noFilterResultsScenario ? [NO_MATCHING_USER_FILTER] : userFilter;
  const filteredMissions = useMemo(
    () =>
      missions.filter(
        (entry) =>
          (workspaceFilter.length === 0 || workspaceFilter.includes(entry.workspaceId)) &&
          (effectiveUserFilter.length === 0 ||
            effectiveUserFilter.some((user) => entry.mission.sharedWith?.includes(user))),
      ),
    [effectiveUserFilter, missions, workspaceFilter],
  );
  const visibleMissions = filteredMissions;

  return (
    <ContentPageLayout
      titleId="ms-lib-recent-page-title"
      header={<ContentPageHeader title="Recent" titleId="ms-lib-recent-page-title" />}
    >
      <div className="mb-4 flex flex-wrap items-center justify-end gap-2" data-testid="ms-lib-recent-filters">
        <FilterButton
          title="Filter by workspace"
          value={workspaceFilter}
          onValueChange={setWorkspaceFilter}
          options={workspaceOptions}
          size="sm"
        >
          Workspace
          {workspaceFilter.length > 0 && <Badge count={workspaceFilter.length} status="processing" size="sm" />}
          <CaretDownIcon aria-hidden="true" className="size-3.5" />
        </FilterButton>
        {effectiveUserOptions.length > 0 ? (
          <FilterButton
            title="Filter by users"
            value={effectiveUserFilter}
            onValueChange={setUserFilter}
            options={effectiveUserOptions}
            disabled={noFilterResultsScenario}
            size="sm"
          >
            Users
            {effectiveUserFilter.length > 0 && (
              <Badge count={effectiveUserFilter.length} status="processing" size="sm" />
            )}
            <CaretDownIcon aria-hidden="true" className="size-3.5" />
          </FilterButton>
        ) : (
          <Button size="sm" variant="outline" disabled>
            Users <CaretDownIcon aria-hidden="true" className="size-3.5" />
          </Button>
        )}
      </div>
      {missions.length === 0 ? (
        <ContentEmptyState
          media={<LibraryEmptyStateThumbnail kind="mission" />}
          title="No recent missions"
          description="Missions in your workspaces will appear here."
        />
      ) : visibleMissions.length === 0 ? (
        <ContentEmptyState
          media={<LibraryEmptyStateThumbnail kind="mission" />}
          title="No missions match these filters"
          description={
            noFilterResultsScenario
              ? "No recent missions match the selected workspace or user filters."
              : "Clear filters to see all recent missions."
          }
          action={
            !noFilterResultsScenario ? (
              <Button
                variant="outline"
                onClick={() => {
                  setWorkspaceFilter([]);
                  setUserFilter([]);
                }}
              >
                Clear filters
              </Button>
            ) : null
          }
        />
      ) : (
        <>
          <div className="sr-only" role="status" aria-live="polite">
            Showing {visibleMissions.length} of {missions.length} recent missions
          </div>
          <ContentCardGrid ariaLabel="Recent missions">
            {visibleMissions.map((entry) => {
              const mission = entry.mission;
              const testId = `ms-lib-recent-page-${mission.id}`;
              const onOpen = () => cardHandlers.openMission(entry.projectId, entry.project, mission.id);
              const worldAssetId = resolveMissionWorldAssetId(mission, worlds);
              const crumb = missionProjectCrumb(entry, cardHandlers.switchWorkspace, () =>
                cardHandlers.openProject(entry.projectId),
              );
              return (
                <LibraryCardFrame
                  key={mission.id}
                  label={mission.name}
                  testId={testId}
                  actions={getMissionCardActions(entry.projectId, entry.project, mission, cardHandlers)}
                  starred={mission.starred}
                  onToggleStar={
                    mission.viewOnly ? undefined : () => cardHandlers.toggleStar(entry.projectId, mission.id)
                  }
                  onOpen={onOpen}
                  thumbnail={
                    <LibraryCardThumbnail
                      as="button"
                      fallbackArtworkKind="mission"
                      type="button"
                      data-testid={`${testId}-open`}
                      aria-label={`Open ${mission.name}`}
                      onClick={onOpen}
                    >
                      {missionThumbnail(mission, worldAssetId)}
                      {mission.worldType === "2D" ? (
                        <Badge
                          count="2D"
                          variant="outline"
                          data-testid="ms-lib-card-world-type"
                          className="inline-flex absolute top-1 left-1 rounded-(--radius)"
                        />
                      ) : null}
                    </LibraryCardThumbnail>
                  }
                  titleBefore={crumb}
                  title={mission.name}
                  titleAside={mission.viewOnly ? <Badge className="rounded-(--radius)" count="View only" /> : null}
                  metadata={missionMetadata(mission)}
                  footerClassName="ms-lib-card-footer mt-auto flex items-center justify-between gap-2 pt-1"
                  footer={missionFooter(currentUserName, mission.updatedAt, undefined, currentUserName)}
                />
              );
            })}
          </ContentCardGrid>
        </>
      )}
    </ContentPageLayout>
  );
}
