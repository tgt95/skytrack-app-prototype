import { useState } from "react";
import { CaretRightIcon, PlusIcon } from "@phosphor-icons/react";
import { Button } from "skytrack-ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyMedia,
  EmptyTitle,
} from "skytrack-ui/empty";
import { PageHeader } from "skytrack-ui/page-header";
import { LibraryPageLayout } from "@/features/library/cards/library-presentation.tsx";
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
import {
  LibraryCardThumbnail,
  LibraryCardThumbnailArtwork,
} from "@/ui/components/library-card-thumbnail";
import { Badge } from "skytrack-ui/badge";
import { getTemplateThumbnail } from "@/features/library/cards/template-thumbnails.ts";
import type { WorkspaceWorldRecord } from "@/features/library/database/workspace-resources-store";
import type {
  LibMission,
  LibTemplate,
} from "@/features/library/database/store";

type MissionEntry = {
  projectId: string;
  project: string;
  mission: LibMission;
  workspaceId?: string;
  workspaceName?: string;
};

const HOME_GREETINGS = {
  morning: [
    "Good morning",
    "Morning, ready to plan?",
    "A fresh day, a fresh flight plan",
  ],
  noon: [
    "Hello, midday planner",
    "Ready for a midday mission?",
    "Hope your day is taking off",
  ],
  afternoon: [
    "Good afternoon",
    "Ready to chart the rest of your day?",
    "Your next mission starts here",
  ],
  evening: [
    "Good evening",
    "Settling in for an evening mission?",
    "A good evening to plan what’s next",
  ],
  lateNight: [
    "Up late planning?",
    "The night is yours to map out",
    "One last flight plan for today?",
  ],
} as const;

function getHomeGreeting(username: string) {
  const hour = new Date().getHours();
  const period =
    hour >= 5 && hour < 11
      ? "morning"
      : hour >= 11 && hour < 13
        ? "noon"
        : hour >= 13 && hour < 18
          ? "afternoon"
          : hour >= 18 && hour < 22
            ? "evening"
            : "lateNight";
  const greetings = HOME_GREETINGS[period];
  const greeting = greetings[Math.floor(Math.random() * greetings.length)];
  const firstName = username.trim().split(/\s+/)[0] || "there";
  const isQuestion = greeting.endsWith("?");
  const greetingText = isQuestion ? greeting.slice(0, -1) : greeting;

  return `${greetingText}, ${firstName}${isQuestion ? "?" : ""}`;
}

export function HomePage({
  missions,
  templates,
  cardHandlers,
  worlds,
  onViewAll,
  onOpenTemplate,
  onCreateMission,
  currentUserName,
}: {
  missions: MissionEntry[];
  templates: LibTemplate[];
  cardHandlers: LibraryCardActionHandlers;
  worlds: WorkspaceWorldRecord[];
  onViewAll: () => void;
  onOpenTemplate: (id: string) => void;
  onCreateMission: () => void;
  currentUserName: string;
}) {
  const [greeting] = useState(() => getHomeGreeting(currentUserName));

  return (
    <LibraryPageLayout
      titleId="ms-lib-home-title"
      header={
        <PageHeader
          className="sticky top-0 z-20 ms-lib-page-header flex flex-col gap-2 p-6"
          data-testid="ms-lib-page-header-row"
          title={
            <span id="ms-lib-home-title" data-testid="ms-lib-page-header-copy">
              {greeting}
            </span>
          }
          toolbar={
            <div className="inline-flex shrink-0 items-center justify-end gap-2">
              <Button onClick={onCreateMission}>
                <PlusIcon aria-hidden="true" /> New mission
              </Button>
            </div>
          }
        />
      }
    >
      <section aria-labelledby="ms-lib-recent-title" className="mb-8">
        <div className="ms-section-header flex items-start justify-between gap-3 mb-4">
          <div id="ms-lib-recent-title" className="h4">
            Recent missions
          </div>
        </div>
        {missions.length === 0 ? (
          <Empty>
            <EmptyMedia className="w-full max-w-[400px] bg-transparent p-0">
              <LibraryEmptyStateThumbnail kind="mission" />
            </EmptyMedia>
            <EmptyTitle role="heading" aria-level={2}>
              No recent missions
            </EmptyTitle>
            <EmptyDescription>
              Missions in your workspaces will appear here.
            </EmptyDescription>
          </Empty>
        ) : (
          <div
            className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5"
            role="list"
            aria-label="Recent missions"
          >
            {missions.slice(0, 5).map((entry) => {
              const mission = entry.mission;
              const testId = `ms-lib-recent-${mission.id}`;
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
                <LibraryCardFrame
                  key={mission.id}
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
              );
            })}
          </div>
        )}
      </section>
      <section aria-labelledby="ms-lib-templates-title">
        <div className="ms-section-header flex items-start justify-between gap-3 mb-4">
          <div id="ms-lib-templates-title" className="h4">
            Mission templates
          </div>
          {templates.length > 0 ? (
            <button
              type="button"
              className=" focus-visible:outline-2 focus-visible:outline-(--sidebar-ring) focus-visible:outline-offset-1 inline-flex items-center gap-1 [border:0] bg-transparent text-foreground text-[0.8125rem] font-semibold cursor-pointer p-1 [&:hover]:text-(--primary)"
              data-testid="ms-lib-view-all"
              onClick={onViewAll}
            >
              View all <CaretRightIcon aria-hidden="true" />
            </button>
          ) : null}
        </div>
        {templates.length === 0 ? (
          <Empty>
            <EmptyMedia className="w-full max-w-[400px] bg-transparent p-0">
              <LibraryEmptyStateThumbnail kind="mission" />
            </EmptyMedia>
            <EmptyTitle role="heading" aria-level={2}>
              No templates available
            </EmptyTitle>
            <EmptyDescription>
              Mission templates will appear here.
            </EmptyDescription>
          </Empty>
        ) : (
          <div
            className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5"
            role="list"
            aria-label="Mission templates preview"
          >
            {templates.slice(0, 6).map((template) => {
              const testId = `ms-lib-template-${template.id}`;
              const onOpen = () => onOpenTemplate(template.id);
              const thumbnail = getTemplateThumbnail(template.id);
              return (
                <LibraryCardFrame
                  key={template.id}
                  label={template.title}
                  testId={testId}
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
                  }
                  title={template.title}
                  titleAfter={
                    <span className="ms-lib-card-metadata text-sm text-muted-foreground leading-[1.5]">
                      {template.desc}
                    </span>
                  }
                />
              );
            })}
          </div>
        )}
      </section>
    </LibraryPageLayout>
  );
}
