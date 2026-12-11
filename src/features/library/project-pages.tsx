import {
  FolderOpenIcon,
  DotsThreeVerticalIcon,
  PlusIcon,
} from "@phosphor-icons/react";
import {
  Empty,
  EmptyDescription,
  EmptyMedia,
  EmptyTitle,
} from "skytrack-ui/empty";
import { Button } from "skytrack-ui/button";
import { PageHeader } from "skytrack-ui/page-header";
import {
  Menu,
  MenuItem,
  MenuPopup,
  MenuPortal,
  MenuPositioner,
  MenuTrigger,
} from "skytrack-ui/menu";
import { SkyTooltip } from "@/ui/components/sky-tooltip";
import { LibraryEmptyStateThumbnail } from "@/ui/components/library-empty-state-thumbnail";
import {
  LibraryCardFrame,
  LibraryPageLayout,
} from "./cards/library-presentation.tsx";
import {
  getMissionCardActions,
  getProjectCardActions,
  type LibraryCardActionHandlers as CardActionHandlers,
} from "./cards/library-card-actions";
import {
  missionFooter,
  missionMetadata,
  missionThumbnail,
} from "./cards/mission-card-content";
import {
  LibraryCardThumbnail,
  LibraryCardThumbnailArtwork,
} from "@/ui/components/library-card-thumbnail";
import { Badge } from "skytrack-ui/badge";
import type { LibProject } from "./database/store";
import type { WorkspaceWorldRecord } from "./database/workspace-resources-store";
import { resolveMissionWorldAssetId } from "./cards/mission-world-asset";

export function ProjectsPage({
  workspaceName,
  projects,
  cardHandlers,
  onCreateProject,
}: {
  workspaceName: string;
  projects: LibProject[];
  cardHandlers: CardActionHandlers;
  onCreateProject: () => void;
}) {
  return (
    <LibraryPageLayout
      titleId="ms-lib-projects-title"
      header={
        <PageHeader
          className="sticky top-0 z-20 ms-lib-page-header flex flex-col gap-2 p-6"
          data-testid="ms-lib-page-header-row"
          title={
            <span
              id="ms-lib-projects-title"
              data-testid="ms-lib-page-header-copy"
            >
              Projects
            </span>
          }
          toolbar={
            <div
              className="inline-flex items-center justify-end gap-2 shrink-0"
              data-testid="ms-lib-page-header-actions"
            >
              <Button
                size="default"
                variant="default"
                onClick={onCreateProject}
              >
                <PlusIcon aria-hidden="true" /> New Project
              </Button>
            </div>
          }
        />
      }
    >
      {projects.length === 0 ? (
        <Empty
          className="min-h-[60vh]"
          aria-label={`${workspaceName} Projects`}
        >
          <EmptyMedia className="w-full max-w-[400px] bg-transparent p-0">
            <LibraryEmptyStateThumbnail kind="projects-folder" />
          </EmptyMedia>
          <EmptyTitle role="heading" aria-level={2}>
            No projects yet
          </EmptyTitle>
          <EmptyDescription>
            Create a project to manage your missions.
          </EmptyDescription>
        </Empty>
      ) : (
        <div
          className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5"
          aria-label={`${workspaceName} Projects`}
        >
          {projects.map((project) => (
            <LibraryCardFrame
              key={project.id}
              label={project.name}
              testId={`ms-lib-project-${project.id}`}
              actions={getProjectCardActions(project, cardHandlers)}
              onOpen={() => cardHandlers.openProject(project.id)}
              thumbnail={
                <LibraryCardThumbnail
                  as="button"
                  fallbackArtworkKind="folder"
                  type="button"
                  data-testid={`ms-lib-project-${project.id}-open`}
                  aria-label={`Open ${project.name}`}
                  onClick={() => cardHandlers.openProject(project.id)}
                >
                  <span
                    className="pointer-events-none absolute inset-0 block"
                    aria-hidden="true"
                    data-testid="ms-lib-project-thumbnail-art"
                  >
                    <LibraryCardThumbnailArtwork
                      kind="folder"
                      className="h-full aspect-auto"
                    />
                  </span>
                </LibraryCardThumbnail>
              }
              title={project.name}
              titleSize="base"
              titleAfter={
                <span className="text-sm text-muted-foreground">
                  {project.missions.length} mission
                  {project.missions.length === 1 ? "" : "s"}
                </span>
              }
            />
          ))}
        </div>
      )}
    </LibraryPageLayout>
  );
}

