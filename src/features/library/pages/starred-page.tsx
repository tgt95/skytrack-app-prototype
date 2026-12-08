import { Fragment } from "react";
import {
  Empty,
  EmptyDescription,
  EmptyMedia,
  EmptyTitle,
} from "skytrack-ui/empty";
import { PageHeader } from "skytrack-ui/page-header";
import { LibraryEmptyThumbnail } from "@/features/library/cards/library-empty-thumbnail";
import { LibraryPageLayout } from "@/features/library/cards/library-presentation.tsx";
import type { LibMission } from "@/features/library/database/store";
import type { LibProject } from "@/features/library/database/store";
import {
  DEFAULT_WORKSPACE_ID,
  getWorkspace,
} from "@/features/library/workspace/workspace-data.ts";

type MissionEntry = {
  projectId: string;
  project: string;
  mission: LibMission;
  workspaceName?: string;
};

export default function StarredPage({
  missions,
  projects,
  renderProject,
  renderMission,
}: {
  missions: MissionEntry[];
  projects: LibProject[];
  renderProject: (project: LibProject) => React.ReactNode;
  renderMission: (entry: MissionEntry, testId: string) => React.ReactNode;
}) {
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
      {missions.length + projects.length === 0 ? (
        <Empty>
          <EmptyMedia className="w-full max-w-[400px] bg-transparent p-0">
            <LibraryEmptyThumbnail
              kind="starred-folder"
              transparentBackground
            />
          </EmptyMedia>
          <EmptyTitle
            data-testid="ms-lib-empty-title"
            role="heading"
            aria-level={2}
          >
            No starred items yet
          </EmptyTitle>
          <EmptyDescription>
            Star a project or mission to keep it close at hand.
          </EmptyDescription>
        </Empty>
      ) : (
        <div
          className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5"
          aria-label="Starred items"
        >
          {projects.map((project) => (
            <Fragment key={`project-${project.id}`}>
              <div className="flex flex-col gap-2">
                <p className="text-xs text-muted-foreground">
                  {
                    getWorkspace(project.workspaceId ?? DEFAULT_WORKSPACE_ID)
                      .name
                  }
                </p>
                {renderProject(project)}
              </div>
            </Fragment>
          ))}
          {missions.map((entry) => (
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
