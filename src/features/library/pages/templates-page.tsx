import { Button } from "skytrack-ui/button";
import {
  ContentCardGrid,
  ContentEmptyState,
  ContentPageHeader,
  ContentPageLayout,
} from "@/ui/layout/content-page-layout";
import { LibraryResourceToolbar } from "@/features/library/cards/library-resource-toolbar";
import { LibraryEmptyStateThumbnail } from "@/ui/components/library-empty-state-thumbnail";
import { LibraryCardThumbnail, LibraryCardThumbnailArtwork } from "@/ui/components/library-card-thumbnail";
import { SkyTooltip } from "@/ui/components/sky-tooltip";
import { getTemplateThumbnail } from "@/features/library/cards/template-thumbnails.ts";
import { LibraryCardFrame } from "@/features/library/cards/library-presentation.tsx";
import { TemplateAttribution } from "@/features/library/cards/template-attribution";
import type { LibTemplate } from "@/features/library/database/store";
import { DEV_SCENARIO_IDS, useDevRouteScenarioEnabled, useDevScenarioEnabled } from "@/shared/dev-scenario-state";

export default function TemplatesPage({
  activeTemplate,
  templates,
  query,
  debouncedQuery,
  onQueryChange,
  onUseTemplate,
  onOpenTemplate,
}: {
  activeTemplate: LibTemplate | null;
  templates: LibTemplate[];
  query: string;
  debouncedQuery: string;
  onQueryChange: (query: string) => void;
  onUseTemplate: (template: LibTemplate) => void;
  onOpenTemplate: (id: string) => void;
}) {
  const libraryEmptyStateEnabled = useDevScenarioEnabled(DEV_SCENARIO_IDS.libraryEmptyState);
  const routeNoSearchResultsScenario = useDevRouteScenarioEnabled(DEV_SCENARIO_IDS.templatesNoSearchResults);
  const noSearchResultsScenario = libraryEmptyStateEnabled && routeNoSearchResultsScenario;
  const effectiveQuery = noSearchResultsScenario ? "No matching templates" : query;
  const effectiveDebouncedQuery = noSearchResultsScenario ? effectiveQuery : debouncedQuery;
  const visibleTemplates = noSearchResultsScenario ? [] : templates;

  if (activeTemplate)
    return (
      <ContentPageLayout
        titleId="ms-lib-template-title"
        header={
          <ContentPageHeader
            title={activeTemplate.title}
            titleId="ms-lib-template-title"
            description={
              <p className="ms-lib-sub mt-1 mx-0 mb-0 text-sm text-muted-foreground">{activeTemplate.byline}</p>
            }
            actions={
              <div className="inline-flex items-center justify-end gap-2 shrink-0">
                <Button size="default" variant="default" onClick={() => onUseTemplate(activeTemplate)}>
                  Use template
                </Button>
              </div>
            }
          />
        }
      >
        <div
          className=" grid grid-cols-[minmax(17.5rem,30rem)_minmax(0,1fr)] gap-5 [align-items:start] [@media_(max-width:_61.25rem)]:grid-cols-[1fr]"
          data-testid="ms-lib-detail"
        >
          <LibraryCardThumbnail
            className="border border-border rounded-(--radius)"
            fallbackArtworkKind="mission"
            aria-hidden="true"
          >
            <img
              src={getTemplateThumbnail(activeTemplate.thumbnail)}
              alt=""
              className="absolute inset-0 block size-full object-cover rounded-(--radius)"
            />
          </LibraryCardThumbnail>
          <div className=" flex flex-col gap-2 min-w-0" data-testid="ms-lib-detail-body">
            <p className=" m-0 text-[0.8125rem] leading-[1.6]" data-testid="ms-lib-desc">
              {activeTemplate.desc}
            </p>
          </div>
        </div>
      </ContentPageLayout>
    );

  return (
    <ContentPageLayout
      titleId="ms-lib-templates-page-title"
      header={
        <ContentPageHeader
          variant="tabs"
          className="border-b-0 bg-card"
          title="Mission templates"
          titleId="ms-lib-templates-page-title"
          description={<p className="mt-1 mx-0 text-sm text-muted-foreground">Learn SkyTrack with Mission templates</p>}
          actions={
            <div className="inline-flex items-center justify-end gap-2 shrink-0">
              <LibraryResourceToolbar
                search={{
                  value: effectiveQuery,
                  onValueChange: onQueryChange,
                  onClear: () => onQueryChange(""),
                  readOnly: noSearchResultsScenario,
                  placeholder: "Search",
                  "aria-label": "Search",
                  className: "w-full min-w-0 max-w-120",
                  "data-testid": "ms-lib-search",
                }}
              />
            </div>
          }
        />
      }
    >
      {effectiveDebouncedQuery.trim() ? (
        <p className="ms-lib-sub mt-1 mx-0 mb-0 text-sm text-muted-foreground">
          {visibleTemplates.length} result
          {visibleTemplates.length === 1 ? "" : "s"} for &ldquo;
          {effectiveDebouncedQuery.trim()}&rdquo;
        </p>
      ) : null}
      {visibleTemplates.length === 0 ? (
        <ContentEmptyState
          media={<LibraryEmptyStateThumbnail kind="folder" />}
          title="No templates found"
          description={<>No templates match "{effectiveDebouncedQuery.trim()}".</>}
        />
      ) : (
        <ContentCardGrid ariaLabel="Mission templates">
          {visibleTemplates.map((template) => {
            const testId = `ms-lib-template-${template.id}`;
            const onOpen = () => onOpenTemplate(template.id);
            const thumbnail = getTemplateThumbnail(template.thumbnail);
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
                      <LibraryCardThumbnailArtwork kind="mission" className="h-full aspect-auto" />
                    )}
                  </LibraryCardThumbnail>
                }
                title={template.title}
                titleAfter={
                  <SkyTooltip content={`Description: ${template.desc}`}>
                    <span className="text-muted-foreground">{template.desc}</span>
                  </SkyTooltip>
                }
                metadataClassName="ms-lib-card-metadata text-sm text-muted-foreground leading-[1.5]"
                footer={<TemplateAttribution byline={template.byline} />}
              />
            );
          })}
        </ContentCardGrid>
      )}
    </ContentPageLayout>
  );
}
