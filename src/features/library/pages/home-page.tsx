import { Fragment, useState } from "react";
import {
  CaretRightIcon,
  FolderOpenIcon,
  PlusIcon,
} from "@phosphor-icons/react";
import { Button } from "skytrack-ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyMedia,
  EmptyTitle,
} from "skytrack-ui/empty";
import { PageHeader } from "skytrack-ui/page-header";
import { LibraryPageLayout } from "@/features/library/cards/library-presentation.tsx";
import { LibraryEmptyThumbnail } from "@/features/library/cards/library-empty-thumbnail";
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
  renderRecent,
  renderTemplate,
  onViewAll,
  onOpenTemplate,
  onCreateMission,
  currentUserName,
}: {
  missions: MissionEntry[];
  templates: LibTemplate[];
  renderRecent: (entry: MissionEntry, testId: string) => React.ReactNode;
  renderTemplate: (
    template: LibTemplate,
    testId: string,
    onOpen: () => void,
    hideMeta: boolean,
  ) => React.ReactNode;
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
          className="sticky top-0 z-20 ms-lib-page-header flex flex-col gap-2 px-6 pb-4 pt-5 is-plain"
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
          <Empty className="rounded-(--radius) border border-border bg-card">
            <EmptyMedia className="w-full max-w-[400px] bg-transparent p-0">
              <LibraryEmptyThumbnail
                kind="mission"
                transparentBackground
              />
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
            {missions.slice(0, 5).map((entry) => (
              <Fragment key={entry.mission.id}>
                {renderRecent(entry, `ms-lib-recent-${entry.mission.id}`)}
              </Fragment>
            ))}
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
          <Empty className="rounded-(--radius) border border-border bg-card">
            <EmptyMedia icon={FolderOpenIcon} />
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
            {templates.slice(0, 6).map((template) => (
              <Fragment key={template.id}>
                {renderTemplate(
                  template,
                  `ms-lib-template-${template.id}`,
                  () => onOpenTemplate(template.id),
                  true,
                )}
              </Fragment>
            ))}
          </div>
        )}
      </section>
    </LibraryPageLayout>
  );
}
