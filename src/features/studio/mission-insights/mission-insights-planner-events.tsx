import { useMemo, useState, type CSSProperties } from "react";
import {
  ArrowSquareOutIcon,
  CaretRightIcon,
  FunnelSimpleIcon,
  XIcon,
} from "@phosphor-icons/react";
import { Badge } from "skytrack-ui/badge";
import { Button } from "skytrack-ui/button";
import { DataTable, type DataTableColumnDef } from "skytrack-ui/data-table";
import {
  Drawer,
  DrawerBackdrop,
  DrawerContent,
  DrawerDescription,
  DrawerPopup,
  DrawerPortal,
  DrawerTitle,
  DrawerViewport,
} from "skytrack-ui/drawer";
import { Search } from "skytrack-ui/search";
import {
  Popover,
  PopoverPortal,
  PopoverPositioner,
  PopoverPopup,
  PopoverTrigger,
} from "skytrack-ui/popover";
import { CheckboxRoot } from "skytrack-ui/checkbox";
import {
  asRecord,
  numberValue,
  reportForSample,
  textValue,
  type JsonRecord,
} from "./mission-insights-report-data";
import { actionRows } from "./mission-insights-report-timeline-data";
import { displayLocalPath } from "./mission-insights-report-media-path";
import type { ReplayEvent } from "./replay-sample";
import { replayTimeline } from "./replay-sample";
import type { MissionInsightSample } from "./mission-insights-data";

function formatClock(seconds: number) {
  return `${seconds.toFixed(1)} s`;
}

function eventStatus(level: string) {
  switch (level.toUpperCase()) {
    case "ERROR":
      return "error" as const;
    case "WARNING":
      return "warning" as const;
    case "SUCCESS":
      return "success" as const;
    default:
      return "default" as const;
  }
}

function fileName(artifact: JsonRecord) {
  const metadataFile = asRecord(asRecord(artifact.metadata).file);
  return textValue(
    metadataFile.name,
    textValue(artifact.uri, "Artifact").split("/").at(-1),
  );
}

function formatSize(value: unknown) {
  const bytes = numberValue(value);
  if (bytes === null) return "—";
  if (bytes < 1024) return `${bytes.toLocaleString()} B`;
  return `${(bytes / 1024).toLocaleString(undefined, { maximumFractionDigits: 1 })} KB`;
}

function eventArtifactRows(artifacts: JsonRecord[]) {
  return artifacts.map((artifact, index) => {
    return {
      id: textValue(artifact.artifact_id, `${fileName(artifact)}-${index}`),
      file: fileName(artifact),
      kind: textValue(artifact.type, "File"),
      artifactId: textValue(artifact.artifact_id),
      role: textValue(artifact.role),
      sha256: textValue(artifact.sha256, "—"),
      size: formatSize(artifact.size_bytes),
      localPath: displayLocalPath(artifact),
    };
  });
}

