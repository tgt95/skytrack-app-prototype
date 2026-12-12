import { useEffect, useMemo, useState } from "react";
import { asRecord, asRecords, numberValue, type JsonRecord } from "./mission-insights-report-data";
import { type MissionInsightSample } from "./mission-insights-data";
import { sequenceGapRows, type TimelineEventRow } from "./mission-insights-report-timeline-data";
import { EventFilter } from "./mission-insights-report-timeline-filter";
import { EventStreamTable, eventIdForIssue } from "./mission-insights-report-timeline-event-table";
import { Search } from "skytrack-ui/search";

export function TimelineEventStream({
  sample,
  report,
  events,
  selectedIssueCode,
  selectedIssueRequest,
}: {
  sample: MissionInsightSample;
  report: JsonRecord;
  events: TimelineEventRow[];
  selectedIssueCode: string | null;
  selectedIssueRequest: number;
}) {
  const diagnostics = asRecords(asRecord(report.diagnostics).items);
  const stream = asRecords(report.event_streams)[0] ?? {};
  const droppedCount = asRecords(stream.sequence_gaps).reduce((sum, gap) => sum + (numberValue(gap.missing) ?? 0), 0);
  const gapRows = useMemo(() => sequenceGapRows(report, sample.key), [report, sample.key]);
  const eventTypes = [
    ...new Set([...events.map((event) => event.type), ...(gapRows.length ? ["Sequence gap"] : [])]),
  ].sort();
  const eventComponents = [
    ...new Set([...events.map((event) => event.component), ...gapRows.map((gap) => gap.component)]),
  ].sort();
  const [eventType, setEventType] = useState("all");
  const [eventComponent, setEventComponent] = useState("all");
  const [eventSearch, setEventSearch] = useState("");

  useEffect(() => {
    setEventType("all");
    setEventComponent("all");
    setEventSearch("");
  }, [sample.key]);

  useEffect(() => {
    if (!selectedIssueCode) return;
    setEventType("all");
    setEventComponent("all");
    setEventSearch("");
  }, [selectedIssueCode, selectedIssueRequest]);

  const selectedEventId = eventIdForIssue(selectedIssueCode, events, gapRows, diagnostics);

  const filteredEvents = events.filter(
    (row) =>
      (eventType === "all" || row.type === eventType) &&
      (eventComponent === "all" || row.component === eventComponent) &&
      [row.sequence, row.timeLabel, row.type, row.component]
        .join(" ")
        .toLowerCase()
        .includes(eventSearch.trim().toLowerCase()),
  );
  const filteredGaps = gapRows.filter(
    (row) =>
      (eventType === "all" || row.type === eventType) &&
      (eventComponent === "all" || row.component === eventComponent) &&
      [row.from, row.to, row.missing, row.time, row.type, row.component]
        .join(" ")
        .toLowerCase()
        .includes(eventSearch.trim().toLowerCase()),
  );
  const eventCount = numberValue(stream.event_count);
  const visibleEventCount = filteredEvents.length;
  const visibleEventCountText = `${visibleEventCount.toLocaleString()} ${visibleEventCount === 1 ? "event" : "events"}`;
  const eventCountText =
    eventCount === null || eventCount === visibleEventCount
      ? visibleEventCountText
      : visibleEventCount < eventCount
        ? `${visibleEventCount.toLocaleString()} of ${eventCount.toLocaleString()} events`
        : `${visibleEventCountText} · report total ${eventCount.toLocaleString()}`;
  const firstSequence = numberValue(stream.first_sequence);
  const lastSequence = numberValue(stream.last_sequence);

  return (
    <section className="flex min-w-0 flex-col gap-3" aria-labelledby="event-stream-heading">
      <header className="flex min-w-0 flex-wrap items-baseline gap-x-4 gap-y-1">
        <div id="event-stream-heading" className="h4">
          Event stream
        </div>
        <span className="w-full text-sm text-muted-foreground">
          <code className="text-sm text-foreground">events/events.jsonl</code>
          {" · "}
          {firstSequence !== null && lastSequence !== null
            ? `Sequence ${firstSequence.toLocaleString()}–${lastSequence.toLocaleString()}`
            : "Sequence unavailable"}
          {gapRows.length
            ? ` · ${gapRows.length} ${gapRows.length === 1 ? "gap" : "gaps"}: sequence ${gapRows
                .map((gap) => `${gap.from}–${gap.to}`)
                .join(", ")}`
            : " · 0 gaps"}
        </span>
      </header>
      <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <Search
          value={eventSearch}
          onValueChange={setEventSearch}
          placeholder="Search events"
          aria-label="Search events"
          size="sm"
          className="min-w-0 sm:max-w-64"
        />
        <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
          <EventFilter
            label="Type"
            value={eventType}
            onValueChange={setEventType}
            options={[
              { value: "all", label: "All types" },
              ...eventTypes.map((value) => ({
                value,
                label: value,
              })),
            ]}
          />
          <EventFilter
            label="Component"
            value={eventComponent}
            onValueChange={setEventComponent}
            options={[
              { value: "all", label: "All components" },
              ...eventComponents.map((value) => ({
                value,
                label: value,
              })),
            ]}
          />
        </div>
      </div>
      <div className="mt-2 flex min-w-0 items-baseline justify-between gap-3">
        <div className="text-xs sub-heading tabular-nums">
          {eventCountText}
          {droppedCount ? ` · ${droppedCount} missing` : ""}
        </div>
      </div>
      <EventStreamTable
        events={filteredEvents}
        gaps={filteredGaps}
        selectedRowId={selectedEventId}
        selectionRequest={selectedIssueRequest}
      />
    </section>
  );
}
