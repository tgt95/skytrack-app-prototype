import { useEffect, useMemo, useState } from "react";
import { reportForSample } from "./mission-insights-report-data";
import { type MissionInsightSample } from "./mission-insights-data";
import { actionRows, eventRows } from "./mission-insights-report-timeline-data";
import { Tabs, TabsList, TabsTab, TabsPanel } from "skytrack-ui/tabs";
import { ActionsTable } from "./mission-insights-report-timeline-table";
import { TimelineEventStream } from "./mission-insights-report-timeline-event-stream";
import { type MissionInsightsReportTab } from "@/shared/mission-report-url";
export { EventFilter } from "./mission-insights-report-timeline-filter";

export function TimelineTab({
  sample,
  selectedIssueCode,
  selectedIssueRequest,
  onNavigate,
  onOpenMedia,
  onOpenMediaFiles,
}: {
  sample: MissionInsightSample;
  selectedIssueCode: string | null;
  selectedIssueRequest: number;
  onNavigate: (tab: MissionInsightsReportTab) => void;
  onOpenMedia: (id: string) => void;
  onOpenMediaFiles: () => void;
}) {
  const report = reportForSample(sample);
  const actions = useMemo(() => actionRows(report), [report]);
  const events = useMemo(() => eventRows(sample.key), [sample.key]);
  const [timelineView, setTimelineView] = useState(selectedIssueCode ? "events" : "actions");

  useEffect(() => {
    if (selectedIssueCode) setTimelineView("events");
  }, [selectedIssueCode, selectedIssueRequest]);

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <section className="flex min-w-0 flex-col gap-4" aria-labelledby="run-activity-heading">
        {/* <header className="flex min-w-0 flex-wrap items-center justify-between gap-3">
          <h2 id="run-activity-heading" className="h4 m-0">
            Run activity
          </h2>
          {activityBadge ? (
            <div className="flex min-w-0 items-center gap-2">
              {activityBadge}
            </div>
          ) : null}
        </header> */}
        <Tabs value={timelineView} onValueChange={setTimelineView}>
          <TabsList variant="filled" className="overflow-x-auto">
            <TabsTab className="flex-none" value="actions">
              Actions
            </TabsTab>
            <TabsTab className="flex-none" value="events">
              Events
            </TabsTab>
          </TabsList>
          <TabsPanel value="actions" className="flex min-w-0 flex-col gap-4 pt-3">
            <ActionsTable
              report={report}
              actions={actions}
              sample={sample}
              onOpenMedia={onOpenMedia}
              onOpenMediaFiles={onOpenMediaFiles}
              onNavigate={onNavigate}
            />
          </TabsPanel>
          <TabsPanel value="events" className="flex min-w-0 flex-col gap-4 pt-3">
            <TimelineEventStream
              sample={sample}
              report={report}
              events={events}
              selectedIssueCode={selectedIssueCode}
              selectedIssueRequest={selectedIssueRequest}
            />
          </TabsPanel>
        </Tabs>
      </section>
    </div>
  );
}
