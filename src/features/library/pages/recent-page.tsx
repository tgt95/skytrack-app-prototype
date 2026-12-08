import { Fragment, useMemo, useState } from "react";
import { CaretDownIcon } from "@phosphor-icons/react";
import { Button } from "skytrack-ui/button";
import { Badge } from "skytrack-ui/badge";
import {
  Empty,
  EmptyDescription,
  EmptyMedia,
  EmptyTitle,
} from "skytrack-ui/empty";
import { FilterButton } from "skytrack-ui/filter-button";
import { PageHeader } from "skytrack-ui/page-header";
import { LibraryPageLayout } from "@/features/library/cards/library-presentation.tsx";
import { LibraryEmptyThumbnail } from "@/features/library/cards/library-empty-thumbnail";
import type { LibMission } from "@/features/library/database/store";
import { WORKSPACES } from "@/features/library/workspace/workspace-data";

type MissionEntry = {
  projectId: string;
  project: string;
  mission: LibMission;
  workspaceId: string;
  workspaceName: string;
};

export default function RecentPage({
  missions,
  renderMission,
}: {
  missions: MissionEntry[];
  renderMission: (entry: MissionEntry, testId: string) => React.ReactNode;
}) {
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
      Array.from(
        new Set(missions.flatMap((entry) => entry.mission.sharedWith ?? [])),
      )
        .sort((a, b) => a.localeCompare(b))
        .map((user) => ({ value: user, label: user })),
    [missions],
  );
  const filteredMissions = useMemo(
    () =>
      missions.filter(
        (entry) =>
          (workspaceFilter.length === 0 ||
            workspaceFilter.includes(entry.workspaceId)) &&
          (userFilter.length === 0 ||
            userFilter.some((user) =>
              entry.mission.sharedWith?.includes(user),
            )),
      ),
    [missions, userFilter, workspaceFilter],
  );

  return (
    <LibraryPageLayout
      titleId="ms-lib-recent-page-title"
      header={
        <PageHeader
          className="sticky top-0 z-20 ms-lib-page-header flex flex-col gap-2 px-6 pb-4 pt-5"
          data-testid="ms-lib-page-header-row"
          title={
            <span
              id="ms-lib-recent-page-title"
              data-testid="ms-lib-page-header-copy"
            >
              Recent
            </span>
          }
        />
      }
    >
      <div
        className="mb-4 flex flex-wrap items-center justify-end gap-2"
        data-testid="ms-lib-recent-filters"
      >
        <FilterButton
          title="Filter by workspace"
          value={workspaceFilter}
          onValueChange={setWorkspaceFilter}
          options={workspaceOptions}
          size="sm"
        >
          Workspace
          {workspaceFilter.length > 0 && (
            <Badge
              count={workspaceFilter.length}
              status="processing"
              size="sm"
            />
          )}
          <CaretDownIcon aria-hidden="true" className="size-3.5" />
        </FilterButton>
        {userOptions.length > 0 ? (
          <FilterButton
            title="Filter by users"
            value={userFilter}
            onValueChange={setUserFilter}
            options={userOptions}
            size="sm"
          >
            Users
            {userFilter.length > 0 && (
              <Badge count={userFilter.length} status="processing" size="sm" />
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
        <Empty>
          <EmptyMedia className="w-full max-w-[400px] bg-transparent p-0">
            <LibraryEmptyThumbnail
              kind="mission"
              transparentBackground
            />
          </EmptyMedia>
          <EmptyTitle
            data-testid="ms-lib-empty-title"
            role="heading"
            aria-level={2}
          >
            No recent missions
          </EmptyTitle>
          <EmptyDescription>
            Missions in your workspaces will appear here.
          </EmptyDescription>
        </Empty>
      ) : filteredMissions.length === 0 ? (
        <Empty>
          <EmptyMedia className="w-full max-w-[400px] bg-transparent p-0">
            <LibraryEmptyThumbnail kind="mission" transparentBackground />
          </EmptyMedia>
          <EmptyTitle role="heading" aria-level={2}>
            No missions match these filters
          </EmptyTitle>
          <EmptyDescription>
            Clear filters to see all recent missions.
          </EmptyDescription>
          <Button
            variant="outline"
            onClick={() => {
              setWorkspaceFilter([]);
              setUserFilter([]);
            }}
          >
            Clear filters
          </Button>
        </Empty>
      ) : (
        <>
          <div className="sr-only" role="status" aria-live="polite">
            Showing {filteredMissions.length} of {missions.length} recent
            missions
          </div>
          <div
            className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5"
            aria-label="Recent missions"
          >
            {filteredMissions.map((entry) => (
              <Fragment key={entry.mission.id}>
                {renderMission(entry, `ms-lib-recent-page-${entry.mission.id}`)}
              </Fragment>
            ))}
          </div>
        </>
      )}
    </LibraryPageLayout>
  );
}