function EventArtifactsDrawer({
  artifacts,
  onOpenChange,
  onOpenMediaFiles,
}: {
  artifacts: JsonRecord[] | null;
  onOpenChange: (open: boolean) => void;
  onOpenMediaFiles: () => void;
}) {
  const rows = useMemo(() => eventArtifactRows(artifacts ?? []), [artifacts]);
  const localCount = rows.filter((row) => row.localPath !== "—").length;
  const columns: DataTableColumnDef<(typeof rows)[number]>[] = [
    {
      id: "File",
      accessorKey: "file",
      header: "File",
      cell: ({ row }) => (
        <div className="flex min-w-0 flex-col">
          <code className="truncate font-medium" title={row.original.file}>
            {row.original.file}
          </code>
          <span className="text-xs text-muted-foreground">
            {row.original.kind}
          </span>
        </div>
      ),
    },
    {
      id: "Artifact",
      accessorKey: "artifactId",
      header: "Artifact",
      cell: ({ row }) => (
        <div className="flex min-w-0 flex-col">
          <code className="truncate text-xs" title={row.original.artifactId}>
            {row.original.artifactId}
          </code>
          <span className="text-xs text-muted-foreground">
            {row.original.role} · SHA-256 {row.original.sha256}
          </span>
        </div>
      ),
    },
    {
      id: "Size",
      accessorKey: "size",
      header: "Size",
      meta: { align: "right" },
    },
    {
      id: "Local path",
      accessorKey: "localPath",
      header: "Local path",
      cell: ({ row }) => (
        <code
          className="block min-w-0 truncate text-xs text-muted-foreground"
          title={row.original.localPath}
        >
          {row.original.localPath}
        </code>
      ),
    },
  ];

  return (
    <Drawer
      open={artifacts !== null}
      onOpenChange={onOpenChange}
      swipeDirection="right"
    >
      <DrawerPortal>
        <DrawerBackdrop />
        <DrawerViewport side="right">
          {artifacts ? (
            <DrawerPopup
              side="right"
              className="w-[min(64rem,calc(100vw-1rem))] max-w-full"
              aria-label="Produced files"
            >
              <DrawerContent className="flex h-full min-h-0 flex-col gap-4">
                <header className="flex items-start justify-between gap-4">
                  <div>
                    <DrawerTitle className="h4 m-0">
                      Produced files ({rows.length})
                    </DrawerTitle>
                    <DrawerDescription className="sr-only">
                      Files produced by this replay event.
                    </DrawerDescription>
                  </div>
                  <Button
                    variant="outline"
                    size="icon-sm"
                    aria-label="Close produced files"
                    onClick={() => onOpenChange(false)}
                  >
                    <XIcon aria-hidden="true" />
                  </Button>
                </header>
                <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
                  <Badge
                    count={`Local · ${localCount} of ${rows.length} files`}
                    status="success"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      onOpenChange(false);
                      onOpenMediaFiles();
                    }}
                  >
                    Open in Media &amp; Files
                    <ArrowSquareOutIcon aria-hidden="true" />
                  </Button>
                </div>
                <div className="min-h-0 flex-1 overflow-auto">
                  <DataTable
                    columns={columns}
                    data={rows}
                    getRowId={(row) => row.id}
                    pageSize={Math.max(rows.length, 1)}
                    renderSearch={() => null}
                    renderColumnVisibility={() => null}
                    renderPagination={() => null}
                    emptyMessage="No produced files are recorded for this event."
                    className="min-w-0 [&>div:first-child>table]:!w-full [&>div:first-child>table]:table-fixed [&>div:first-child>table_th]:!whitespace-normal [&>div:first-child>table_td]:!whitespace-normal [&>div:first-child>table_th:nth-child(1)]:w-[27%] [&>div:first-child>table_th:nth-child(2)]:w-[27%] [&>div:first-child>table_th:nth-child(3)]:w-[10%] [&>div:first-child>table_th:nth-child(4)]:w-[36%]"
                  />
                </div>
              </DrawerContent>
            </DrawerPopup>
          ) : null}
        </DrawerViewport>
      </DrawerPortal>
    </Drawer>
  );
}

