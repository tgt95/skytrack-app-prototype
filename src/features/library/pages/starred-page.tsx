import { Fragment, useMemo, useState } from "react";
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

type MissionEntry = {
  projectId: string;
  project: string;
  mission: LibMission;
  workspaceId: string;
  workspaceName: string;
};

export default function StarredPage({
  missions,
  renderMission,
}: {
  missions: MissionEntry[];
  renderMission: (entry: MissionEntry, testId: string) => React.ReactNode;
}) {
  const [query, setQuery] = useState("");
  const [workspaceFilter, setWorkspaceFilter] = useState<string[]>([]);
  const workspaceOptions = useMemo(
    () =>
      WORKSPACES.filter((workspace) =>
        missions.some((entry) => entry.workspaceId === workspace.id),
      ).map((workspace) => ({ value: workspace.id, label: workspace.name })),
    [missions],
  );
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
          className="sticky top-0 z-20 ms-lib-page-header flex flex-col gap-2 px-6 pb-4 pt-5"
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
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-y border-border bg-muted/30 px-6 py-4 -mx-6">
        <Search
          className="w-full max-w-[280px]"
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
          size="sm"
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
            <LibraryEmptyStateThumbnail kind="mission" />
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
          {filteredMissions.map((entry) => (
            <Fragment key={`mission-${entry.mission.id}`}>
              <div className="flex flex-col gap-2">
                <p className="text-xs text-muted-foreground">
                  {entry.workspaceName}
                </p>
                {renderMission(entry, `ms-lib-starred-${entry.mission.id}`)}
              </div>
            </Fragment>
          ))}
        </div>
      )}
    </LibraryPageLayout>
  );
}
