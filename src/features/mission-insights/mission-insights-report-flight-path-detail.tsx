import {
  type JsonRecord,
  asRecord,
  textValue,
  numberValue,
  reportForSample,
  asRecords,
  sampleMedia,
} from "./mission-insights-report-data";
import {
  flightCoordinateOrigin,
  formatLatLon,
  localMetersToLatLon,
  type FlightCoordinateOrigin,
} from "./mission-insights-flight-coordinates";
import { type MissionInsightSample } from "./mission-insights-data";
import { DetailSection } from "./mission-insights-page-sections";
import { KeyValueList } from "./mission-insights-report-shared";
import {
  MissionInsightsFlightPathEmpty,
  MissionInsightsOpenTimelineButton,
} from "./mission-insights-flight-path-empty";
import { MissionInsightsReportFlightPath3D } from "./mission-insights-report-flight-path-3d";
import { type MissionInsightsReportTab } from "@/shared/mission-report-url";

export function capturePoseSummary(artifact: JsonRecord, coordinateOrigin: FlightCoordinateOrigin | null = null) {
  const metadata = asRecord(artifact.metadata);
  const file = asRecord(metadata.file);
  const pose = asRecord(metadata.capture_pose);
  const frame = textValue(pose.frame_id, "Frame not recorded");
  const latitude = numberValue(file.latitude_deg);
  const longitude = numberValue(file.longitude_deg);
  if (latitude !== null && longitude !== null) return formatLatLon(latitude, longitude);
  const east = numberValue(pose.x_m);
  const north = numberValue(pose.y_m);
  if (east === null || north === null) return frame;
  if (coordinateOrigin) {
    const point = localMetersToLatLon(east, north, coordinateOrigin);
    return formatLatLon(point.latitudeDeg, point.longitudeDeg);
  }
  return `${frame} · East offset ${east.toFixed(2)} m · North offset ${north.toFixed(2)} m`;
}

export function formatLocalPosition(
  east: number | null,
  north: number | null,
  coordinateOrigin: FlightCoordinateOrigin | null,
) {
  if (east === null || north === null) return "Not recorded";
  if (coordinateOrigin) {
    const point = localMetersToLatLon(east, north, coordinateOrigin);
    return formatLatLon(point.latitudeDeg, point.longitudeDeg);
  }
  return `East offset ${east.toFixed(2)} m · North offset ${north.toFixed(2)} m`;
}

function flightPathMetrics(report: JsonRecord) {
  const flight = asRecord(report.flight_path);
  const run = asRecord(report.run);
  const samples = asRecords(flight.samples);
  const speeds = samples.slice(1).flatMap((point, index) => {
    const previous = samples[index];
    if (!previous) return [];
    const t1 = numberValue(point.t_s);
    const t0 = numberValue(previous.t_s);
    const x1 = numberValue(point.x_m);
    const y1 = numberValue(point.y_m);
    const z1 = numberValue(point.z_m);
    const x0 = numberValue(previous.x_m);
    const y0 = numberValue(previous.y_m);
    const z0 = numberValue(previous.z_m);
    if (
      t1 === null ||
      t0 === null ||
      t1 <= t0 ||
      x1 === null ||
      y1 === null ||
      z1 === null ||
      x0 === null ||
      y0 === null ||
      z0 === null
    ) {
      return [];
    }
    return [Math.hypot(x1 - x0, y1 - y0, z1 - z0) / (t1 - t0)];
  });
  const altitudeSamples = samples.flatMap((point) => {
    const altitude = numberValue(point.z_m);
    return altitude === null ? [] : [altitude];
  });
  const duration = numberValue(run.duration_ms);
  const maxAltitude =
    numberValue(flight.max_altitude_m) ?? (altitudeSamples.length ? Math.max(...altitudeSamples) : null);
  const maxSpeed = speeds.length ? Math.max(...speeds) : null;
  const distance = numberValue(flight.distance_m);

  return [
    ["Duration", duration === null ? "—" : `${(duration / 1000).toFixed(1)} s`],
    ["Maximum altitude", maxAltitude === null ? "—" : `${maxAltitude.toFixed(1)} m`],
    ["Maximum speed", maxSpeed === null ? "—" : `${maxSpeed.toFixed(1)} m/s`],
    ["Distance flown", distance === null ? "—" : `${distance.toFixed(1)} m`],
  ] as const;
}

