import { type MissionInsightSample } from "./mission-insights-data";
import {
  DetailSection,
  MissionInsightsRunSummary,
  MissionInsightsTopIssues,
} from "./mission-insights-page-sections";
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "skytrack-ui/chart";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Pie,
  PieChart,
  Cell,
  XAxis,
  YAxis,
} from "recharts";
import { CaretRightIcon } from "@phosphor-icons/react";
import { MissionInsightsFlightReplay } from "./mission-insights-flight-replay";
import { MissionInsightsOverviewOutputsFiles } from "./mission-insights-overview-outputs-files";
import { actionRows } from "./mission-insights-report-timeline-data";
import { reportForSample } from "./mission-insights-report-data";
import { useRef } from "react";

export function OverviewTab({
  sample,
  onOpenMedia,
  onOpenMediaFiles,
  onOpenIssue,
  onSeek,
  replayTime,
  seekNotice,
  onFilterActionsByStatus,
  onStatusFilterChange,
  selectedActionStatus,
}: {
  sample: MissionInsightSample;
  onOpenMedia: (id: string) => void;
  onOpenMediaFiles: () => void;
  onOpenIssue: (issueCode: string) => void;
  onSeek: (time: number | null, label?: string) => void;
  replayTime: number;
  seekNotice: string;
  onFilterActionsByStatus: (status: "Completed" | "Failed") => void;
  onStatusFilterChange: (status: "Completed" | "Failed" | null) => void;
  selectedActionStatus: "Completed" | "Failed" | null;
}) {
  const flightReplayRef = useRef<HTMLDivElement>(null);
  const actionStatusRows = actionRows(reportForSample(sample)).reduce(
    (counts, action) => {
      const status = action.status.toLocaleLowerCase();
      if (status === "completed") counts.Completed += 1;
      if (status === "failed") counts.Failed += 1;
      return counts;
    },
    { Completed: 0, Failed: 0 },
  );
  return (
    <div className="grid min-w-0 grid-cols-1 gap-6 xl:grid-cols-12">
      <div className="flex min-w-0 flex-col overflow-hidden rounded-(--radius) border border-border bg-card shadow-xs xl:col-span-7 2xl:col-span-8">
        <MissionInsightsRunSummary
          sample={sample}
          className="rounded-none !border-0 !shadow-none"
        />
        <MissionInsightsTopIssues
          sample={sample}
          onViewIssue={onOpenIssue}
          className="mt-auto rounded-none border-0 border-t border-border shadow-none"
        />
      </div>
      <MissionInsightsOverviewOutputsFiles
        sample={sample}
        onOpenMedia={onOpenMedia}
        onOpenMediaFiles={onOpenMediaFiles}
        className="xl:col-span-5 2xl:col-span-4"
      />
      <DetailSection title="Run distributions" className="xl:col-span-12">
        <div className="grid min-w-0 grid-cols-1 gap-6 xl:grid-cols-2 xl:gap-0">
          <div className="xl:pr-6">
            <CategoryChart
              title="Actions by status"
              rows={[
                ["Completed", actionStatusRows.Completed],
                ["Failed", actionStatusRows.Failed],
              ]}
              unit="Actions"
              onStatusSelect={(status) => {
                onFilterActionsByStatus(status);
                flightReplayRef.current?.scrollIntoView({
                  behavior: "smooth",
                  block: "start",
                });
              }}
            />
          </div>
          <div className="xl:border-l xl:border-border xl:pl-6">
            <CategoryChart
              title="Files by type"
              rows={sample.files}
              unit="Files"
              chartType="bar"
            />
          </div>
        </div>
      </DetailSection>
      <div className="flex flex-col gap-6 xl:col-span-12">
        <div ref={flightReplayRef} className="scroll-mt-24">
          <DetailSection title="Flight replay">
            <MissionInsightsFlightReplay
              sample={sample}
              time={replayTime}
              seekNotice={seekNotice}
              onSeek={(time, label) => onSeek(time, label)}
              onOpenMediaFiles={onOpenMediaFiles}
              selectedStatusFilter={selectedActionStatus}
              onStatusFilterChange={onStatusFilterChange}
            />
          </DetailSection>
        </div>
      </div>
    </div>
  );
}

