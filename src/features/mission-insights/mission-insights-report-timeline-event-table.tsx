import { useEffect, useRef, useState } from "react";
import { type JsonRecord, numberValue, textValue } from "./mission-insights-report-data";
import { type SequenceGapSample, type TimelineEventRow } from "./mission-insights-report-timeline-data";
import { Badge } from "skytrack-ui/badge";
import { Button } from "skytrack-ui/button";
import { CaretDownIcon, CaretUpIcon, CaretUpDownIcon } from "@phosphor-icons/react";

type SortDirection = "asc" | "desc";
type TableSort = { key: string; direction: SortDirection } | null;

function SortableHeader({
  label,
  sort,
  onSort,
  className = "",
}: {
  label: string;
  sort: SortDirection | undefined;
  onSort: () => void;
  className?: string;
}) {
  const SortIcon = sort === "asc" ? CaretUpIcon : sort === "desc" ? CaretDownIcon : CaretUpDownIcon;

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      aria-label={sort ? `Sort by ${label}, ${sort === "asc" ? "ascending" : "descending"}` : `Sort by ${label}`}
      onClick={onSort}
      className={`h-auto w-full cursor-pointer justify-start gap-1.5 p-0 !px-0 font-medium hover:text-foreground focus-visible:underline ${className}`}
    >
      <span className="inline-flex items-center gap-1.5">
        {label}
        <SortIcon aria-hidden="true" className="size-3.5 shrink-0" />
      </span>
    </Button>
  );
}

function cycleSort(current: TableSort, key: string): TableSort {
  if (current?.key !== key) return { key, direction: "asc" };
  if (current.direction === "asc") return { key, direction: "desc" };
  return null;
}

function compareSortValues(left: string | number, right: string | number): number {
  if (typeof left === "number" && typeof right === "number") return left - right;
  return String(left).localeCompare(String(right), undefined, {
    numeric: true,
    sensitivity: "base",
  });
}

function sortedRows<T>(rows: T[], sort: TableSort, getValue: (row: T, key: string) => string | number): T[] {
  if (!sort) return rows;
  const direction = sort.direction === "asc" ? 1 : -1;
  return [...rows].sort(
    (left, right) => direction * compareSortValues(getValue(left, sort.key), getValue(right, sort.key)),
  );
}

export function eventIdForIssue(
  issueCode: string | null,
  events: TimelineEventRow[],
  gaps: SequenceGapSample[],
  diagnostics: JsonRecord[],
) {
  if (!issueCode) return null;

  const directEvent = events.find((event) => event.type.split(/\s+/).includes(issueCode));
  if (directEvent) return directEvent.id;

  const diagnostic = diagnostics.find((item) => textValue(item.code, "") === issueCode);
  if (!diagnostic) return null;

  const issueTime = numberValue(diagnostic.time_s);
  const issueComponent = textValue(diagnostic.component, "");
  const relatedEvent = events.find((event) => event.time === issueTime && event.component === issueComponent);
  if (relatedEvent) return relatedEvent.id;

  return gaps.find((gap) => gap.time === issueTime && gap.component === issueComponent)?.id ?? null;
}

