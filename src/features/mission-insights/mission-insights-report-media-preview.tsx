import leevilleVideoAnnotations from "../../../public/demo-assets/leeville/flight-recording-001.annotations.json";
import { LaptopIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { Alert, AlertDescription } from "skytrack-ui/alert";
import { FieldRoot } from "skytrack-ui/field";
import { Switch, SwitchThumb } from "skytrack-ui/switch";
import type { MissionInsightsReportTab } from "@/shared/mission-report-url";
import type { InsightMedia, JsonRecord } from "./mission-insights-report-data";
import { asRecord, asRecords, numberValue, textValue } from "./mission-insights-report-data";
import { coordinatePairs } from "./mission-insights-report-flight-path";
import { SurveyContactSheetFrame } from "./mission-insights-report-shared";
import { VideoPreview } from "./mission-insights-report-video-preview";

export function MediaPreviewHeader({
  selected,
  overlayVisible,
  setOverlayVisible,
}: {
  selected: InsightMedia;
  overlayVisible: boolean;
  setOverlayVisible: (visible: boolean) => void;
}) {
  return (
    <header className="flex min-w-0 flex-row items-center justify-between gap-3 border-b border-border px-6 py-4">
      <div className="h6 min-w-0 w-full truncate">{selected.name}</div>
      {(selected.detectionCount > 0 ||
        selected.id.startsWith("art_leeville_capture_") ||
        selected.id.startsWith("art_leeville_ai_snapshot_")) &&
      selected.kind === "image" ? (
        <FieldRoot className="w-auto shrink-0 flex-row items-center gap-2">
          Show detections
          <Switch checked={overlayVisible} onCheckedChange={setOverlayVisible} aria-label="Show detection overlay">
            <SwitchThumb />
          </Switch>
        </FieldRoot>
      ) : null}
    </header>
  );
}

export function MediaPreview({
  selected,
  media,
  report,
  overlayVisible,
  detectionObjects,
  failedInvocation,
  onNavigate,
}: {
  selected: InsightMedia;
  media: InsightMedia[];
  report: JsonRecord;
  overlayVisible: boolean;
  detectionObjects: JsonRecord[];
  failedInvocation: boolean;
  onNavigate: (tab: MissionInsightsReportTab) => void;
}) {
  const isLeevilleTarget =
    textValue(asRecord(report.run).run_id) === "sim_leeville_pike_flight_2" &&
    textValue(report.report_id) === "rpt_m-local-mwgqzezc-101_simulated";
  const leevilleFrameRows =
    isLeevilleTarget &&
    (selected.id.startsWith("art_leeville_capture_") || selected.id.startsWith("art_leeville_ai_snapshot_"))
      ? asRecords(
          asRecord(leevilleVideoAnnotations.embedded_detections_by_frame)[
            String(
              Math.max(
                0,
                Math.min(
                  1857,
                  Math.round(
                    ((selected.captureTime ?? 0) - (leevilleVideoAnnotations.recording_start_time_s ?? 0)) * 30,
                  ),
                ),
              ),
            )
          ],
        )
      : [];
  const previewDetections = detectionObjects.length
    ? detectionObjects
    : leevilleFrameRows.map((row) => ({
        class: "BUILDING",
        confidence: row.confidence,
        polygon: [
          [(numberValue(row.x) ?? 0) / 960, (numberValue(row.y) ?? 0) / 540],
          [((numberValue(row.x) ?? 0) + (numberValue(row.width) ?? 0)) / 960, (numberValue(row.y) ?? 0) / 540],
          [
            ((numberValue(row.x) ?? 0) + (numberValue(row.width) ?? 0)) / 960,
            ((numberValue(row.y) ?? 0) + (numberValue(row.height) ?? 0)) / 540,
          ],
          [(numberValue(row.x) ?? 0) / 960, ((numberValue(row.y) ?? 0) + (numberValue(row.height) ?? 0)) / 540],
        ],
      }));
  const chipPlacements: Array<{ x: number; y: number; width: number; height: number }> = [];
  for (const item of previewDetections) {
    const polygon = coordinatePairs(item.polygon);
    if (polygon.length < 3) {
      chipPlacements.push({ x: 0, y: 0, width: 136 / 360, height: 26 / 202.5 });
      continue;
    }
    const minX = Math.min(...polygon.map(([x]) => x));
    const minY = Math.min(...polygon.map(([, y]) => y));
    const maxX = Math.max(...polygon.map(([x]) => x));
    const maxY = Math.max(...polygon.map(([, y]) => y));
    const height = 26 / 202.5;
    const width = 136 / 360;
    const gap = 0.004;
    const clampX = (value: number) => Math.max(0, Math.min(1 - width, value));
    const clampY = (value: number) => Math.max(0, Math.min(1 - height, value));
    const unique = (values: number[]) => [...new Set(values.map((value) => Math.round(value * 10000) / 10000))];
    const xCandidates = unique(
      [
        minX,
        maxX - width,
        minX - width - gap,
        maxX + gap,
        minX - 136 / 672 - gap,
        minX - 136 / 360 - gap,
        maxX - 136 / 672,
        maxX - 136 / 360,
        minX - width / 2,
        maxX - width / 2,
        0,
        1 - width,
      ].map(clampX),
    );
    const yCandidates = unique(
      [
        minY - height - gap,
        maxY + gap,
        minY - 26 / 378 - gap,
        maxY + 26 / 378 + gap,
        minY,
        maxY - height,
        (minY + maxY - height) / 2,
      ].map(clampY),
    );
    const candidates = xCandidates
      .flatMap((x) => yCandidates.map((y) => ({ x, y })))
      .sort((a, b) => {
        const distance = (candidate: { x: number; y: number }) => {
          return Math.max(
            ...[672, 360].map((viewportWidth) => {
              const viewportHeight = (viewportWidth * 9) / 16;
              const paintedWidth = Math.min(136, width * viewportWidth);
              const paintedHeight = Math.min(26, height * viewportHeight);
              const dx = Math.max(
                0,
                minX * viewportWidth - (candidate.x * viewportWidth + paintedWidth),
                candidate.x * viewportWidth - maxX * viewportWidth,
              );
              const dy = Math.max(
                0,
                minY * viewportHeight - (candidate.y * viewportHeight + paintedHeight),
                candidate.y * viewportHeight - maxY * viewportHeight,
              );
              return Math.hypot(dx, dy);
            }),
          );
        };
        return distance(a) - distance(b);
      });
    const chosen = candidates.find((candidate) => {
      const overlapsOwnBox =
        candidate.x < maxX && candidate.x + width > minX && candidate.y < maxY && candidate.y + height > minY;
      const overlapsAnotherChip = chipPlacements.some(
        (placed) =>
          candidate.x < placed.x + placed.width &&
          placed.x < candidate.x + width &&
          candidate.y < placed.y + placed.height &&
          placed.y < candidate.y + height,
      );
      return !overlapsOwnBox && !overlapsAnotherChip;
    });
    const placement = chosen ?? { x: xCandidates[0] ?? 0, y: yCandidates[0] ?? 0 };
    chipPlacements.push({ ...placement, width, height });
  }
  return (
    <section className="flex min-w-0 flex-col gap-3" aria-label={`${selected.name} preview`}>
      {selected.imageUrl && selected.kind === "image" ? (
        <figure className="relative m-0 aspect-video min-w-0 w-full max-w-2xl mx-auto overflow-hidden rounded-(--radius) border border-border bg-muted">
          {selected.syntheticPreview && selected.previewFrameIndex !== undefined ? (
            <SurveyContactSheetFrame
              src={selected.imageUrl}
              frameIndex={selected.previewFrameIndex}
              alt={selected.previewAlt ?? `Generated survey preview ${selected.name}`}
              className="size-full"
            />
          ) : (
            <img
              src={selected.imageUrl}
              alt={`Selected drone image ${selected.name}`}
              className="size-full object-contain"
            />
          )}
          {overlayVisible && previewDetections.length ? (
            <svg
              className="absolute inset-0 size-full"
              viewBox="0 0 1 1"
              preserveAspectRatio="none"
              role="img"
              aria-label={`${previewDetections.length} detection regions`}
            >
              {previewDetections.map((item, index) => {
                const polygon = coordinatePairs(item.polygon);
                if (polygon.length < 3) return null;
                const points = polygon.map(([x, y]) => `${x},${y}`).join(" ");
                const confidence = numberValue(item.confidence) ?? 0;
                const className = textValue(item.class).toUpperCase();
                const confidenceText = confidence.toFixed(2);
                const color = confidence >= 0.9 ? "#f5b82e" : confidence >= 0.8 ? "#24a36a" : "#f04438";
                const label = `${className} · ${confidenceText}`;
                const chip = chipPlacements[index] ?? { x: 0, y: 0, width: 136 / 360, height: 26 / 202.5 };
                const polygonBounds = {
                  minX: Math.min(...polygon.map(([x]) => x)),
                  maxX: Math.max(...polygon.map(([x]) => x)),
                  minY: Math.min(...polygon.map(([, y]) => y)),
                  maxY: Math.max(...polygon.map(([, y]) => y)),
                };
                const chipCenterX = chip.x + 68 / 672;
                const chipCenterY = chip.y + 13 / 378;
                const connectorX = Math.max(polygonBounds.minX, Math.min(polygonBounds.maxX, chipCenterX));
                const connectorY = Math.max(polygonBounds.minY, Math.min(polygonBounds.maxY, chipCenterY));
                const chipGapPx = Math.hypot(
                  Math.max(0, polygonBounds.minX - (chip.x + 136 / 672), chip.x - polygonBounds.maxX) * 672,
                  Math.max(0, polygonBounds.minY - (chip.y + 26 / 378), chip.y - polygonBounds.maxY) * 378,
                );
                return (
                  <g key={`${item.class}-${index}`}>
                    {chipGapPx > 8 ? (
                      <line
                        x1={chipCenterX}
                        y1={chipCenterY}
                        x2={connectorX}
                        y2={connectorY}
                        stroke={color}
                        strokeWidth="1.5"
                        vectorEffect="non-scaling-stroke"
                      />
                    ) : null}
                    <polygon
                      points={points}
                      fill={color}
                      fillOpacity="0.12"
                      stroke={color}
                      strokeWidth="2.5"
                      vectorEffect="non-scaling-stroke"
                    >
                      <title>{label}</title>
                    </polygon>
                  </g>
                );
              })}
            </svg>
          ) : null}
          {overlayVisible && previewDetections.length ? (
            <div className="pointer-events-none absolute inset-0" aria-hidden="true">
              {previewDetections.map((item, index) => {
                const confidence = numberValue(item.confidence) ?? 0;
                const color = confidence >= 0.9 ? "#f5b82e" : confidence >= 0.8 ? "#24a36a" : "#f04438";
                const chip = chipPlacements[index] ?? { x: 0, y: 0, width: 136 / 360, height: 26 / 202.5 };
                return (
                  <div
                    key={`${item.class}-${index}`}
                    style={{
                      position: "absolute",
                      left: `${chip.x * 100}%`,
                      top: `${chip.y * 100}%`,
                      width: "min(136px, 100%)",
                      height: 26,
                      boxSizing: "border-box",
                      padding: "4px 7px",
                      borderRadius: 3,
                      backgroundColor: color,
                      color: "#101820",
                      fontFamily: "system-ui, sans-serif",
                      fontSize: 15,
                      fontWeight: 700,
                      lineHeight: "18px",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {`${textValue(item.class).toUpperCase()} · ${confidence.toFixed(2)}`}
                  </div>
                );
              })}
            </div>
          ) : null}
          <figcaption className={selected.syntheticPreview ? "m-0 p-2 text-muted-foreground" : "sr-only"}>
            {selected.syntheticPreview
              ? "Leeville survey preview"
              : `Capture, ${selected.width ?? "—"} by ${selected.height ?? "—"} pixels.`}
          </figcaption>
        </figure>
      ) : selected.imageUrl && selected.kind === "video" ? (
        <figure className="m-0 flex min-w-0 flex-col gap-3">
          <VideoPreview selected={selected} media={media} report={report} />
          {asRecord(selected.artifact.metadata).truncated ? (
            <Alert variant="warning">
              <AlertDescription>Recording is truncated.</AlertDescription>
            </Alert>
          ) : null}
        </figure>
      ) : (
        <Alert variant={selected.availability === "missing" ? "destructive" : "warning"} role="status">
          {selected.availability === "remote_only" ? (
            <LaptopIcon className="size-5 shrink-0" aria-hidden="true" />
          ) : (
            <WarningCircleIcon className="size-5 shrink-0" aria-hidden="true" />
          )}
          <AlertDescription>
            {selected.availability === "remote_only"
              ? "Stored on the Mission Computer."
              : selected.availability === "missing"
                ? "File not written."
                : "No local preview is available for this media record."}
          </AlertDescription>
        </Alert>
      )}
      {failedInvocation ? (
        <Alert variant="destructive" role="status">
          <WarningCircleIcon className="size-5 shrink-0" aria-hidden="true" />
          <AlertDescription>
            Model invocation failed for this capture.{" "}
            <button
              type="button"
              className="cursor-pointer text-primary underline hover:text-primary/80"
              onClick={() => onNavigate("ai-models")}
            >
              Review AI Models
            </button>
          </AlertDescription>
        </Alert>
      ) : null}
    </section>
  );
}
