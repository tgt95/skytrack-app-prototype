import { type JsonRecord, numberValue, textValue, asRecord, asRecords } from "./mission-insights-report-data";
import { statusVariant } from "./mission-insights-report-shared.tsx";
import { type MissionInsightSample } from "./mission-insights-data";
import { type ActionRow } from "./mission-insights-report-timeline-data";
import { Badge } from "skytrack-ui/badge";
import { DataTable, type DataTableColumnDef } from "skytrack-ui/data-table";
import {
  Tooltip,
  TooltipArrow,
  TooltipPopup,
  TooltipPortal,
  TooltipPositioner,
  TooltipProvider,
  TooltipTrigger,
} from "skytrack-ui/tooltip";
import { TimelineActionDetail } from "./mission-insights-report-timeline-action-detail";
import { type MissionInsightsReportTab } from "@/shared/mission-report-url";

export function ActionsTable({
  report,
  actions,
  sample,
  onOpenMedia,
  onOpenMediaFiles,
  onNavigate,
}: {
  report: JsonRecord;
  actions: ActionRow[];
  sample: MissionInsightSample;
  onOpenMedia: (id: string) => void;
  onOpenMediaFiles: () => void;
  onNavigate: (tab: MissionInsightsReportTab) => void;
}) {
  const executionId = textValue(asRecords(report.executions)[0]?.execution_id);
  const run = asRecord(report.run);
  const durationMs = numberValue(run.duration_ms);
  const durationSeconds = durationMs === null ? null : durationMs / 1000;
  let tickStep = 0;
  if (durationSeconds !== null && durationSeconds > 0) {
    const rawStep = durationSeconds / 5;
    const magnitude = 10 ** Math.floor(Math.log10(rawStep));
    const normalizedStep = rawStep / magnitude;
    const multiplier = normalizedStep <= 1.5 ? 1 : normalizedStep <= 3.5 ? 2 : normalizedStep <= 7.5 ? 5 : 10;
    tickStep = magnitude * multiplier;
    while (Math.floor(durationSeconds / tickStep) > 5) {
      const stepMagnitude = 10 ** Math.floor(Math.log10(tickStep));
      const normalizedTickStep = tickStep / stepMagnitude;
      const nextMultiplier = normalizedTickStep < 1.5 ? 2 : normalizedTickStep < 3.5 ? 5 : 10;
      tickStep = stepMagnitude * nextMultiplier;
    }
  }
  const axisMarks =
    durationSeconds === null || durationSeconds <= 0
      ? [{ fraction: 0, label: "—" }]
      : (() => {
          const tickSeconds = Array.from({ length: Math.floor(durationSeconds / tickStep) + 1 }, (_, index) =>
            Number((index * tickStep).toPrecision(6)),
          );
          const lastTick = tickSeconds.at(-1);
          if (lastTick !== undefined && lastTick < durationSeconds) {
            tickSeconds.push(durationSeconds);
          }
          return tickSeconds.map((seconds) => ({
            fraction: seconds / durationSeconds,
            label: `${Number.isInteger(seconds) ? seconds : seconds.toFixed(1)}s`,
          }));
        })();

  const columns: DataTableColumnDef<ActionRow>[] = [
    {
      id: "status",
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => (
        <Badge
          className="rounded-(--radius) whitespace-nowrap"
          count={row.original.status}
          status={statusVariant(row.original.status)}
          variant="subtle"
        />
      ),
    },
    {
      id: "action",
      accessorKey: "name",
      header: "Action",
      cell: ({ row }) => (
        <div className="flex min-w-0 flex-col gap-1">
          <span className="font-medium text-foreground">{row.original.name}</span>
          <span className="break-words text-muted-foreground">{row.original.summary}</span>
        </div>
      ),
    },
    {
      id: "start-duration",
      accessorFn: (row) => numberValue(row.action.t0_s) ?? -1,
      header: "Start · action duration",
      cell: ({ row }) => (
        <span className="whitespace-nowrap tabular-nums">
          +{numberValue(row.original.action.t0_s)?.toFixed(1) ?? "—"} s · {row.original.duration}
        </span>
      ),
    },
    {
      id: "run-timeline",
      accessorFn: (row) => numberValue(row.action.t0_s) ?? -1,
      enableSorting: false,
      header: () => (
        <div className="flex min-w-[28rem] flex-col gap-1" role="group" aria-label="Run timeline scale">
          <span className="sr-only">Run timeline scale</span>
          {/* <div
            aria-hidden="true"
            className="relative h-3 border-t border-border"
          >
            {axisMarks.map((mark) => (
              <span
                key={mark.fraction}
                className="absolute top-0 h-2 border-l border-border"
                style={{ left: `${mark.fraction * 100}%` }}
              />
            ))}
          </div> */}
          <div className="relative h-4 text-xs font-normal text-muted-foreground">
            {axisMarks.map((mark, index) => (
              <span
                key={mark.fraction}
                className={`absolute top-0 whitespace-nowrap ${
                  index === 0
                    ? "translate-x-0"
                    : index === axisMarks.length - 1 && mark.fraction === 1
                      ? "-translate-x-full"
                      : "-translate-x-1/2"
                }`}
                style={{ left: `${mark.fraction * 100}%` }}
              >
                {mark.label}
              </span>
            ))}
          </div>
        </div>
      ),
      cell: ({ row }) => {
        const start = numberValue(row.original.action.t0_s);
        const end = numberValue(row.original.action.t1_s);
        const hasInterval = start !== null && end !== null && end > start && durationSeconds;
        const left = hasInterval ? (start / durationSeconds) * 100 : 0;
        const width = hasInterval ? ((end - start) / durationSeconds) * 100 : 0;
        const tone =
          row.original.status.toLowerCase() === "failed"
            ? "bg-destructive"
            : row.original.status.toLowerCase() === "partial"
              ? "bg-warning"
              : "bg-success";
        const timelineDescription = `${row.original.name}: ${row.original.status}, starts at ${row.original.start}, lasts ${row.original.duration}`;

        return (
          <Tooltip>
            <TooltipTrigger
              render={
                <div
                  role="img"
                  aria-label={timelineDescription}
                  tabIndex={0}
                  className="relative h-3 min-w-[28rem] overflow-hidden rounded-(--radius) bg-muted outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                />
              }
            >
              {hasInterval ? (
                <span
                  aria-hidden="true"
                  className={`absolute inset-y-0 rounded-(--radius) ${tone}`}
                  style={{ left: `${left}%`, width: `${width}%` }}
                />
              ) : null}
            </TooltipTrigger>
            <TooltipPortal>
              <TooltipPositioner side="top" sideOffset={8}>
                <TooltipPopup className="flex-col items-start gap-1">
                  <TooltipArrow />
                  <span className="font-medium">{row.original.name}</span>
                  <span>
                    {row.original.status} · Start {row.original.start} · Duration {row.original.duration}
                  </span>
                </TooltipPopup>
              </TooltipPositioner>
            </TooltipPortal>
          </Tooltip>
        );
      },
    },
    {
      id: "artifacts",
      accessorKey: "artifactCount",
      header: "Artifacts",
      meta: { align: "right" },
      cell: ({ row }) => (
        <span className="whitespace-nowrap tabular-nums">
          {row.original.artifactCount} {row.original.artifactCount <= 1 ? "artifact" : "artifacts"}
        </span>
      ),
    },
  ];

  return (
    <TooltipProvider>
      <DataTable
        columns={columns}
        data={actions}
        getRowId={(row) => row.id}
        getRowCanExpand={() => true}
        pageSize={Math.max(actions.length, 1)}
        size="lg"
        renderSearch={() => null}
        renderColumnVisibility={() => null}
        renderPagination={() => null}
        tableContainerClassName="overflow-x-auto [&>table]:!w-full [&>table]:table-fixed [&>table>thead>tr>th]:!whitespace-normal [&>table>tbody>tr>td]:!whitespace-normal [&>table>thead>tr>th:nth-child(1)]:!w-12 [&>table>tbody>tr>td:first-child:not([colspan])]:!w-12 [&>table>thead>tr>th:nth-child(2)]:w-[8%] [&>table>thead>tr>th:nth-child(3)]:w-[37%] [&>table>thead>tr>th:nth-child(4)]:w-[13%] [&>table>thead>tr>th:nth-child(5)]:w-[34%] [&>table>thead>tr>th:nth-child(6)]:w-[8%]"
        className="min-w-0"
        emptyMessage="No actions are recorded for this run."
        renderExpandedRow={({ row }) => (
          <TimelineActionDetail
            report={report}
            action={row.original.action}
            sample={sample}
            executionId={executionId}
            onOpenMedia={onOpenMedia}
            onOpenMediaFiles={onOpenMediaFiles}
            onNavigate={onNavigate}
          />
        )}
      />
    </TooltipProvider>
  );
}
