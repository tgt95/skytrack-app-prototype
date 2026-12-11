import { ArrowLeftIcon } from "@phosphor-icons/react";
import { Badge } from "skytrack-ui/badge";
import {
  Empty,
  EmptyDescription,
  EmptyMedia,
  EmptyTitle,
} from "skytrack-ui/empty";
import { PageHeader } from "skytrack-ui/page-header";
import { LibraryEmptyStateThumbnail } from "@/ui/components/library-empty-state-thumbnail";
import { LibraryPageLayout } from "@/features/library/cards/library-presentation.tsx";
import { LibraryCardFrame } from "@/features/library/cards/library-presentation.tsx";
import {
  LibraryCardThumbnail,
  LibraryCardThumbnailArtwork,
} from "@/ui/components/library-card-thumbnail";
import {
  missionFooter,
  missionThumbnail,
} from "@/features/library/cards/mission-card-content";
import { CompactTimestamp } from "@/features/library/cards/compact-timestamp.tsx";
import { AvatarLabel } from "@/ui/components/avatar-label";
import { SkyTooltip } from "@/ui/components/sky-tooltip";
import { getNameInitials } from "@/shared/name-initials";
import type { LibraryCardActionHandlers } from "@/features/library/cards/library-card-actions";
import type { SharedProjectFixture } from "@/features/library/workspace/workspace-data";

export function SharedAccountsPage({
  missionName,
  projectName,
  onBack,
}: {
  missionName: string;
  projectName: string;
  onBack: () => void;
}) {
  return (
    <LibraryPageLayout
      titleId="ms-lib-shared-title"
      header={
        <div
          className="sticky top-0 z-20 border-b border-border bg-card"
          data-testid="ms-lib-page-header-row"
        >
          <div
            className="min-w-0 bg-card px-6 pt-5"
            data-testid="ms-lib-page-header-context"
          >
            <button
              type="button"
              className="ms-lib-back inline-flex items-center gap-1.5 mb-0 py-1 px-0 [border:0] bg-transparent text-muted-foreground text-[0.8125rem] cursor-pointer hover:text-(--primary) focus-visible:outline-2 focus-visible:outline-(--sidebar-ring) focus-visible:outline-offset-1"
              onClick={onBack}
            >
              <ArrowLeftIcon aria-hidden="true" /> Back
            </button>
          </div>
          <PageHeader
            className="ms-lib-page-header flex flex-col gap-2 px-6 pb-0 pt-0 border-b-0"
            title={
              <span
                id="ms-lib-shared-title"
                data-testid="ms-lib-page-header-copy"
              >
                Shared accounts
              </span>
            }
          />
          <div
            className="px-6 pb-4"
            data-testid="ms-lib-page-header-description"
          >
            <p className="ms-lib-sub mt-1 mx-0 mb-0 text-sm text-muted-foreground">
              {missionName} · {projectName}
            </p>
          </div>
        </div>
      }
    >
      <ul
        className=" [list-style:none] m-0 p-0 flex flex-col gap-2 max-w-130"
        data-testid="ms-lib-sharelist"
      >
        <li
          className=" flex items-center gap-2.5 border border-border rounded-(--radius) bg-card py-2.5 px-3"
          data-testid="ms-lib-share-row"
        >
          <span
            className="flex-[0_0_auto] inline-flex items-center justify-center w-5.5 h-5.5 rounded-full bg-(--accent) text-(--primary) text-[0.6875rem] font-bold"
            aria-hidden="true"
          >
            GT
          </span>
          <span className="flex flex-col gap-0.5">
            <span className="text-sm font-medium leading-[1.4]">
              Gia Tuấn Trinh&apos;s … (you)
            </span>
            <span className="text-sm text-muted-foreground">
              Workspace owner
            </span>
          </span>
        </li>
      </ul>
    </LibraryPageLayout>
  );
}