export function CategoryChart({
  title,
  rows,
  unit,
  compact = false,
  layout = "chart",
  chartType = "pie",
  onStatusSelect,
  onCategorySelect,
}: {
  title: string;
  rows: ReadonlyArray<readonly [string, number]>;
  unit: string;
  compact?: boolean;
  layout?: "chart" | "cards";
  chartType?: "pie" | "bar";
  onStatusSelect?: (status: "Completed" | "Failed") => void;
  onCategorySelect?: (category: string) => void;
}) {
  const data = rows.map(([name, count]) => ({ name, count }));
  const config: ChartConfig = {
    count: { label: unit, color: "var(--chart-1)" },
  };
  const palette = [
    "var(--chart-1)",
    "var(--chart-2)",
    "var(--chart-3)",
    "var(--chart-4)",
  ];
  const statusRows = ["Completed", "Failed"].map(
    (status) =>
      rows.find(([name]) => name.toLowerCase() === status.toLowerCase()) ??
      ([status, 0] as const),
  );

  return (
    <section
      className={`flex min-w-0 flex-col ${compact ? "gap-2" : "gap-3"}`}
      aria-label={title}
    >
      <div
        className={`m-0 font-medium text-foreground ${compact ? "text-base" : "h6"}`}
      >
        {title}
      </div>
      {title === "Actions by status" || layout === "cards" ? (
        <div
          className={`grid min-w-0 grid-cols-1 ${rows.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}
        >
          {(title === "Actions by status" ? statusRows : rows).map(
            ([status, count], index) => (
              <div
                key={status}
                className={`rounded-none ${index < rows.length - 1 ? "sm:border-r-0" : ""} ${onStatusSelect || onCategorySelect ? "transition-colors hover:bg-accent/40" : ""} bg-card-nested p-4 not-last:border-r border-border`}
              >
                {onStatusSelect || onCategorySelect ? (
                  <button
                    type="button"
                    className="flex min-h-42 w-full cursor-pointer flex-col justify-between text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                    onClick={() => {
                      if (onStatusSelect)
                        onStatusSelect(status as "Completed" | "Failed");
                      else onCategorySelect?.(status);
                    }}
                    aria-label={`Show ${status.toLocaleLowerCase()} ${unit.toLowerCase()}`}
                  >
                    <span className="h2 tabular-nums">{count}</span>
                    <span className="flex items-center justify-between gap-3 text-muted-foreground">
                      {status}
                      <CaretRightIcon aria-hidden="true" />
                    </span>
                  </button>
                ) : (
                  <div className="flex min-h-42 flex-col justify-between">
                    <span className="h2 tabular-nums">{count}</span>
                    <span className="text-muted-foreground">{status}</span>
                  </div>
                )}
              </div>
            ),
          )}
        </div>
      ) : data.length ? (
        <div
          className={`grid min-w-0 grid-cols-1 items-center gap-4 ${
            chartType === "bar"
              ? "md:grid-cols-[minmax(0,1.7fr)_minmax(14rem,1fr)]"
              : "md:grid-cols-2"
          }`}
        >
          <ChartContainer
            className={`${compact ? "h-32" : "h-50"} min-w-0 w-full`}
            config={config}
            aria-label={`${title}; exact values are listed in the legend`}
          >
            {chartType === "bar" ? (
              <BarChart
                data={data}
                accessibilityLayer
                margin={{
                  top: 8,
                  right: 8,
                  bottom: data.length > 4 ? 12 : 4,
                  left: 0,
                }}
              >
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis
                  dataKey="name"
                  tickLine={false}
                  axisLine={false}
                  tick={{
                    fill: "var(--muted-foreground)",
                    fontSize: data.length > 4 ? 10 : 12,
                  }}
                  interval={0}
                  angle={data.length > 4 ? -25 : 0}
                  textAnchor={data.length > 4 ? "end" : "middle"}
                  height={data.length > 4 ? 52 : 30}
                />
                <YAxis
                  allowDecimals={false}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                  width={32}
                />
                <ChartTooltip
                  content={
                    <ChartTooltipContent className="rounded-(--radius)" />
                  }
                />
                <Bar dataKey="count" radius={[3, 3, 0, 0]}>
                  {data.map((row, index) => (
                    <Cell
                      key={row.name}
                      fill={palette[index % palette.length]}
                    />
                  ))}
                </Bar>
              </BarChart>
            ) : (
              <PieChart accessibilityLayer>
                <Pie
                  data={data}
                  dataKey="count"
                  nameKey="name"
                  innerRadius={compact ? 28 : 48}
                  outerRadius={compact ? 48 : 76}
                  paddingAngle={1}
                  isAnimationActive={false}
                >
                  {data.map((row, index) => (
                    <Cell
                      key={row.name}
                      fill={palette[index % palette.length]}
                    />
                  ))}
                </Pie>
                <ChartTooltip
                  content={
                    <ChartTooltipContent className="rounded-(--radius)" />
                  }
                />
              </PieChart>
            )}
          </ChartContainer>
          <ul
            className={`m-0 flex min-w-0 list-none flex-col p-0 ${compact ? "gap-1 text-sm" : "gap-2"}`}
          >
            {rows.map(([name, count], index) => (
              <li key={name} className="flex min-w-0 items-center gap-2">
                <span
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: palette[index % palette.length] }}
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1">{name}</span>
                <span className="shrink-0 tabular-nums">
                  {count} {unit.toLowerCase()}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="m-0 text-muted-foreground">
          No {unit.toLowerCase()} values recorded.
        </p>
      )}
    </section>
  );
}