export function MissionInsightsPlannerEvents({
  selectedEvent,
  onSelectedEventChange,
  onSeek,
  onOpenMediaFiles,
  artifacts: availableArtifacts,
  sample,
  selectedStatusFilter,
  onStatusFilterChange,
  height,
  className = "",
}: {
  selectedEvent: number | null;
  onSelectedEventChange: (index: number) => void;
  onSeek: (time: number, label?: string) => void;
  onOpenMediaFiles: () => void;
  artifacts: JsonRecord[];
  sample: MissionInsightSample;
  selectedStatusFilter: "Completed" | "Failed" | null;
  onStatusFilterChange: (status: "Completed" | "Failed" | null) => void;
  height: number | null;
  className?: string;
}) {
  const [search, setSearch] = useState("");
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [selectedArtifactFilter, setSelectedArtifactFilter] = useState(false);
  const [tagSearch, setTagSearch] = useState("");
  const [openArtifacts, setOpenArtifacts] = useState<JsonRecord[] | null>(null);
  const events = replayTimeline.events as ReplayEvent[];
  const availableArtifactIds = useMemo(
    () =>
      new Set(
        (availableArtifacts ?? []).map((artifact) =>
          textValue(artifact.artifact_id, ""),
        ),
      ),
    [availableArtifacts],
  );
  const actionStatusRanges = useMemo(
    () =>
      actionRows(reportForSample(sample)).flatMap((action) => {
        const start = numberValue(action.action.t0_s);
        const end = numberValue(action.action.t1_s);
        return start === null || end === null
          ? []
          : [{ start, end, status: action.status }];
      }),
    [sample],
  );
  const tagOptions = useMemo(() => {
    const options: {
      value: string;
      status?: "Completed" | "Failed";
      artifacts?: boolean;
      label: string;
    }[] = [
      { value: "status:Completed", status: "Completed", label: "COMPLETED" },
      { value: "status:Failed", status: "Failed", label: "FAILED" },
      {
        value: "artifacts:available",
        artifacts: true,
        label: "HAS ARTIFACTS",
      },
      ...[...new Set(events.map((event) => event.tag))].map((tag) => ({
        value: tag,
        label: tag.toLocaleUpperCase(),
      })),
    ];
    return options.map((option) => ({
      ...option,
      label: <Badge count={option.label} />,
    }));
  }, [events]);
  const activeFilterCount =
    selectedTags.length +
    Number(!!selectedStatusFilter) +
    Number(selectedArtifactFilter);
  const filteredEvents = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return events
      .map((event, index) => ({ event, index }))
      .filter(({ event }) => {
        const matchesTag =
          selectedTags.length === 0 || selectedTags.includes(event.tag);
        const matchesStatus =
          !selectedStatusFilter ||
          actionStatusRanges.some(
            (range) =>
              range.status.toLocaleLowerCase() ===
                selectedStatusFilter.toLocaleLowerCase() &&
              event.t >= range.start &&
              event.t <= range.end,
          );
        const matchesArtifact =
          !selectedArtifactFilter ||
          (event.artifactIds ?? []).some((artifactId) =>
            availableArtifactIds.has(artifactId),
          );
        const haystack = [
          formatClock(event.t),
          event.lvl,
          event.seg,
          event.tag,
          event.msg,
        ]
          .join(" ")
          .toLocaleLowerCase();
        return (
          matchesTag &&
          matchesStatus &&
          matchesArtifact &&
          (!query || haystack.includes(query))
        );
      });
  }, [
    actionStatusRanges,
    availableArtifactIds,
    events,
    search,
    selectedArtifactFilter,
    selectedStatusFilter,
    selectedTags,
  ]);
  const style = height
    ? ({ "--planner-events-height": `${height}px` } as CSSProperties)
    : undefined;

  return (
    <section
      className={`flex min-w-0 flex-col gap-3 rounded-(--radius) border border-border bg-card p-4 xl:min-h-0 xl:rounded-bl-none xl:rounded-br-(--radius) xl:rounded-tl-none xl:rounded-tr-(--radius) xl:border-l-0 ${
        height ? "xl:h-[var(--planner-events-height)] xl:overflow-hidden" : ""
      } ${className}`}
      style={style}
      aria-labelledby="ms-planner-events-title"
    >
      <header className="flex flex-wrap items-baseline justify-between gap-3">
        <span id="ms-planner-events-title" className="text-xs sub-heading">
          {filteredEvents.length === events.length &&
          activeFilterCount === 0 &&
          !search.trim()
            ? `${events.length} events`
            : `${filteredEvents.length} of ${events.length} events`}
        </span>
      </header>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <Search
          value={search}
          onValueChange={setSearch}
          onClear={() => setSearch("")}
          aria-label="Search events"
          placeholder="Search events"
          className="min-w-48 flex-1"
          size="sm"
        />
        <Popover>
          <PopoverTrigger
            render={
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                aria-label="Filter events"
                title="Filter events"
                aria-pressed={activeFilterCount > 0}
                className={`relative shrink-0 aria-expanded:bg-secondary ${activeFilterCount > 0 ? "bg-secondary" : ""}`}
              />
            }
          >
            <FunnelSimpleIcon aria-hidden="true" />
            {activeFilterCount > 0 ? (
              <span
                aria-label={`${activeFilterCount} event filters active`}
                className="absolute right-1 top-1 size-2 rounded-full bg-primary"
              />
            ) : null}
          </PopoverTrigger>
          <PopoverPortal>
            <PopoverPositioner side="bottom" align="end" sideOffset={4}>
              <PopoverPopup
                aria-label="Filter events"
                className="w-72 max-w-[calc(100vw-2rem)] gap-2 p-3"
              >
                <div className="px-1 text-xs sub-heading">Filter events</div>
                <Search
                  value={tagSearch}
                  onValueChange={setTagSearch}
                  onClear={() => setTagSearch("")}
                  aria-label="Search event tags"
                  placeholder="Search tags"
                />
                <div className="flex max-h-64 flex-col gap-0.5 overflow-y-auto">
                  {tagOptions
                    .filter((option) =>
                      option.value
                        .replace("status:", "")
                        .toLocaleLowerCase()
                        .includes(tagSearch.trim().toLocaleLowerCase()),
                    )
                    .map((option) => {
                      const checked = option.status
                        ? selectedStatusFilter === option.status
                        : option.artifacts
                          ? selectedArtifactFilter
                          : selectedTags.includes(option.value);
                      return (
                        <label
                          key={option.value}
                          className="flex cursor-pointer select-none items-center gap-2 rounded-(--radius) px-2 py-1.5 hover:bg-accent"
                        >
                          <CheckboxRoot
                            checked={checked}
                            onCheckedChange={(nextChecked) => {
                              if (option.status) {
                                onStatusFilterChange(
                                  nextChecked === true ? option.status : null,
                                );
                                return;
                              }
                              if (option.artifacts) {
                                setSelectedArtifactFilter(nextChecked === true);
                                return;
                              }
                              setSelectedTags((current) =>
                                nextChecked === true
                                  ? [...current, option.value]
                                  : current.filter(
                                      (tag) => tag !== option.value,
                                    ),
                              );
                            }}
                          />
                          <span className="min-w-0 text-sm">
                            {option.label}
                          </span>
                        </label>
                      );
                    })}
                  {tagOptions.filter((option) =>
                    option.value
                      .replace("status:", "")
                      .toLocaleLowerCase()
                      .includes(tagSearch.trim().toLocaleLowerCase()),
                  ).length === 0 ? (
                    <p className="m-0 px-2 py-3 text-sm text-muted-foreground">
                      No tags match this search.
                    </p>
                  ) : null}
                </div>
              </PopoverPopup>
            </PopoverPositioner>
          </PopoverPortal>
        </Popover>
      </div>
      <ol
        className={`m-0 flex max-h-80 min-h-0 flex-1 list-none flex-col gap-1 overflow-y-auto rounded-(--radius) -mx-1.5 ${
          height ? "xl:max-h-none" : ""
        }`}
      >
        {filteredEvents.map(({ event, index }) => {
          const isSelected = selectedEvent === index;
          const artifactIds = new Set(event.artifactIds ?? []);
          const artifacts = availableArtifacts.filter((artifact) =>
            artifactIds.has(textValue(artifact.artifact_id, "")),
          );
          return (
            <li key={`${event.t}-${event.tag}-${index}`}>
              <div className="flex min-w-0 items-start gap-3">
                <div className="min-w-0 flex-1">
                  <Button
                    className="h-auto min-h-9 w-full justify-start items-start whitespace-normal px-2 py-1.5 text-left"
                    variant={isSelected ? "secondary" : "ghost"}
                    aria-pressed={isSelected}
                    onClick={() => {
                      onSelectedEventChange(index);
                      onSeek(event.t, `${event.tag} event`);
                    }}
                  >
                    <span className="w-12 shrink-0">
                      {formatClock(event.t)}
                    </span>
                    <div className="w-full flex flex-col gap-1">
                      <Badge
                        className="shrink-0 flex-none self-start w-fit"
                        count={event.tag.toLocaleUpperCase()}
                        status={eventStatus(event.lvl)}
                        variant="subtle"
                      />
                      <span className="min-w-0 text-sm font-normal break-words">
                        {event.msg}
                      </span>
                    </div>
                  </Button>
                  {artifacts.length ? (
                    <Button
                      type="button"
                      variant="link"
                      size="sm"
                      className="ml-14 h-auto px-2 py-1 text-primary"
                      onClick={() => setOpenArtifacts(artifacts)}
                      aria-label={`${artifacts.length} ${artifacts.length === 1 ? "artifact" : "artifacts"} for ${event.tag} at ${formatClock(event.t)}`}
                    >
                      {artifacts.length}{" "}
                      {artifacts.length === 1 ? "artifact" : "artifacts"}
                      <CaretRightIcon aria-hidden="true" />
                    </Button>
                  ) : null}
                </div>
              </div>
            </li>
          );
        })}
        {filteredEvents.length === 0 ? (
          <li className="px-2 py-6 text-center text-muted-foreground">
            No events match these search and filter settings.
          </li>
        ) : null}
      </ol>
      <EventArtifactsDrawer
        artifacts={openArtifacts}
        onOpenMediaFiles={onOpenMediaFiles}
        onOpenChange={(open) => {
          if (!open) setOpenArtifacts(null);
        }}
      />
    </section>
  );
}
