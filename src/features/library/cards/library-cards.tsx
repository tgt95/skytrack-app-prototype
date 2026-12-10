import { Avatar, AvatarFallback, AvatarImage } from "skytrack-ui/avatar";
import { Badge } from "skytrack-ui/badge";
import {
  LibraryCardFrame,
  type LibraryCardAction,
} from "./library-presentation.tsx";
import { getTemplateThumbnail } from "./template-thumbnails.ts";
import {
  LibraryCardThumbnail,
  LibraryCardThumbnailArtwork,
} from "@/ui/components/library-card-thumbnail";
import { SkyTooltip } from "@/ui/components/sky-tooltip";
import skytrackLogo from "@/assets/skytrack-logo.svg";
import type {
  LibProject,
  LibTemplate,
} from "@/features/library/database/store";
import { SHARED_PROJECTS } from "@/features/library/workspace/workspace-data.ts";
import { getNameInitials } from "@/shared/name-initials";
import { CompactTimestamp } from "./compact-timestamp.tsx";

export {
  MissionCard,
  RecentMissionCard,
  SharedMissionCard,
  type SharedMission,
} from "./mission-cards.tsx";
export function ProjectCard({
  project,
  actions,
  onOpen,
}: {
  project: LibProject;
  actions: LibraryCardAction[];
  onOpen: () => void;
}) {
  return (
    <LibraryCardFrame
      key={project.id}
      label={project.name}
      testId={`ms-lib-project-${project.id}`}
      actions={actions}
      onOpen={onOpen}
    >
      <LibraryCardThumbnail
        as="button"
        fallbackArtworkKind="folder"
        type="button"
        data-testid={`ms-lib-project-${project.id}-open`}
        aria-label={`Open ${project.name}`}
        onClick={onOpen}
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
      <div className="ms-lib-card-body flex flex-col gap-1 p-3">
        <span className="text-sm font-medium">{project.name}</span>
        <span className="text-sm text-muted-foreground">
          {project.missions.length} mission
          {project.missions.length === 1 ? "" : "s"}
        </span>
      </div>
    </LibraryCardFrame>
  );
}

export function TemplateCard({
  template,
  testId,
  onOpen,
  hideMeta = false,
}: {
  template: LibTemplate;
  testId: string;
  onOpen: () => void;
  hideMeta?: boolean;
}) {
  const thumbnail = getTemplateThumbnail(template.id);
  return (
    <LibraryCardFrame
      key={template.id}
      label={template.title}
      testId={testId}
      actions={[
        { id: "open", label: "Open", group: "primary", onSelect: onOpen },
      ]}
      onOpen={onOpen}
    >
      <LibraryCardThumbnail
        as="button"
        fallbackArtworkKind="mission"
        type="button"
        data-testid={`${testId}-open`}
        aria-label={`Open ${template.title}`}
        onClick={onOpen}
      >
        {thumbnail ? (
          <img
            src={thumbnail}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 block size-full object-cover rounded-(--radius)"
          />
        ) : (
          <LibraryCardThumbnailArtwork
            kind="mission"
            className="h-full aspect-auto"
          />
        )}
      </LibraryCardThumbnail>
      <span className="ms-lib-card-body flex flex-col gap-1 p-3">
        <span className="text-sm font-medium">{template.title}</span>
        <span className="text-sm text-muted-foreground leading-[1.5]">
          {template.desc}
        </span>
        {hideMeta ? null : <TemplateAttribution byline={template.byline} />}
      </span>
    </LibraryCardFrame>
  );
}

export function TemplateAttribution({ byline }: { byline: string }) {
  const author = byline.replace(/^By\s+/iu, "").trim();
  const isSkyTrack = author === "SkyTrack Team" || author === "SkyTrack";
  const label = isSkyTrack ? "SkyTrack" : author;
  const initial = label.trim().split(/\s+/u)[0]?.[0]?.toUpperCase() ?? "?";

  return (
    <span className="inline-flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
      <Avatar aria-hidden="true" className="size-6">
        {isSkyTrack ? (
          <AvatarImage src={skytrackLogo} alt="" />
        ) : (
          <AvatarFallback className="text-[0.625rem] font-bold">
            {initial}
          </AvatarFallback>
        )}
      </Avatar>
      <span className="truncate">{label}</span>
    </span>
  );
}

export type SharedProject = (typeof SHARED_PROJECTS)[number];

export function SharedProjectCard({
  project,
  onOpen,
}: {
  project: SharedProject;
  onOpen: () => void;
}) {
  return (
    <LibraryCardFrame
      key={project.id}
      label={project.name}
      testId={`ms-lib-shared-project-${project.id}`}
      actions={[
        { id: "open", label: "Open", group: "primary", onSelect: onOpen },
      ]}
      onOpen={onOpen}
    >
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
      <div className="ms-lib-card-body flex flex-col gap-1 p-3 flex-1 justify-between">
        <div className="flex flex-col gap-2">
          <div className="flex items-start justify-between gap-2">
            <span className="text-sm font-medium">{project.name}</span>
            <Badge className="rounded-(--radius)" count="View only" />
          </div>
          <span className="text-sm text-muted-foreground">
            {project.missions.length} mission
            {project.missions.length === 1 ? "" : "s"}
          </span>
        </div>
        <div className="mt-auto flex items-center justify-between gap-2 pt-3">
          <span
            className="inline-flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground"
            data-testid="ms-lib-shared-owner"
          >
            <SkyTooltip>
              <span
                role="img"
                aria-label={`${project.owner} from ${project.workspace}`}
                title={`${project.owner} from ${project.workspace}`}
                tabIndex={0}
                className="inline-flex shrink-0"
              >
                <Avatar aria-hidden="true" className="size-6 shrink-0">
                  <AvatarFallback>
                    {project.ownerInitials?.slice(0, 1) ||
                      getNameInitials(project.owner, 1)}
                  </AvatarFallback>
                </Avatar>
              </span>
            </SkyTooltip>
            <span className="truncate">{project.owner}</span>
          </span>
          <CompactTimestamp updatedAt={project.sharedAt} />
        </div>
      </div>
    </LibraryCardFrame>
  );
}
