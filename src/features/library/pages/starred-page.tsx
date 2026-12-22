import { useMemo, useState } from "react";
import { CaretDownIcon } from "@phosphor-icons/react";
import { Badge } from "skytrack-ui/badge";
import { FilterButton } from "skytrack-ui/filter-button";
import { LibraryEmptyStateThumbnail } from "@/ui/components/library-empty-state-thumbnail";
import {
  ContentCardGrid,
  ContentEmptyState,
  ContentPageHeader,
  ContentPageLayout,
} from "@/ui/layout/content-page-layout";
import { LibraryResourceToolbar } from "@/features/library/cards/library-resource-toolbar";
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
        (!normalizedQuery || entry.mission.name.toLocaleLowerCase().includes(normalizedQuery)) &&
        (workspaceFilter.length === 0 || workspaceFilter.includes(entry.workspaceId)),
    );
  }, [missions, query, workspaceFilter]);

  return (
    <ContentPageLayout
      titleId="ms-lib-starred-title"
      header={<ContentPageHeader title="Starred" titleId="ms-lib-starred-title" />}
    >
      <LibraryResourceToolbar
        className="mb-4 flex-col justify-between md:flex-row md:items-center"
        search={{
          className: "w-full min-w-0 md:max-w-70",
          value: query,
          onValueChange: setQuery,
          placeholder: "Search name",
          "aria-label": "Search starred missions by name",
        }}
        filters={
          <FilterButton
            title="Filter by workspace"
            value={workspaceFilter}
            onValueChange={setWorkspaceFilter}
            options={workspaceOptions}
            className="w-full md:w-auto"
          >
            Workspace
            {workspaceFilter.length > 0 ? <Badge count={workspaceFilter.length} status="processing" size="sm" /> : null}
            <CaretDownIcon aria-hidden="true" className="size-3.5" />
          </FilterButton>
        }
      />
      {missions.length === 0 ? (
        <ContentEmptyState
          media={<LibraryEmptyStateThumbnail kind="starred-folder" />}
          title="No starred missions yet"
          description="Star a mission to keep it close at hand."
        />
      ) : filteredMissions.length === 0 ? (
        <ContentEmptyState
          media={<LibraryEmptyStateThumbnail kind="mission" />}
          title="No missions match these filters"
          description="Clear the search or Workspace filter to see starred missions."
        />
      ) : (
        <ContentCardGrid ariaLabel="Starred missions" role="list">
          {filteredMissions.map((entry) => {
            const mission = entry.mission;
            const testId = `ms-lib-starred-${mission.id}`;
            const onOpen = () => cardHandlers.openMission(entry.projectId, entry.project, mission.id);
            const worldAssetId = resolveMissionWorldAssetId(mission, worlds);
            const crumb = missionProjectCrumb(entry, cardHandlers.switchWorkspace, () =>
              cardHandlers.openProject(entry.projectId),
            );
            return (
              <div key={`mission-${mission.id}`} role="listitem">
                <LibraryCardFrame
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
              </div>
            );
          })}
        </ContentCardGrid>
      )}
    </ContentPageLayout>
  );
}
