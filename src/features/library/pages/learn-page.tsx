import { ArrowSquareOutIcon, BookOpenIcon } from "@phosphor-icons/react";
import {
  ContentCardGrid,
  ContentEmptyState,
  ContentPageHeader,
  ContentPageLayout,
} from "@/ui/layout/content-page-layout";
import { LibraryCardFrame } from "@/features/library/cards/library-presentation.tsx";
import { SkyTooltip } from "@/ui/components/sky-tooltip";
import { LibraryEmptyStateThumbnail } from "@/ui/components/library-empty-state-thumbnail";
import { LibraryCardThumbnail } from "@/ui/components/library-card-thumbnail";
import { DEV_SCENARIO_IDS, useDevScenarioEnabled } from "@/shared/dev-scenario-state";

const LEARN_URL = "https://getskytrack.com/help/category/get-builders-insights";
const LEARN_FEATURED = {
  title: "Use simulation effectively when building autonomous missions",
  desc: "How simulation fits into a responsible mission-building workflow.",
  url: "https://getskytrack.com/en/resources/how-to-use-simulation-effectively-when-building-autonomous-missions-en-394",
};

export default function LearnPage() {
  const libraryEmptyStateEnabled = useDevScenarioEnabled(DEV_SCENARIO_IDS.libraryEmptyState);

  return (
    <ContentPageLayout
      titleId="ms-lib-learn-page-title"
      header={
        <ContentPageHeader
          title="Learn"
          titleId="ms-lib-learn-page-title"
          description={
            <p className="ms-lib-sub mt-1 mx-0 mb-0 text-sm text-muted-foreground">
              Guides from the SkyTrack help center open in a new tab.
            </p>
          }
        />
      }
    >
      {libraryEmptyStateEnabled ? (
        <ContentEmptyState
          media={<LibraryEmptyStateThumbnail kind="folder" />}
          title="No learning resources available"
          description="Learning resources will appear here."
        />
      ) : (
        <ContentCardGrid ariaLabel="Featured learning resources">
          <LibraryCardFrame
            label={LEARN_FEATURED.title}
            actions={[
              {
                id: "open",
                label: "Open",
                group: "primary",
                onSelect: () => window.open(LEARN_FEATURED.url, "_blank", "noopener,noreferrer"),
              },
            ]}
            thumbnail={
              <LibraryCardThumbnail className="text-(--primary)" fallbackArtworkKind="folder" aria-hidden="true">
                <BookOpenIcon className="w-11 h-11 opacity-[0.85]" />
              </LibraryCardThumbnail>
            }
            title={
              <a
                className="border-0 p-0 bg-transparent text-inherit [font:inherit] text-sm font-medium text-left cursor-pointer rounded-(--radius) hover:text-(--primary) focus-visible:outline-2 focus-visible:outline-(--primary) focus-visible:outline-offset-1"
                href={LEARN_FEATURED.url}
                target="_blank"
                rel="noreferrer"
              >
                {LEARN_FEATURED.title} <ArrowSquareOutIcon aria-hidden="true" className="w-3 h-3 align-[-1px]" />
              </a>
            }
            metadata={
              <SkyTooltip content={`Description: ${LEARN_FEATURED.desc}`}>
                <span>{LEARN_FEATURED.desc}</span>
              </SkyTooltip>
            }
            metadataClassName="ms-lib-card-metadata text-xs text-muted-foreground leading-[1.5]"
          />
          <LibraryCardFrame
            label="SkyTrack help center"
            actions={[
              {
                id: "open",
                label: "Open",
                group: "primary",
                onSelect: () => window.open(LEARN_URL, "_blank", "noopener,noreferrer"),
              },
            ]}
            thumbnail={
              <LibraryCardThumbnail className="text-(--primary)" fallbackArtworkKind="folder" aria-hidden="true">
                <BookOpenIcon className="w-11 h-11 opacity-[0.85]" />
              </LibraryCardThumbnail>
            }
            title={
              <a
                className="border-0 p-0 bg-transparent text-inherit [font:inherit] text-sm font-medium text-left cursor-pointer rounded-(--radius) hover:text-(--primary) focus-visible:outline-2 focus-visible:outline-(--primary) focus-visible:outline-offset-1"
                href={LEARN_URL}
                target="_blank"
                rel="noreferrer"
              >
                SkyTrack help center <ArrowSquareOutIcon aria-hidden="true" className="w-3 h-3 align-[-1px]" />
              </a>
            }
            metadata={
              <SkyTooltip content="Description: Browse guides for planning and flying missions.">
                <span>Browse guides for planning and flying missions.</span>
              </SkyTooltip>
            }
            metadataClassName="ms-lib-card-metadata text-xs text-muted-foreground leading-[1.5]"
          />
        </ContentCardGrid>
      )}
    </ContentPageLayout>
  );
}
