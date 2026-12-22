import { ArrowLeftIcon } from "@phosphor-icons/react";
import { Badge } from "skytrack-ui/badge";
import { LibraryEmptyStateThumbnail } from "@/ui/components/library-empty-state-thumbnail";
import {
  ContentCardGrid,
  ContentEmptyState,
  ContentPageHeader,
  ContentPageLayout,
} from "@/ui/layout/content-page-layout";
import { LibraryCardFrame } from "@/features/library/cards/library-presentation.tsx";
import { LibraryCardThumbnail, LibraryCardThumbnailArtwork } from "@/ui/components/library-card-thumbnail";
import { missionFooter, missionThumbnail } from "@/features/library/cards/mission-card-content";
import { CompactTimestamp } from "@/features/library/cards/compact-timestamp.tsx";
import { AvatarLabel } from "@/ui/components/avatar-label";
import { SkyTooltip } from "@/ui/components/sky-tooltip";
import { getNameInitials } from "@/shared/name-initials";
import { DEFAULT_ACCOUNT_AVATAR, DEFAULT_ACCOUNT_NAME, getAccountAttributionLabel } from "@/shared/account-identity";
import { resolvePublicAssetUrl } from "@/shared/public-asset-url";
import { Avatar, AvatarFallback, AvatarImage } from "skytrack-ui/avatar";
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
    <ContentPageLayout
      titleId="ms-lib-shared-title"
      header={
        <ContentPageHeader
          title="Shared accounts"
          titleId="ms-lib-shared-title"
          context={
            <div className="min-w-0 bg-card px-6 pt-5" data-testid="ms-lib-page-header-context">
              <button
                type="button"
                className="ms-lib-back inline-flex items-center gap-1.5 mb-0 py-1 px-0 [border:0] bg-transparent text-muted-foreground text-[0.8125rem] cursor-pointer hover:text-(--primary) focus-visible:outline-2 focus-visible:outline-(--sidebar-ring) focus-visible:outline-offset-1"
                onClick={onBack}
              >
                <ArrowLeftIcon aria-hidden="true" /> Back
              </button>
            </div>
          }
          description={
            <p className="ms-lib-sub mt-1 mx-0 mb-0 text-sm text-muted-foreground">
              {missionName} · {projectName}
            </p>
          }
        />
      }
    >
      <ul className=" [list-style:none] m-0 p-0 flex flex-col gap-2 max-w-130" data-testid="ms-lib-sharelist">
        <li
          className=" flex items-center gap-2.5 border border-border rounded-(--radius) bg-card py-2.5 px-3"
          data-testid="ms-lib-share-row"
        >
          <Avatar size="xs" aria-hidden="true">
            <AvatarImage src={resolvePublicAssetUrl(DEFAULT_ACCOUNT_AVATAR)} alt="" />
            <AvatarFallback>TT</AvatarFallback>
          </Avatar>
          <span className="flex flex-col gap-0.5">
            <span className="text-sm font-medium leading-[1.4]">
              {getAccountAttributionLabel(DEFAULT_ACCOUNT_NAME)}
            </span>
            <span className="text-sm text-muted-foreground">Workspace owner</span>
          </span>
        </li>
      </ul>
    </ContentPageLayout>
  );
}

export function SharedProjectPage({ project }: { project: SharedProjectFixture }) {
  return (
    <ContentPageLayout
      titleId="ms-lib-shared-project-title"
      header={
        <ContentPageHeader
          title={project.name}
          titleId="ms-lib-shared-project-title"
          description={
            <p className="ms-lib-sub mt-1 mx-0 mb-0 text-sm text-muted-foreground">
              Owned by {getAccountAttributionLabel(project.owner)} · {project.workspace} · {project.sharedAgo}
            </p>
          }
          actions={
            <div className="inline-flex items-center justify-end gap-2 shrink-0">
              <Badge className="rounded-(--radius)" count="View only" />
            </div>
          }
        />
      }
    >
      <ContentCardGrid ariaLabel={`Missions in ${project.name}`}>
        {project.missions.map((mission) => (
          <LibraryCardFrame
            key={mission.id}
            label={mission.name}
            className="cursor-pointer hover:border-primary focus-visible:outline-2 focus-visible:outline-sidebar-ring focus-visible:outline-offset-1 [&.is-readonly]:cursor-default is-readonly"
            actions={[]}
            thumbnail={
              <LibraryCardThumbnail fallbackArtworkKind="mission" aria-hidden="true">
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
            titleAside={<Badge className="rounded-(--radius)" count="View only" />}
            footerClassName="ms-lib-card-footer mt-auto flex items-center justify-between gap-2 pt-1"
            footer={missionFooter(project.owner, mission.updatedAt, project.ownerAvatar)}
          />
        ))}
      </ContentCardGrid>
    </ContentPageLayout>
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
    <ContentPageLayout
      titleId="ms-lib-sharedme-title"
      header={<ContentPageHeader title="Shared with me" titleId="ms-lib-sharedme-title" />}
    >
      {projects.length === 0 ? (
        <ContentEmptyState
          media={<LibraryEmptyStateThumbnail kind="folder" />}
          title="No projects shared with you yet"
          description="Projects shared with you will appear here."
        />
      ) : (
        <ContentCardGrid ariaLabel="Projects shared with me">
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
                    <LibraryCardThumbnailArtwork kind="folder" className="h-full aspect-auto" />
                  </LibraryCardThumbnail>
                }
                title={project.name}
                titleAside={<Badge className="rounded-(--radius)" count="View only" />}
                metadata={
                  <SkyTooltip content={`Mission count: ${project.missions.length}`}>
                    <span>
                      {project.missions.length} mission{project.missions.length === 1 ? "" : "s"}
                    </span>
                  </SkyTooltip>
                }
                footerClassName="ms-lib-card-footer mt-auto flex items-center justify-between gap-2 pt-1"
                footer={
                  <>
                    <AvatarLabel
                      label={getAccountAttributionLabel(project.owner)}
                      imageSrc={project.ownerAvatar}
                      initials={project.ownerInitials?.slice(0, 1) || getNameInitials(project.owner, 1)}
                      testId="ms-lib-shared-owner"
                      avatarClassName="size-6 shrink-0"
                      avatarWrapper={(avatar) => (
                        <SkyTooltip content={`${getAccountAttributionLabel(project.owner)} from ${project.workspace}`}>
                          <span
                            role="img"
                            aria-label={`${getAccountAttributionLabel(project.owner)} from ${project.workspace}`}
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
        </ContentCardGrid>
      )}
    </ContentPageLayout>
  );
}