export function ProjectDetailPage({
  project,
  onCreateMission,
  onRenameProject,
  onDeleteProject,
  cardHandlers,
  currentUserName,
  worlds,
}: {
  project: LibProject;
  onCreateMission: (projectId: string) => void;
  onRenameProject: (project: LibProject) => void;
  onDeleteProject: (project: LibProject) => void;
  cardHandlers: CardActionHandlers;
  currentUserName: string;
  worlds: WorkspaceWorldRecord[];
}) {
  return (
    <LibraryPageLayout
      titleId="ms-lib-project-title"
      header={
        <PageHeader
          className="sticky top-0 z-20 ms-lib-page-header flex flex-col gap-2 p-6"
          data-testid="ms-lib-page-header-row"
          title={
            <span
              id="ms-lib-project-title"
              data-testid="ms-lib-page-header-copy"
            >
              {project.name}
            </span>
          }
          toolbar={
            <div
              className="inline-flex items-center justify-end gap-2 shrink-0"
              data-testid="ms-lib-page-header-actions"
            >
              <span className="inline-flex items-center gap-2 flex-[0_0_auto]">
                <Button
                  data-testid="ms-lib-new-mission"
                  onClick={() => onCreateMission(project.id)}
                >
                  <PlusIcon aria-hidden="true" /> New Mission
                </Button>
                <Menu>
                  <SkyTooltip>
                    <MenuTrigger
                      aria-label={`More actions for ${project.name}`}
                      render={<Button variant="outline" size="icon" />}
                    >
                      <DotsThreeVerticalIcon aria-hidden="true" />
                    </MenuTrigger>
                  </SkyTooltip>
                  <MenuPortal>
                    <MenuPositioner side="bottom" align="end" sideOffset={4}>
                      <MenuPopup aria-label={`Actions for ${project.name}`}>
                        <MenuItem onClick={() => onRenameProject(project)}>
                          Rename
                        </MenuItem>
                        <MenuItem onClick={() => onDeleteProject(project)}>
                          Delete
                        </MenuItem>
                      </MenuPopup>
                    </MenuPositioner>
                  </MenuPortal>
                </Menu>
              </span>
            </div>
          }
        />
      }
    >
      {project.missions.length === 0 ? (
        <Empty>
          <EmptyMedia icon={FolderOpenIcon} />
          <EmptyTitle aria-label="Create mission" role="heading" aria-level={2}>
            No data yet
          </EmptyTitle>
          <EmptyDescription>All missions will appear here.</EmptyDescription>
          <Button onClick={() => onCreateMission(project.id)}>
            <PlusIcon aria-hidden="true" /> New Mission
          </Button>
        </Empty>
      ) : (
        <div
          className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5"
          aria-label="Missions in this project"
        >
          {project.missions.map((mission) => {
            const onOpen = () =>
              cardHandlers.openMission(project.id, project.name, mission.id);
            const testId = `ms-lib-mission-${project.id}-${mission.id}`;
            const worldAssetId = resolveMissionWorldAssetId(mission, worlds);
            return (
              <LibraryCardFrame
                key={mission.id}
                label={mission.name}
                testId={testId}
                actions={getMissionCardActions(
                  project.id,
                  project.name,
                  mission,
                  cardHandlers,
                )}
                starred={mission.starred}
                onToggleStar={
                  mission.viewOnly
                    ? undefined
                    : () => cardHandlers.toggleStar(project.id, mission.id)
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
            );
          })}
        </div>
      )}
    </LibraryPageLayout>
  );
}