export function EventStreamTable({
  events,
  gaps,
  selectedRowId,
  selectionRequest,
}: {
  events: TimelineEventRow[];
  gaps: SequenceGapSample[];
  selectedRowId: string | null;
  selectionRequest: number;
}) {
  const rows = [
    ...events.map((event) => ({
      kind: "event" as const,
      order: event.sequence,
      event,
    })),
    ...gaps.map((gap) => ({ kind: "gap" as const, order: gap.from, gap })),
  ].sort((a, b) => a.order - b.order);
  const [sort, setSort] = useState<TableSort>(null);
  const displayedRows = sortedRows(rows, sort, (row, key) => {
    if (row.kind === "gap") {
      switch (key) {
        case "sequence":
          return row.gap.from;
        case "time":
          return row.gap.time;
        case "type":
          return row.gap.type;
        case "component":
          return row.gap.component;
        default:
          return "";
      }
    }
    switch (key) {
      case "sequence":
        return row.event.sequence;
      case "time":
        return row.event.time;
      case "type":
        return row.event.type;
      case "component":
        return row.event.component;
      default:
        return "";
    }
  });
  const selectedRowRef = useRef<HTMLTableRowElement | null>(null);
  const selectedRowVisible = displayedRows.some(
    (row) => (row.kind === "event" ? row.event.id : row.gap.id) === selectedRowId,
  );

  useEffect(() => {
    if (!selectedRowId || !selectedRowVisible) return;
    const frame = window.requestAnimationFrame(() => {
      selectedRowRef.current?.scrollIntoView({
        block: "center",
        behavior: "smooth",
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [selectedRowId, selectedRowVisible, selectionRequest]);

  const directionFor = (key: string) => (sort?.key === key ? sort.direction : undefined);
  const ariaSortFor = (key: string) =>
    sort?.key === key ? (sort.direction === "asc" ? ("ascending" as const) : ("descending" as const)) : undefined;

  return (
    <div className="min-w-0 overflow-x-auto">
      <table
        className="w-full min-w-[48rem] table-fixed border-collapse rounded-(--radius) border border-border text-sm"
        aria-label="Event stream rows"
      >
        <thead className="sticky top-0 z-10 bg-muted text-muted-foreground">
          <tr className="border-b border-border">
            <th
              scope="col"
              aria-sort={ariaSortFor("sequence")}
              className="w-[16%] whitespace-nowrap px-3 py-2 text-right text-sm font-medium"
            >
              <SortableHeader
                label="Sequence"
                sort={directionFor("sequence")}
                onSort={() => setSort((current) => cycleSort(current, "sequence"))}
                className="justify-end"
              />
            </th>
            <th
              scope="col"
              aria-sort={ariaSortFor("time")}
              className="w-[14%] whitespace-nowrap px-3 py-2 text-right text-sm font-medium"
            >
              <SortableHeader
                label="Time"
                sort={directionFor("time")}
                onSort={() => setSort((current) => cycleSort(current, "time"))}
                className="justify-end"
              />
            </th>
            <th
              scope="col"
              aria-sort={ariaSortFor("type")}
              className="w-[48%] whitespace-nowrap px-3 py-2 text-sm font-medium"
            >
              <SortableHeader
                label="Type"
                sort={directionFor("type")}
                onSort={() => setSort((current) => cycleSort(current, "type"))}
              />
            </th>
            <th
              scope="col"
              aria-sort={ariaSortFor("component")}
              className="w-[22%] whitespace-nowrap px-3 py-2 text-sm font-medium"
            >
              <SortableHeader
                label="Component"
                sort={directionFor("component")}
                onSort={() => setSort((current) => cycleSort(current, "component"))}
              />
            </th>
          </tr>
        </thead>
        <tbody className="[&_tr]:border-t [&_tr]:border-border">
          {displayedRows.length ? (
            displayedRows.map((row) => {
              const rowId = row.kind === "event" ? row.event.id : row.gap.id;
              const selected = rowId === selectedRowId;
              const rowClassName = selected
                ? "bg-(--accent) ring-2 ring-inset ring-primary"
                : row.kind === "gap"
                  ? "bg-warning/10"
                  : undefined;

              return row.kind === "event" ? (
                <tr
                  key={row.event.id}
                  ref={selected ? selectedRowRef : undefined}
                  aria-current={selected ? "true" : undefined}
                  className={rowClassName}
                >
                  <td className="px-3 py-2 text-right tabular-nums">{row.event.sequence.toLocaleString()}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{row.event.timeLabel}</td>
                  <td className="px-3 py-2">
                    <span className="inline-flex items-center gap-2">
                      <Badge
                        count=""
                        status={row.event.status === "secondary" ? "default" : row.event.status}
                        variant="subtle"
                        className={`size-2 min-w-2 rounded-full p-0 ${
                          row.event.status === "secondary" ? "bg-muted-foreground" : ""
                        }`}
                        aria-hidden="true"
                      />
                      <code
                        className={`text-sm ${
                          row.event.status === "warning"
                            ? "text-warning"
                            : row.event.status === "error"
                              ? "text-destructive"
                              : "text-foreground"
                        }`}
                      >
                        {row.event.type}
                      </code>
                    </span>
                  </td>
                  <td className="px-3 py-2">{row.event.component}</td>
                </tr>
              ) : (
                <tr
                  key={row.gap.id}
                  ref={selected ? selectedRowRef : undefined}
                  aria-current={selected ? "true" : undefined}
                  className={rowClassName}
                >
                  <td className="px-3 py-2 text-right text-warning">Sequence gap</td>
                  <td className="px-3 py-2 text-right tabular-nums">{row.gap.time.toFixed(1)} s</td>
                  <td className="px-3 py-2">
                    <span className="inline-flex items-center gap-2">
                      <Badge count="" status="warning" className="size-2 min-w-2 rounded-full p-0" aria-hidden="true" />
                      <span>
                        {row.gap.missing} events missing (sequence {row.gap.from}–{row.gap.to}) ·{" "}
                        <code className="text-sm">EVENTS_DROPPED</code>
                      </span>
                    </span>
                  </td>
                  <td className="px-3 py-2 text-muted-foreground">
                    {row.gap.component} · dropped at {row.gap.time.toFixed(1)} s
                  </td>
                </tr>
              );
            })
          ) : (
            <tr>
              <td colSpan={4} className="px-3 py-8 text-center text-muted-foreground">
                No events match these filters.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
