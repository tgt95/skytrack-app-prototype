import { useId, useState, type ReactNode } from "react";
import {
  CaretRightIcon,
  CheckIcon,
  InfoIcon,
  WarningIcon,
  XIcon,
} from "@phosphor-icons/react";
import { Badge } from "skytrack-ui/badge";
import { Button } from "skytrack-ui/button";
import { Empty, EmptyDescription, EmptyTitle } from "skytrack-ui/empty";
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
import type { InsightOutput } from "./mission-insights-output-data";
import type {
  InsightIssue,
  MissionInsightSample,
} from "./mission-insights-data";
import { MissionInsightsOutputPreview } from "./mission-insights-output-preview";

export function DetailSection({
  title,
  toolbar,
  children,
  className = "",
}: {
  title: ReactNode;
  toolbar?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const headingId = useId();
  return (
    <section
      className={`flex min-w-0 flex-col gap-4 rounded-(--radius) not-[.no-border]:border not-[.no-border]:border-border bg-card p-6 shadow-xs ${className} `}
      aria-labelledby={headingId}
    >
      <header className="flex min-w-0 flex-wrap items-center justify-between gap-3">
        <div id={headingId} className="h4">
          {title}
        </div>
        {toolbar ? (
          <div className="flex min-w-0 items-center gap-2">{toolbar}</div>
        ) : null}
      </header>
      {children}
    </section>
  );
}

function statusVariant(severity: InsightIssue["severity"]) {
  if (severity === "Error") return "error";
  if (severity === "Warning") return "warning";
  return "default";
}

const preflightChecklist = [
  { label: "Aircraft is powered on", passed: true },
  { label: "Controller connection is active", passed: true },
  { label: "Flight battery is installed", passed: true },
  { label: "Propellers are secure", passed: true },
  { label: "Positioning status is ready", passed: true },
  { label: "Home point is set", passed: true },
  { label: "Flight area is clear", passed: true },
  { label: "Mission route is reviewed", passed: true },
  { label: "Return behavior is configured", passed: true },
  { label: "Storage is available", passed: false },
] as const;

export function MissionInsightsRunSummary({
  sample,
  className = "",
}: {
  sample: MissionInsightSample;
  className?: string;
}) {
  const [checklistOpen, setChecklistOpen] = useState(false);
  const passedCount = preflightChecklist.filter((item) => item.passed).length;
  const isFailed = sample.status === "Failed";
  const isSucceeded = sample.status === "Succeeded";
  const ResultIcon = isFailed
    ? WarningIcon
    : isSucceeded
      ? CheckIcon
      : InfoIcon;
  const resultTone = isFailed
    ? "text-destructive"
    : isSucceeded
      ? "text-success"
      : "text-muted-foreground";

  return (
    <DetailSection title="Mission result" className={className}>
      <div className="flex min-w-0 flex-wrap items-center gap-6">
        <div className="flex shrink-0 items-center gap-4">
          <span
            className={`grid size-14 shrink-0 place-items-center rounded-full border-1 ${resultTone}`}
          >
            <ResultIcon className="size-7" aria-hidden="true" />
          </span>
          <p className={`m-0 text-lg font-medium ${resultTone}`}>
            {sample.status}
          </p>
        </div>
        <div className="hidden h-14 w-px shrink-0 self-stretch bg-border sm:block" />
        <Button
          type="button"
          variant="ghost"
          className="h-auto min-h-14 min-w-0 flex-1 justify-between gap-4 whitespace-normal px-3 py-2 text-left"
          onClick={() => setChecklistOpen(true)}
          aria-label={`Open pre-flight checklist, ${passedCount} of ${preflightChecklist.length} checklist items passed`}
        >
          <span className="flex min-w-0 flex-col gap-1">
            <span className="text-sm text-muted-foreground">
              Pre-flight checklist
            </span>
            <span className="font-medium">
              {passedCount}/{preflightChecklist.length} checklist passed
            </span>
          </span>
          <CaretRightIcon className="shrink-0" aria-hidden="true" />
        </Button>
      </div>
      <Drawer
        open={checklistOpen}
        onOpenChange={setChecklistOpen}
        swipeDirection="right"
      >
        <DrawerPortal>
          <DrawerBackdrop />
          <DrawerViewport side="right">
            <DrawerPopup
              side="right"
              className="w-[min(32rem,calc(100vw-1rem))] max-w-full"
              aria-label="Pre-flight checklist"
            >
              <DrawerContent className="flex h-full min-h-0 flex-col gap-4">
                <header className="flex items-start justify-between gap-4">
                  <div>
                    <DrawerTitle className="h4 m-0">
                      Pre-flight checklist
                    </DrawerTitle>
                    <DrawerDescription className="mt-2">
                      {passedCount} of {preflightChecklist.length} checklist
                      items passed.
                    </DrawerDescription>
                  </div>
                  <Button
                    variant="outline"
                    size="icon-sm"
                    aria-label="Close pre-flight checklist"
                    onClick={() => setChecklistOpen(false)}
                  >
                    <XIcon aria-hidden="true" />
                  </Button>
                </header>
                <ul className="m-0 flex min-h-0 flex-1 list-none flex-col overflow-y-auto p-0">
                  {preflightChecklist.map((item) => (
                    <li
                      key={item.label}
                      className="flex items-start justify-between gap-4 border-b border-border py-4"
                    >
                      <span className="flex min-w-0 items-start gap-3">
                        {item.passed ? (
                          <CheckIcon
                            className="mt-0.5 size-5 shrink-0 text-success"
                            aria-hidden="true"
                          />
                        ) : (
                          <WarningIcon
                            className="mt-0.5 size-5 shrink-0 text-warning"
                            aria-hidden="true"
                          />
                        )}
                        <span>{item.label}</span>
                      </span>
                      <Badge
                        count={item.passed ? "Passed" : "Needs review"}
                        status={item.passed ? "success" : "warning"}
                      />
                    </li>
                  ))}
                </ul>
              </DrawerContent>
            </DrawerPopup>
          </DrawerViewport>
        </DrawerPortal>
      </Drawer>
    </DetailSection>
  );
}

export function MissionInsightsOutputs({
  sample,
  onOpen,
  onOpenSurveyImages,
}: {
  sample: MissionInsightSample;
  onOpen: (output: InsightOutput) => void;
  onOpenSurveyImages: () => void;
}) {
  return (
    <DetailSection title="Outputs">
      <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2">
        {sample.outputs.length === 0 ? (
          <Empty>
            <EmptyTitle>No outputs available</EmptyTitle>
            <EmptyDescription>
              {sample.demoCase
                ? "No outputs were produced before the run stopped."
                : "No outputs are available for this run."}
            </EmptyDescription>
          </Empty>
        ) : null}
        {sample.outputs.map((output) => (
          <section
            key={output.id}
            className="flex min-w-0 flex-col gap-3 rounded-(--radius) border border-border bg-(--background) p-4"
            aria-labelledby={`ms-output-card-${output.id}`}
          >
            <header className="flex min-w-0 flex-wrap items-center justify-between gap-3">
              <h3
                id={`ms-output-card-${output.id}`}
                className="m-0 text-lg font-medium text-foreground"
              >
                {output.name}
              </h3>
              <Badge
                className="rounded-(--radius)"
                count={output.status}
                status={output.status === "Available" ? "success" : "warning"}
              />
            </header>
            {output.preview ? (
              <MissionInsightsOutputPreview
                preview={output.preview}
                onOpenSurveyImages={
                  output.id === "survey-image-set"
                    ? onOpenSurveyImages
                    : undefined
                }
              />
            ) : null}
            <p className="m-0 text-muted-foreground">{output.summary}</p>
            <Button
              variant="outline"
              size="sm"
              className="self-start"
              onClick={() => onOpen(output)}
            >
              Open details
            </Button>
          </section>
        ))}
      </div>
    </DetailSection>
  );
}

export function MissionInsightsTopIssues({
  sample,
  onViewIssue,
  className = "",
}: {
  sample: MissionInsightSample;
  onViewIssue: (issueCode: string) => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const summaryBadges = sample.issuesSummary
    .split(" · ")
    .filter((summary) => !summary.toLowerCase().startsWith("top "));

  return (
    <>
      <button
        type="button"
        className={`flex min-w-0 w-full items-center gap-4 rounded-(--radius) border border-border bg-card px-5 py-4 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer ${className}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <span className="min-w-0 h6">All issues</span>
        <span className="flex min-w-0 flex-wrap items-center justify-end gap-2">
          {summaryBadges.length ? (
            summaryBadges.map((summary) => (
              <Badge
                key={summary}
                className="rounded-(--radius)"
                count={summary}
                variant="subtle"
                status={
                  /error|mismatch/i.test(summary)
                    ? "error"
                    : /warning|gap|missing/i.test(summary)
                      ? "warning"
                      : "default"
                }
              />
            ))
          ) : (
            <Badge
              className="rounded-(--radius)"
              count="No issues"
              status="success"
            />
          )}
        </span>
        <CaretRightIcon
          className="size-4 shrink-0 text-muted-foreground ml-auto"
          aria-hidden="true"
        />
      </button>
      <Drawer open={open} onOpenChange={setOpen} swipeDirection="right">
        <DrawerPortal>
          <DrawerBackdrop />
          <DrawerViewport side="right">
            <DrawerPopup
              side="right"
              className="w-[min(38rem,calc(100vw-1rem))] max-w-full"
              aria-label="Mission issues"
            >
              <DrawerContent className="flex h-full min-h-0 flex-col gap-4">
                <header className="flex min-w-0 items-start justify-between gap-4">
                  <div className="min-w-0">
                    <DrawerTitle className="h4 m-0">All issues</DrawerTitle>
                    <DrawerDescription className="mt-2">
                      {sample.issueTotal}{" "}
                      {sample.issueTotal === 1 ? "issue" : "issues"} recorded
                      for this run.
                    </DrawerDescription>
                  </div>
                  <Button
                    variant="outline"
                    size="icon-sm"
                    onClick={() => setOpen(false)}
                  >
                    <XIcon aria-hidden="true" />
                  </Button>
                </header>
                {sample.issues.length ? (
                  <ul className="m-0 min-h-0 flex-1 list-none divide-y divide-border overflow-y-auto p-0">
                    {sample.issues.map((issue) => (
                      <li
                        key={issue.code}
                        className="flex min-w-0 flex-col items-start gap-3 py-4"
                      >
                        <div className="w-20">
                          <Badge
                            count={issue.severity}
                            variant="subtle"
                            status={statusVariant(issue.severity)}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="m-0 font-medium">
                            <code className="break-all">{issue.code}</code>
                          </p>
                          <p className="m-0 mt-1 break-words text-muted-foreground">
                            {issue.message}
                          </p>
                          <p className="m-0 mt-2 tabular-nums text-sm text-muted-foreground">
                            {issue.time === null
                              ? "Time unknown"
                              : `${issue.time.toFixed(1)} s`}
                          </p>
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          className="shrink-0 self-start"
                          title={`View event for ${issue.code} in Timeline`}
                          onClick={() => {
                            setOpen(false);
                            onViewIssue(issue.code);
                          }}
                        >
                          View event in Timeline
                        </Button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="m-0 text-muted-foreground">
                    No issues are recorded.
                  </p>
                )}
              </DrawerContent>
            </DrawerPopup>
          </DrawerViewport>
        </DrawerPortal>
      </Drawer>
    </>
  );
}
