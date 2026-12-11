import { MagnifyingGlassIcon, XIcon } from "@phosphor-icons/react";
import { Button } from "skytrack-ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyMedia,
  EmptyTitle,
} from "skytrack-ui/empty";
import { Input } from "skytrack-ui/input";
import { PageHeader } from "skytrack-ui/page-header";
import { LibraryPageLayout } from "@/features/library/cards/library-presentation.tsx";
import { LibraryEmptyStateThumbnail } from "@/ui/components/library-empty-state-thumbnail";
import {
  LibraryCardThumbnail,
  LibraryCardThumbnailArtwork,
} from "@/ui/components/library-card-thumbnail";
import { getTemplateThumbnail } from "@/features/library/cards/template-thumbnails.ts";
import { LibraryCardFrame } from "@/features/library/cards/library-presentation.tsx";
import { TemplateAttribution } from "@/features/library/cards/template-attribution";
import type { LibTemplate } from "@/features/library/database/store";
import {
  DEV_SCENARIO_IDS,
  useDevRouteScenarioEnabled,
  useDevScenarioEnabled,
} from "@/shared/dev-scenario-state";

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
  const libraryEmptyStateEnabled = useDevScenarioEnabled(
    DEV_SCENARIO_IDS.libraryEmptyState,
  );
  const routeNoSearchResultsScenario = useDevRouteScenarioEnabled(
    DEV_SCENARIO_IDS.templatesNoSearchResults,
  );
  const noSearchResultsScenario =
    libraryEmptyStateEnabled && routeNoSearchResultsScenario;
  const effectiveQuery = noSearchResultsScenario
    ? "No matching templates"
    : query;
  const effectiveDebouncedQuery = noSearchResultsScenario
    ? effectiveQuery
    : debouncedQuery;
  const visibleTemplates = noSearchResultsScenario ? [] : templates;

  if (activeTemplate)
    return (
      <LibraryPageLayout
        titleId="ms-lib-template-title"
        header={
          <div
            className="sticky top-0 z-20 border-b border-border bg-card"
            data-testid="ms-lib-page-header-row"
          >
            <PageHeader
              className="ms-lib-page-header flex flex-col gap-2 px-6 pb-0 pt-5 border-b-0"
              title={
                <span
                  id="ms-lib-template-title"
                  data-testid="ms-lib-page-header-copy"
                >
                  {activeTemplate.title}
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
                    onClick={() => onUseTemplate(activeTemplate)}
                  >
                    Use template
                  </Button>
                </div>
              }
            />
            <div
              className="px-6 pb-4"
              data-testid="ms-lib-page-header-description"
            >
              <p className="ms-lib-sub mt-1 mx-0 mb-0 text-sm text-muted-foreground">
                {activeTemplate.byline} · full template content arrives with
                backend templates
              </p>
            </div>
          </div>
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
              src={getTemplateThumbnail(activeTemplate.id)}
              alt=""
              className="absolute inset-0 block size-full object-cover rounded-(--radius)"
            />
          </LibraryCardThumbnail>
          <div
            className=" flex flex-col gap-2 min-w-0"
            data-testid="ms-lib-detail-body"
          >
            <p
              className=" m-0 text-[0.8125rem] leading-[1.6]"
              data-testid="ms-lib-desc"
            >
              {activeTemplate.desc}
            </p>
          </div>
        </div>
      </LibraryPageLayout>
    );

  return (
    <LibraryPageLayout
      titleId="ms-lib-templates-page-title"
      header={
        <div
          className="sticky top-0 z-20 border-b border-border bg-card"
          data-testid="ms-lib-page-header-row"
        >
          <PageHeader
            className="ms-lib-page-header flex flex-col gap-2 px-6 pb-0 pt-5 border-b-0"
            title={
              <span
                id="ms-lib-templates-page-title"
                data-testid="ms-lib-page-header-copy"
              >
                Mission templates
              </span>
            }
            toolbar={
              <div
                className="inline-flex items-center justify-end gap-2 shrink-0"
                data-testid="ms-lib-page-header-actions"
              >
                <Input
                  startAdornment={<MagnifyingGlassIcon aria-hidden="true" />}
                  endAdornment={
                    <>
                      {effectiveQuery !== "" && !noSearchResultsScenario ? (
                        <Button
                          type="button"
                          size="icon-xs"
                          variant="ghost"
                          aria-label="Clear filter"
                          onClick={() => onQueryChange("")}
                        >
                          <XIcon aria-hidden="true" />
                        </Button>
                      ) : null}
                    </>
                  }
                  value={effectiveQuery}
                  onChange={(event) => onQueryChange(event.currentTarget.value)}
                  readOnly={noSearchResultsScenario}
                  placeholder="Search"
                  aria-label="Search"
                  className="w-full min-w-0 max-w-120"
                  data-testid="ms-lib-search"
                />
              </div>
            }
          />
          <div
            className="px-6 pb-4"
            data-testid="ms-lib-page-header-description"
          >
            <p className="mt-1 mx-0 text-sm text-muted-foreground">
              Learn SkyTrack with Mission templates
            </p>
          </div>
        </div>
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
        <Empty>
          <EmptyMedia className="w-full max-w-[400px] bg-transparent p-0">
            <LibraryEmptyStateThumbnail kind="folder" />
          </EmptyMedia>
          <EmptyTitle
            data-testid="ms-lib-empty-title"
            role="heading"
            aria-level={2}
          >
            No templates found
          </EmptyTitle>
          <EmptyDescription>
            No templates match "{effectiveDebouncedQuery.trim()}".
          </EmptyDescription>
        </Empty>
      ) : (
        <div
          className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5"
          aria-label="Mission templates"
        >
          {visibleTemplates.map((template) => {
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
                titleAfter={<span className="text-muted-foreground">{template.desc}</span>}
                metadataClassName="ms-lib-card-metadata text-sm text-muted-foreground leading-[1.5]"
                footer={<TemplateAttribution byline={template.byline} />}
              />
            );
          })}
        </div>
      )}
    </LibraryPageLayout>
  );
}