export function SharedProjectPage({
  project,
}: {
  project: SharedProjectFixture;
}) {
  return (
    <LibraryPageLayout
      titleId="ms-lib-shared-project-title"
      header={
        <div
          className="sticky top-0 z-20 border-b border-border bg-card"
          data-testid="ms-lib-page-header-row"
        >
          <PageHeader
            className="ms-lib-page-header flex flex-col gap-2 px-6 pb-0 pt-5 border-b-0"
            title={
              <span
                id="ms-lib-shared-project-title"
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
                <Badge className="rounded-(--radius)" count="View only" />
              </div>
            }
          />
          <div
            className="px-6 pb-4"
            data-testid="ms-lib-page-header-description"
          >
            <p className="ms-lib-sub mt-1 mx-0 mb-0 text-sm text-muted-foreground">
              Owned by {project.owner} · {project.workspace} ·{" "}
              {project.sharedAgo}
            </p>
          </div>
        </div>
      }
    >
      <div
        className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5"
        aria-label={`Missions in ${project.name}`}
      >
        {project.missions.map((mission) => (
          <LibraryCardFrame
            key={mission.id}
            label={mission.name}
            className="cursor-pointer hover:border-primary focus-visible:outline-2 focus-visible:outline-sidebar-ring focus-visible:outline-offset-1 [&.is-readonly]:cursor-default is-readonly"
            actions={[]}
            thumbnail={
              <LibraryCardThumbnail
                fallbackArtworkKind="mission"
                aria-hidden="true"
              >
                {missionThumbnail(mission)}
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
              <Badge className="rounded-(--radius)" count="View only" />
            }
            footerClassName="ms-lib-card-footer mt-auto flex items-center justify-between gap-2 pt-1"
            footer={missionFooter(project.owner, mission.updatedAt)}
          />
        ))}
      </div>
    </LibraryPageLayout>
  );
}

export function SharedWithMePage({
  projects,
  cardHandlers,
}: {
  projects: SharedProjectFixture[];
  cardHandlers: LibraryCardActionHandlers;
}) {
  return (
    <LibraryPageLayout
      titleId="ms-lib-sharedme-title"
      header={
        <PageHeader
          className="sticky top-0 z-20 ms-lib-page-header flex flex-col gap-2 px-6 pb-4 pt-5"
          data-testid="ms-lib-page-header-row"
          title={
            <span
              id="ms-lib-sharedme-title"
              data-testid="ms-lib-page-header-copy"
            >
              Shared with me
            </span>
          }
        />
      }
    >
      {projects.length === 0 ? (
        <Empty>
          <EmptyMedia className="w-full max-w-[400px] bg-transparent p-0">
            <LibraryEmptyStateThumbnail kind="folder" />
          </EmptyMedia>
          <EmptyTitle
            data-testid="ms-lib-empty-title"
            role="heading"
            aria-level={2}
          >
            No projects shared with you yet
          </EmptyTitle>
          <EmptyDescription>
            Projects shared with you will appear here.
          </EmptyDescription>
        </Empty>
      ) : (
        <div
          className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5"
          aria-label="Projects shared with me"
        >
          {projects.map((project) => {
            const onOpen = () => cardHandlers.openSharedProject(project.id);
            return (
              <LibraryCardFrame
                key={project.id}
                label={project.name}
                testId={`ms-lib-shared-project-${project.id}`}
                actions={[
                  {
                    id: "open",
                    label: "Open",
                    group: "primary",
                    onSelect: onOpen,
                  },
                ]}
                onOpen={onOpen}
                thumbnail={
                  <LibraryCardThumbnail
                    as="button"
                    fallbackArtworkKind="folder"
                    type="button"
                    data-testid={`ms-lib-shared-project-${project.id}-open`}
                    aria-label={`Open shared project ${project.name}`}
                    onClick={onOpen}
                  >
                    <LibraryCardThumbnailArtwork
                      kind="folder"
                      className="h-full aspect-auto"
                    />
                  </LibraryCardThumbnail>
                }
                title={project.name}
                titleAside={
                  <Badge className="rounded-(--radius)" count="View only" />
                }
                metadata={`${project.missions.length} mission${project.missions.length === 1 ? "" : "s"}`}
                footerClassName="ms-lib-card-footer mt-auto flex items-center justify-between gap-2 pt-1"
                footer={
                  <>
                    <AvatarLabel
                      label={project.owner}
                      initials={
                        project.ownerInitials?.slice(0, 1) ||
                        getNameInitials(project.owner, 1)
                      }
                      testId="ms-lib-shared-owner"
                      avatarClassName="size-6 shrink-0"
                      avatarWrapper={(avatar) => (
                        <SkyTooltip>
                          <span
                            role="img"
                            aria-label={`${project.owner} from ${project.workspace}`}
                            title={`${project.owner} from ${project.workspace}`}
                            tabIndex={0}
                            className="inline-flex shrink-0"
                          >
                            {avatar}
                          </span>
                        </SkyTooltip>
                      )}
                    />
                    <CompactTimestamp updatedAt={project.sharedAt} />
                  </>
                }
              />
            );
          })}
        </div>
      )}
    </LibraryPageLayout>
  );
}