export function FlightPathSummary({
  sample,
  coordinateOrigin,
  className = "",
}: {
  sample: MissionInsightSample;
  coordinateOrigin: FlightCoordinateOrigin | null;
  className?: string;
}) {
  const report = reportForSample(sample);
  const flight = asRecord(report.flight_path);
  const touchdown = asRecord(flight.touchdown);
  const waypoints = asRecords(report.waypoints);
  const reached = waypoints.filter((point) => point.reached === true).length;
  const altitudeValues = waypoints.flatMap((point) => {
    const altitude = numberValue(point.z_m);
    return altitude === null ? [] : [altitude];
  });
  const maxAltitude =
    numberValue(flight.max_altitude_m) ?? (altitudeValues.length ? Math.max(...altitudeValues) : null);
  const touchdownX = numberValue(touchdown.x_m);
  const touchdownY = numberValue(touchdown.y_m);
  const captures = sampleMedia(sample).filter((item) => item.kind === "image");
  const localCaptures = captures.filter((item) => item.availability === "local").length;
  const remoteCaptures = captures.length - localCaptures;
  const detectionCount = asRecords(report.detections_geo).length;
  const metrics = flightPathMetrics(report);
  const metricValue = (label: string) => metrics.find(([name]) => name === label)?.[1] ?? "—";
  const landingPosition = formatLocalPosition(touchdownX, touchdownY, coordinateOrigin);

  return (
    <DetailSection
      title={<span className="inline-flex items-center gap-2">Summary</span>}
      className={`gap-5 ${className}`}
    >
      <dl className="m-0 grid grid-cols-3 gap-x-8">
        {[
          ["Distance", metricValue("Distance flown")],
          ["Max altitude", metricValue("Maximum altitude")],
          ["Max speed", metricValue("Maximum speed")],
        ].map(([label, value], index) => (
          <div key={label} className="relative min-w-0">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="mt-1 break-words h4 tabular-nums">{value}</dd>
            {index < 2 ? <div aria-hidden="true" className="absolute top-0 -right-4 bottom-0 w-px bg-border" /> : null}
          </div>
        ))}
      </dl>
      <KeyValueList
        columns="grid-cols-1"
        rows={[
          [
            "Waypoints",
            `${reached} of ${waypoints.length} reached${maxAltitude === null ? "" : ` (${maxAltitude.toFixed(1)} m)`}`,
          ],
          ["Landing position", landingPosition],
          [
            "Captures & hits",
            `${localCaptures} local images${
              remoteCaptures ? ` · ${remoteCaptures} other images` : ""
            } · ${detectionCount} detections`,
          ],
        ]}
      />
    </DetailSection>
  );
}

export function FlightPathLegend({ sample, className = "" }: { sample: MissionInsightSample; className?: string }) {
  const report = reportForSample(sample);
  const flight = asRecord(report.flight_path);
  const samples = asRecords(flight.samples);
  const altitudes = samples.flatMap((point) => {
    const altitude = numberValue(point.z_m);
    return altitude === null ? [] : [altitude];
  });
  const minAltitude = Math.min(0, ...altitudes);
  const maxAltitude = Math.max(0, ...altitudes);
  const hasCaptures = sampleMedia(sample).some((item) => item.kind === "image");
  const hasDetections = asRecords(report.detections_geo).length > 0;

  return (
    <section aria-label="Flight path map key" className={`flex min-w-0 flex-col gap-4 p-6 ${className}`}>
      <div className="flex flex-col gap-1 text-sm text-muted-foreground">
        <span className="text-foreground shrink-0">Altitude heatmap</span>
        <div className="flex w-full items-center gap-2">
          <span>{minAltitude.toFixed(0)} m</span>
          <span
            role="img"
            aria-label={`Altitude heatmap from ${minAltitude.toFixed(1)} to ${maxAltitude.toFixed(1)} metres`}
            className="h-2 min-w-12 flex-1"
            style={{
              background: "linear-gradient(to right, var(--chart-1), var(--chart-2), var(--chart-3), var(--chart-4))",
            }}
          />
          <span>{maxAltitude.toFixed(1)} m</span>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-x-4 gap-y-3 text-sm sm:grid-cols-2">
        <span className="flex items-center gap-2">
          <i aria-hidden="true" className="size-2 rounded-full border border-foreground" />
          Pad
        </span>
        <span className="flex items-center gap-2">
          <i aria-hidden="true" className="size-2 rounded-full bg-success" />
          Touchdown
        </span>
        <span className="flex items-center gap-2">
          <i aria-hidden="true" className="size-2 rounded-full bg-success" />
          Waypoint reached
        </span>
        <span className="flex items-center gap-2">
          <i aria-hidden="true" className="size-2 rounded-full border border-warning" />
          Waypoint not reached
        </span>
        {hasCaptures || hasDetections ? (
          <span className="flex items-center gap-2">
            <i aria-hidden="true" className="size-2.5 rounded-full bg-warning" />
            Actions
          </span>
        ) : null}
      </div>
    </section>
  );
}

export function coordinatePairs(value: unknown): Array<[number, number]> {
  if (!Array.isArray(value)) return [];
  return value.flatMap((pair) => {
    if (!Array.isArray(pair) || pair.length < 2) return [];
    const x = numberValue(pair[0]);
    const y = numberValue(pair[1]);
    return x === null || y === null ? [] : [[x, y]];
  });
}

export function localPoint(value: unknown): [number, number] | null {
  const point = asRecord(value);
  const x = numberValue(point.x_m);
  const y = numberValue(point.y_m);
  return x === null || y === null ? null : [x, y];
}

export function FlightPathReportDetails({
  sample,
  onNavigate,
}: {
  sample: MissionInsightSample;
  onNavigate: (tab: MissionInsightsReportTab) => void;
}) {
  const report = reportForSample(sample);
  const coordinateOrigin = flightCoordinateOrigin(report, sample);
  const flight = asRecord(report.flight_path);
  const flightSamples = asRecords(flight.samples);
  const coords = flightSamples.flatMap((point) => {
    const x = numberValue(point.x_m);
    const y = numberValue(point.y_m);
    const z = numberValue(point.z_m);
    return x === null || y === null || z === null ? [] : [[x, y, z] as const];
  });
  return (
    <DetailSection title="Report flight path · 3D projection">
      {coords.length ? (
        <figure className="m-0 flex min-w-0 flex-col gap-3">
          <MissionInsightsReportFlightPath3D report={report} coordinateOrigin={coordinateOrigin} />
        </figure>
      ) : (
        <MissionInsightsFlightPathEmpty onOpenTimeline={() => onNavigate("timeline")} />
      )}
      {coords.length ? <MissionInsightsOpenTimelineButton onOpenTimeline={() => onNavigate("timeline")} /> : null}
    </DetailSection>
  );
}
