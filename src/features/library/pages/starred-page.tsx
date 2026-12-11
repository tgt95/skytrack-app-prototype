import { useMemo, useState } from "react";
import { CaretDownIcon } from "@phosphor-icons/react";
import { Badge } from "skytrack-ui/badge";
import {
  Empty,
  EmptyDescription,
  EmptyMedia,
  EmptyTitle,
} from "skytrack-ui/empty";
import { PageHeader } from "skytrack-ui/page-header";
import { Search } from "skytrack-ui/search";
import { FilterButton } from "skytrack-ui/filter-button";
import { LibraryEmptyStateThumbnail } from "@/ui/components/library-empty-state-thumbnail";
import { LibraryPageLayout } from "@/features/library/cards/library-presentation.tsx";
import type { LibMission } from "@/features/library/database/store";
import { WORKSPACES } from "@/features/library/workspace/workspace-data.ts";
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

type MissionEntry = {
  projectId: string;
  project: string;
  mission: LibMission;
  workspaceId: string;
  workspaceName: string;
};

export default function StarredPage({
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
  const [query, setQuery] = useState("");
  const [workspaceFilter, setWorkspaceFilter] = useState<string[]>([]);
  const workspaceOptions = WORKSPACES.map((workspace) => ({
    value: workspace.id,
    label: workspace.name,
  }));
  const filteredMissions = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    return missions.filter(
      (entry) =>
        (!normalizedQuery ||
          entry.mission.name.toLocaleLowerCase().includes(normalizedQuery)) &&
        (workspaceFilter.length === 0 ||
          workspaceFilter.includes(entry.workspaceId)),
    );
  }, [missions, query, workspaceFilter]);

  return (
    <LibraryPageLayout
      titleId="ms-lib-starred-title"
      header={
        <PageHeader
          className="sticky top-0 z-20 ms-lib-page-header flex flex-col gap-2 p-6"
          data-testid="ms-lib-page-header-row"
          title={
            <span
              id="ms-lib-starred-title"
              data-testid="ms-lib-page-header-copy"
            >
              Starred
            </span>
          }
        />
      }
    >
      <div className="mb-4 flex flex-col justify-between gap-3 md:flex-row md:items-center">
        <Search
          className="w-full min-w-0 md:max-w-70"
          value={query}
          onValueChange={setQuery}
          placeholder="Search name"
          aria-label="Search starred missions by name"
        />
        <FilterButton
          title="Filter by workspace"
          value={workspaceFilter}
          onValueChange={setWorkspaceFilter}
          options={workspaceOptions}
          className="w-full md:w-auto"
        >
          Workspace
          {workspaceFilter.length > 0 ? (
            <Badge
              count={workspaceFilter.length}
              status="processing"
              size="sm"
            />
          ) : null}
          <CaretDownIcon aria-hidden="true" className="size-3.5" />
        </FilterButton>
      </div>
      {missions.length === 0 ? (
        <Empty>
          <EmptyMedia className="w-full max-w-[400px] bg-transparent p-0">
            <LibraryEmptyStateThumbnail kind="starred-folder" />
          </EmptyMedia>
          <EmptyTitle
            data-testid="ms-lib-empty-title"
            role="heading"
            aria-level={2}
          >
            No starred missions yet
          </EmptyTitle>
          <EmptyDescription>
            Star a mission to keep it close at hand.
          </EmptyDescription>
        </Empty>
      ) : filteredMissions.length === 0 ? (
        <Empty>
          <EmptyMedia className="w-full max-w-[400px] bg-transparent p-0">
            <LibraryEmptyStateThumbnail kind="mission" />
          </EmptyMedia>
          <EmptyTitle role="heading" aria-level={2}>
            No missions match these filters
          </EmptyTitle>
          <EmptyDescription>
            Clear the search or Workspace filter to see starred missions.
          </EmptyDescription>
        </Empty>
      ) : (
        <div
          className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5"
          role="list"
          aria-label="Starred missions"
        >
          {filteredMissions.map((entry) => {
            const mission = entry.mission;
            const testId = `ms-lib-starred-${mission.id}`;
            const onOpen = () =>
              cardHandlers.openMission(
                entry.projectId,
                entry.project,
                mission.id,
              );
            const worldAssetId = resolveMissionWorldAssetId(mission, worlds);
            const crumb = missionProjectCrumb(
              entry,
              cardHandlers.switchWorkspace,
              () => cardHandlers.openProject(entry.projectId),
            );
            return (
              <div key={`mission-${mission.id}`} role="listitem">
                <LibraryCardFrame
                  label={mission.name}
                  testId={testId}
                  actions={getMissionCardActions(
                    entry.projectId,
                    entry.project,
                    mission,
                    cardHandlers,
                  )}
                  starred={mission.starred}
                  onToggleStar={
                    mission.viewOnly
                      ? undefined
                      : () =>
                          cardHandlers.toggleStar(entry.projectId, mission.id)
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
                  titleAside={
                    mission.viewOnly ? (
                      <Badge className="rounded-(--radius)" count="View only" />
                    ) : null
                  }
                  metadata={missionMetadata(mission)}
                  footerClassName="ms-lib-card-footer mt-auto flex items-center justify-between gap-2 pt-1"
                  footer={missionFooter(currentUserName, mission.updatedAt)}
                />
              </div>
            );
          })}
        </div>
      )}
    </LibraryPageLayout>
  );
}
