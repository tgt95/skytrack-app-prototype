import { useState } from "react";
import {
  asRecord,
  textValue,
  numberValue,
  reportForSample,
  asRecords,
  sampleMedia,
} from "./mission-insights-report-data";
import { flightCoordinateOrigin } from "./mission-insights-flight-coordinates";
import { type MissionInsightSample } from "./mission-insights-data";
import { type MissionInsightsReportTab } from "@/shared/mission-report-url";
import { Button } from "skytrack-ui/button";
import { DetailSection } from "./mission-insights-page-sections";
import { KeyValueList } from "./mission-insights-report-shared";
import { FlightPathMap } from "./mission-insights-report-flight-path-map";
import { capturePoseSummary, FlightPathLegend, FlightPathSummary } from "./mission-insights-report-flight-path-detail";
import { FlightPathReportDetails } from "./mission-insights-report-flight-path-detail";

export function FlightPathTab({
  sample,
  onNavigate,
  onOpenMedia,
}: {
  sample: MissionInsightSample;
  onNavigate: (tab: MissionInsightsReportTab) => void;
  onOpenMedia: (id: string) => void;
}) {
  const [selectedCaptureId, setSelectedCaptureId] = useState<string | null>(null);
  const [diagnosticSelected, setDiagnosticSelected] = useState(false);
  const selectedCapture = sampleMedia(sample).find((item) => item.id === selectedCaptureId) ?? null;
  const report = reportForSample(sample);
  const coordinateOrigin = flightCoordinateOrigin(report, sample);
  const diagnostic = asRecords(asRecord(report.diagnostics).items)[0] ?? null;

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <section
        className="grid min-w-0 grid-cols-1 overflow-hidden rounded-(--radius) border border-border bg-card shadow-xs xl:grid-cols-[minmax(0,1fr)_30rem]"
        aria-label="Flight path map and summary"
      >
        <FlightPathMap
          sample={sample}
          selectedCaptureId={selectedCaptureId}
          onSelectCapture={(id) => {
            setDiagnosticSelected(false);
            setSelectedCaptureId(id);
          }}
          onSelectDiagnostic={() => {
            setSelectedCaptureId(null);
            setDiagnosticSelected(true);
          }}
          className="!rounded-none !border-0 !shadow-none"
        />
        <aside
          className="flex min-w-0 flex-col border-t border-border xl:border-l xl:border-t-0"
          aria-label="Flight path summary and legend"
        >
          <FlightPathSummary
            sample={sample}
            coordinateOrigin={coordinateOrigin}
            className="!rounded-none !border-0 !shadow-none"
          />
          <div className="border-t border-border" />
          <FlightPathLegend sample={sample} className="!rounded-none !border-0 !shadow-none" />
        </aside>
      </section>
      {selectedCapture ? (
        <DetailSection
          title="Selected capture"
          toolbar={
            <Button variant="outline" size="sm" onClick={() => setSelectedCaptureId(null)}>
              Clear selection
            </Button>
          }
        >
          <KeyValueList
            rows={[
              ["File", selectedCapture.name],
              [
                "Capture time",
                selectedCapture.captureTime === null ? "Not supplied" : `${selectedCapture.captureTime.toFixed(1)} s`,
              ],
              ["Availability", selectedCapture.availability],
              ["Related detections", selectedCapture.detectionCount.toString()],
              ["Capture pose", capturePoseSummary(selectedCapture.artifact, coordinateOrigin)],
            ]}
          />
          <Button variant="link" size="sm" className="self-start" onClick={() => onOpenMedia(selectedCapture.id)}>
            Open in Media & Files
          </Button>
        </DetailSection>
      ) : null}
      {diagnosticSelected && diagnostic ? (
        <DetailSection
          title={`Diagnostic · ${textValue(diagnostic.code, "Issue")}`}
          toolbar={
            <Button variant="outline" size="sm" onClick={() => setDiagnosticSelected(false)}>
              Clear selection
            </Button>
          }
        >
          <KeyValueList
            rows={[
              ["Severity", textValue(diagnostic.severity, "Not supplied")],
              ["Message", textValue(diagnostic.message, "Not supplied")],
              [
                "Time",
                numberValue(diagnostic.time_s) === null
                  ? "Time unknown"
                  : `${numberValue(diagnostic.time_s)!.toFixed(1)} s`,
              ],
            ]}
          />
          <Button variant="link" size="sm" className="self-start" onClick={() => onNavigate("timeline")}>
            Open Timeline
          </Button>
        </DetailSection>
      ) : null}
      <FlightPathReportDetails sample={sample} onNavigate={onNavigate} />
    </div>
  );
}
