import { useState } from "react";
import { ArrowCounterClockwiseIcon, GearIcon } from "@phosphor-icons/react";
import {
  asRecord,
  textValue,
  numberValue,
  reportForSample,
  asRecords,
  sampleMedia,
  sampleWorldImage,
  modelForId,
} from "./mission-insights-report-data";
import { flightCoordinateOrigin } from "./mission-insights-flight-coordinates";
import { type MissionInsightSample } from "./mission-insights-data";
import { DetailSection } from "./mission-insights-page-sections";
import { Badge } from "skytrack-ui/badge";
import { Button } from "skytrack-ui/button";
import { Switch, SwitchThumb } from "skytrack-ui/switch";
import {
  Popover,
  PopoverPopup,
  PopoverPortal,
  PopoverPositioner,
  PopoverTitle,
  PopoverTrigger,
} from "skytrack-ui/popover";
import { FlightPathMapScene } from "./mission-insights-report-flight-path-map-scene";
import { defaultMapLayers, type MapHover, type MapLayer } from "./mission-insights-report-flight-path-map-types";
import { formatLocalPosition, localPoint, coordinatePairs } from "./mission-insights-report-flight-path-detail";

export function FlightPathMap({
  sample,
  selectedCaptureId,
  onSelectCapture,
  onSelectDiagnostic,
  className = "",
}: {
  sample: MissionInsightSample;
  selectedCaptureId: string | null;
  onSelectCapture: (id: string) => void;
  onSelectDiagnostic: () => void;
  className?: string;
}) {
  const [layers, setLayers] = useState(defaultMapLayers);
  const [hoveredMarker, setHoveredMarker] = useState<MapHover | null>(null);
  const report = reportForSample(sample);
  const coordinateOrigin = flightCoordinateOrigin(report, sample);
  const field = asRecord(report.field);
  const waypoints = asRecords(report.waypoints);
  const flightPath = asRecord(report.flight_path);
  const primaryDiagnostic = asRecords(asRecord(report.diagnostics).items)[0] ?? {};
  const pad = asRecord(asRecord(field.pad));
  const touchdown = asRecord(flightPath.touchdown);
  const lastPosition = asRecord(flightPath.last_position);
  const samples = asRecords(flightPath.samples);
  const polygon = coordinatePairs(field.polygon_m);
  const areaPolygons = asRecords(field.areas)
    .map((area) => coordinatePairs(area.polygon_m))
    .filter((area) => area.length > 2);
  const displayedPolygons = areaPolygons.length ? areaPolygons : [polygon];
  const avoidPolygons = asRecords(field.avoids)
    .map((avoid) => coordinatePairs(avoid.polygon_m))
    .filter((avoid) => avoid.length > 2);
  const media = sampleMedia(sample).filter((item) => item.kind === "image");
  const captures = media.flatMap((item) => {
    const pose = localPoint(asRecord(item.artifact.metadata).capture_pose);
    return pose ? [{ item, point: pose }] : [];
  });
  const detections = asRecords(report.detections_geo).flatMap((item) => {
    const point = localPoint(item);
    return point ? [{ item, label: textValue(item.class), point }] : [];
  });
  const pathPoints = samples.flatMap((point) => {
    const coordinates = localPoint(point);
    return coordinates ? [coordinates] : [];
  });
  const altitudeSamples = samples.flatMap((point) => {
    const coordinates = localPoint(point);
    const altitude = numberValue(point.z_m);
    return coordinates && altitude !== null ? [{ coordinates, altitude }] : [];
  });
  const minPathAltitude = Math.min(...altitudeSamples.map((point) => point.altitude), 0);
  const maxPathAltitude = Math.max(...altitudeSamples.map((point) => point.altitude), 0);
  const altitudePalette = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)"];
  const bounds = [
    ...displayedPolygons.flat(),
    ...avoidPolygons.flat(),
    ...pathPoints,
    ...[pad, touchdown, lastPosition].flatMap((point) => {
      const coordinates = localPoint(point);
      return coordinates ? [coordinates] : [];
    }),
    ...waypoints.flatMap((point) => {
      const coordinates = localPoint(point);
      return coordinates ? [coordinates] : [];
    }),
    ...detections.map((item) => item.point),
  ];
  const xs = bounds.map(([x]) => x);
  const ys = bounds.map(([, y]) => y);
  const minX = xs.length ? Math.min(...xs) : 0;
  const maxX = xs.length ? Math.max(...xs) : 1;
  const minY = ys.length ? Math.min(...ys) : 0;
  const maxY = ys.length ? Math.max(...ys) : 1;
  const xSpan = Math.max(maxX - minX, 1);
  const ySpan = Math.max(maxY - minY, 1);
  const mapScale = Math.min(90 / xSpan, 50 / ySpan);
  const mapPoint = ([x, y]: [number, number]) =>
    [50 + (x - (minX + maxX) / 2) * mapScale, 30 - (y - (minY + maxY) / 2) * mapScale] as const;
  const padPoint = localPoint(pad);
  const touchdownPoint = localPoint(touchdown);
  const lastPositionPoint = localPoint(lastPosition);
  const worldImage = sampleWorldImage(sample);
  const first = pathPoints[0] ? mapPoint(pathPoints[0]) : null;
  const last = pathPoints[pathPoints.length - 1] ? mapPoint(pathPoints[pathPoints.length - 1]) : null;

  return (
    <DetailSection
      title={`Top view: ${textValue(field.label, sample.world)}`}
      className={className}
      toolbar={
        <div className="flex items-center gap-2">
          {sample.key === "real-succeeded" ? (
            <Badge className="rounded-(--radius)" count="Reference image" variant="subtle" />
          ) : null}
        </div>
      }
    >
      <figure className="m-0 flex min-w-0 flex-col gap-3">
        <div
          className="relative aspect-video min-w-0 overflow-hidden rounded-(--radius) border border-border bg-(--muted)"
          onMouseLeave={() => setHoveredMarker(null)}
        >
          {worldImage ? (
            <img
              src={worldImage}
              alt={`${textValue(field.label, sample.world)} world image`}
              className="absolute inset-0 size-full object-cover"
            />
          ) : null}
          <FlightPathMapScene
            layers={layers}
            avoidPolygons={avoidPolygons}
            displayedPolygons={displayedPolygons}
            field={field}
            padPoint={padPoint}
            mapPoint={mapPoint}
            waypoints={waypoints}
            altitudeSamples={altitudeSamples}
            minPathAltitude={minPathAltitude}
            maxPathAltitude={maxPathAltitude}
            altitudePalette={altitudePalette}
            captures={captures}
            selectedCaptureId={selectedCaptureId}
            detections={detections}
            touchdownPoint={touchdownPoint}
            lastPositionPoint={lastPositionPoint}
            primaryDiagnostic={primaryDiagnostic}
            first={first}
            last={last}
            setHoveredMarker={setHoveredMarker}
            onSelectCapture={onSelectCapture}
            onSelectDiagnostic={onSelectDiagnostic}
          />
          <div className="absolute right-2 bottom-2 z-1">
            <Popover>
              <PopoverTrigger
                aria-label="Map layers"
                render={
                  <Button variant="outline" size="icon-sm" className="border-border !bg-card shadow-md">
                    <GearIcon aria-hidden="true" />
                  </Button>
                }
              />
              <PopoverPortal>
                <PopoverPositioner side="top" align="end" sideOffset={6}>
                  <PopoverPopup className="w-64 gap-3 p-3" aria-label="Map layers">
                    <div className="flex items-center justify-between gap-2">
                      <PopoverTitle className="text-sm font-semibold">Layers</PopoverTitle>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 gap-1 px-2 text-xs"
                        onClick={() => setLayers(defaultMapLayers)}
                      >
                        <ArrowCounterClockwiseIcon aria-hidden="true" />
                        Reset
                      </Button>
                    </div>
                    {(
                      [
                        ["route", "Flight path"],
                        ["waypoints", "Waypoints"],
                        ["captures", "Image captures"],
                        ["detections", "Detection results"],
                        ["areas", "Areas"],
                        ["avoids", "Avoid zones"],
                        ["altitude", "Altitude heatmap"],
                      ] as [MapLayer, string][]
                    ).map(([key, label]) => (
                      <div key={key} className="flex items-center justify-between gap-3 text-sm">
                        <span>{label}</span>
                        <Switch
                          checked={layers[key]}
                          onCheckedChange={(checked) =>
                            setLayers((current) => ({
                              ...current,
                              [key]: checked,
                            }))
                          }
                          aria-label={label}
                        >
                          <SwitchThumb />
                        </Switch>
                      </div>
                    ))}
                  </PopoverPopup>
                </PopoverPositioner>
              </PopoverPortal>
            </Popover>
          </div>
          {hoveredMarker ? (
            <div
              role="tooltip"
              className="pointer-events-none absolute z-20 w-56 -translate-x-1/2 -translate-y-[calc(100%+0.5rem)] rounded-(--radius) border border-border bg-popover p-2 text-popover-foreground shadow-md"
              style={{
                left: `${Math.max(18, Math.min(82, hoveredMarker.x))}%`,
                top: `${Math.max(24, (hoveredMarker.y / 60) * 100)}%`,
              }}
            >
              {hoveredMarker.kind === "capture" ? (
                <div className="flex flex-col gap-2">
                  {hoveredMarker.item.imageUrl ? (
                    <img
                      src={hoveredMarker.item.imageUrl}
                      alt={`Preview of ${hoveredMarker.item.name}`}
                      className="aspect-video w-full rounded-(--radius) border border-border object-cover"
                    />
                  ) : (
                    <div className="grid aspect-video w-full place-items-center rounded-(--radius) bg-muted text-xs text-muted-foreground">
                      Preview unavailable
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="m-0 truncate text-xs font-medium">{hoveredMarker.item.name}</p>
                    <p className="m-0 text-xs text-muted-foreground">
                      Image capture · {hoveredMarker.item.captureTime?.toFixed(1) ?? "Time unknown"} s
                    </p>
                    <p className="m-0 text-xs text-muted-foreground">
                      {hoveredMarker.item.detectionCount} detection
                      {hoveredMarker.item.detectionCount === 1 ? "" : "s"}
                    </p>
                  </div>
                </div>
              ) : hoveredMarker.kind === "waypoint" ? (
                <div className="flex flex-col gap-1">
                  <p className="m-0 text-sm font-medium">
                    Waypoint {numberValue(hoveredMarker.point.index) ?? hoveredMarker.index + 1}
                  </p>
                  <p className="m-0 text-xs text-muted-foreground">
                    {formatLocalPosition(
                      numberValue(hoveredMarker.point.x_m),
                      numberValue(hoveredMarker.point.y_m),
                      coordinateOrigin,
                    )}
                  </p>
                  <p className="m-0 text-xs text-muted-foreground">
                    Altitude {numberValue(hoveredMarker.point.z_m)?.toFixed(1) ?? "—"} m ·{" "}
                    {hoveredMarker.point.reached === true ? "Reached" : "Not reached"}
                  </p>
                  {asRecords(hoveredMarker.point.actions).length ? (
                    <p className="m-0 text-xs text-muted-foreground">
                      Actions ·{" "}
                      {asRecords(hoveredMarker.point.actions)
                        .map((action) => textValue(action.label, textValue(action.kind)))
                        .join(", ")}
                    </p>
                  ) : null}
                </div>
              ) : (
                <div className="flex flex-col gap-1">
                  <p className="m-0 text-sm font-medium">{hoveredMarker.label}</p>
                  <p className="m-0 text-xs text-muted-foreground">
                    Detection result ·{" "}
                    {hoveredMarker.item.saved_as_rescue_location === true ? "Saved location" : "Not saved"}
                  </p>
                  {numberValue(hoveredMarker.item.confidence) !== null ? (
                    <p className="m-0 text-xs text-muted-foreground">
                      Confidence · {(numberValue(hoveredMarker.item.confidence)! * 100).toFixed(0)}%
                    </p>
                  ) : null}
                  {textValue(hoveredMarker.item.model_name || hoveredMarker.item.model_id) ? (
                    <p className="m-0 text-xs text-muted-foreground">
                      Model ·{" "}
                      {textValue(
                        asRecord(modelForId(report, textValue(hoveredMarker.item.model_id))).name,
                        textValue(hoveredMarker.item.model_name, textValue(hoveredMarker.item.model_id)),
                      )}
                    </p>
                  ) : null}
                </div>
              )}
            </div>
          ) : null}
        </div>
      </figure>
    </DetailSection>
  );
}
