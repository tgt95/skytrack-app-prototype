import { BuildingIcon, CameraIcon } from "@phosphor-icons/react";
import { type JsonRecord, asRecords, numberValue, textValue } from "./mission-insights-report-data";
import { localPoint } from "./mission-insights-report-flight-path-detail";
import { type MapHover, type MapLayer } from "./mission-insights-report-flight-path-map-types";
import { FlightPathMapRoute } from "./mission-insights-report-flight-path-map-route";

type Point = [number, number];
type MapSceneProps = {
  layers: Record<MapLayer, boolean>;
  avoidPolygons: Point[][];
  displayedPolygons: Point[][];
  field: JsonRecord;
  padPoint: Point | null;
  mapPoint: (point: Point) => readonly [number, number];
  waypoints: JsonRecord[];
  altitudeSamples: { coordinates: Point; altitude: number }[];
  minPathAltitude: number;
  maxPathAltitude: number;
  altitudePalette: string[];
  selectedCaptureId: string | null;
  captures: { item: ReturnType<typeof import("./mission-insights-report-data").sampleMedia>[number]; point: Point }[];
  detections: { item: JsonRecord; label: string; point: Point }[];
  touchdownPoint: Point | null;
  lastPositionPoint: Point | null;
  primaryDiagnostic: JsonRecord;
  first: readonly [number, number] | null;
  last: readonly [number, number] | null;
  setHoveredMarker: (hover: MapHover | null) => void;
  onSelectCapture: (id: string) => void;
  onSelectDiagnostic: () => void;
};

export function FlightPathMapScene({
  layers,
  avoidPolygons,
  displayedPolygons,
  field,
  padPoint,
  mapPoint,
  waypoints,
  altitudeSamples,
  selectedCaptureId,
  minPathAltitude,
  maxPathAltitude,
  altitudePalette,
  captures,
  detections,
  touchdownPoint,
  lastPositionPoint,
  primaryDiagnostic,
  first,
  last,
  setHoveredMarker,
  onSelectCapture,
  onSelectDiagnostic,
}: MapSceneProps) {
  return (
    <svg
      className="absolute inset-0 size-full"
      viewBox="0 0 100 60"
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label={`Top-down flight map${
        layers.avoids ? `, ${avoidPolygons.length} Avoid zones` : ""
      }${layers.areas ? ", Areas" : ""}${
        layers.route ? ", flight path" : ""
      }, pad${layers.waypoints ? ", waypoints" : ""}${layers.captures ? ", image captures" : ""}${
        layers.detections && detections.length ? ", detections" : ""
      }, and endpoint`}
    >
      <desc>
        Top-down map with Avoid zones, Areas, path, pad, waypoints, captures
        {detections.length ? ", detections," : ","} and endpoint.
      </desc>
      {layers.avoids
        ? avoidPolygons.map((avoid, index) => (
            <polygon
              key={`avoid-${index}`}
              points={avoid.map((point) => mapPoint(point).join(",")).join(" ")}
              fill="var(--destructive)"
              fillOpacity="0.32"
              stroke="var(--destructive)"
              strokeWidth="0.7"
              vectorEffect="non-scaling-stroke"
            >
              <title>{textValue(asRecords(field.avoids)[index]?.label, "Avoid zone")}</title>
            </polygon>
          ))
        : null}
      {layers.areas
        ? displayedPolygons.map((area, index) =>
            area.length > 2 ? (
              <polygon
                key={`area-${index}`}
                points={area.map((point) => mapPoint(point).join(",")).join(" ")}
                fill="var(--primary)"
                fillOpacity="0.08"
                stroke="var(--primary)"
                strokeWidth="0.8"
                vectorEffect="non-scaling-stroke"
              />
            ) : null,
          )
        : null}
      {padPoint
        ? (() => {
            const [x, y] = mapPoint(padPoint);
            return (
              <circle cx={x} cy={y} r="1.2" fill="var(--background)" stroke="var(--foreground)" strokeWidth="0.4">
                <title>Landing pad</title>
              </circle>
            );
          })()
        : null}
      {layers.route && waypoints.length > 1 ? (
        <polyline
          points={waypoints
            .flatMap((point) => {
              const coordinates = localPoint(point);
              return coordinates ? [mapPoint(coordinates).join(",")] : [];
            })
            .join(" ")}
          fill="none"
          stroke="var(--info)"
          strokeWidth="1.2"
          vectorEffect="non-scaling-stroke"
        >
          <title>Planned route through defined waypoints</title>
        </polyline>
      ) : null}
      <FlightPathMapRoute
        layers={layers}
        altitudeSamples={altitudeSamples}
        minPathAltitude={minPathAltitude}
        maxPathAltitude={maxPathAltitude}
        altitudePalette={altitudePalette}
        mapPoint={mapPoint}
      />
      {layers.waypoints
        ? waypoints.map((point, index) => {
            const coordinates = localPoint(point);
            if (!coordinates) return null;
            const [x, y] = mapPoint(coordinates);
            const isCapturePoint = asRecords(point.actions).some((action) => action.kind === "photo");
            return (
              <g
                key={`waypoint-${index}`}
                tabIndex={0}
                role="img"
                aria-label={`Waypoint ${numberValue(point.index) ?? index + 1}, ${
                  numberValue(point.z_m)?.toFixed(1) ?? "unknown"
                } metres altitude${isCapturePoint ? ", photo capture" : ""}`}
                onMouseEnter={() =>
                  setHoveredMarker({
                    kind: "waypoint",
                    point,
                    index,
                    x,
                    y,
                  })
                }
                onFocus={() =>
                  setHoveredMarker({
                    kind: "waypoint",
                    point,
                    index,
                    x,
                    y,
                  })
                }
                onBlur={() => setHoveredMarker(null)}
                className="cursor-pointer outline-none focus-visible:drop-shadow-[0_0_2px_var(--ring)]"
              >
                <circle cx={x} cy={y} r="1.5" fill="transparent" pointerEvents="all" />
                <circle
                  cx={x}
                  cy={y}
                  r="0.82"
                  fill={point.reached === true ? "var(--success)" : "var(--background)"}
                  stroke={point.reached === true ? "var(--background)" : "var(--warning)"}
                  strokeWidth="0.25"
                >
                  <title>
                    Waypoint {numberValue(point.index) ?? index + 1}
                    {isCapturePoint ? " · Photo capture" : ""}
                  </title>
                </circle>
                <text
                  x={x + 1.05}
                  y={y + 1.65}
                  fill="var(--foreground)"
                  stroke="var(--background)"
                  strokeWidth="0.45"
                  paintOrder="stroke"
                  fontSize="1.35"
                  fontWeight="600"
                >
                  {numberValue(point.index) ?? index + 1}
                </text>
              </g>
            );
          })
        : null}
      {layers.captures
        ? captures.map(({ item, point }) => {
            const [x, y] = mapPoint(point);
            const selected = item.id === selectedCaptureId;
            return (
              <g
                key={item.id}
                role="button"
                tabIndex={0}
                aria-label={`Select capture ${item.name} at ${item.captureTime?.toFixed(1) ?? "unknown"} seconds`}
                onMouseEnter={() => setHoveredMarker({ kind: "capture", item, x, y })}
                onFocus={() => setHoveredMarker({ kind: "capture", item, x, y })}
                onBlur={() => setHoveredMarker(null)}
                onClick={() => onSelectCapture(item.id)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onSelectCapture(item.id);
                  }
                }}
                className="cursor-pointer outline-none focus-visible:drop-shadow-[0_0_2px_var(--ring)]"
              >
                <circle cx={x} cy={y} r="1.5" fill="transparent" pointerEvents="all" />
                <circle
                  cx={x}
                  cy={y}
                  r={selected ? "1.05" : "0.9"}
                  fill={item.availability === "local" ? "var(--warning)" : "var(--background)"}
                  stroke={selected ? "var(--ring)" : "var(--warning)"}
                  strokeWidth={selected ? "0.5" : "0.3"}
                  strokeDasharray={item.availability === "local" ? undefined : "0.45 0.3"}
                />
                <CameraIcon
                  x={x - 0.55}
                  y={y - 0.55}
                  width="1.1"
                  height="1.1"
                  weight="fill"
                  aria-hidden="true"
                  style={{
                    color: item.availability === "local" ? "var(--background)" : "var(--warning)",
                  }}
                />
                <title>{item.name} capture</title>
              </g>
            );
          })
        : null}
      {layers.detections
        ? detections.map(({ item, label, point }, index) => {
            const [x, y] = mapPoint(point);
            const saved = item.saved_as_rescue_location === true;
            const isBuilding = label.toLowerCase() === "building";
            return (
              <g
                key={`${label}-${index}`}
                tabIndex={0}
                role="img"
                aria-label={`${label} detection${saved ? ", saved" : ""}`}
                onMouseEnter={() =>
                  setHoveredMarker({
                    kind: "detection",
                    item,
                    label,
                    x,
                    y,
                  })
                }
                onFocus={() =>
                  setHoveredMarker({
                    kind: "detection",
                    item,
                    label,
                    x,
                    y,
                  })
                }
                onBlur={() => setHoveredMarker(null)}
                className="cursor-pointer outline-none focus-visible:drop-shadow-[0_0_2px_var(--ring)]"
              >
                <circle cx={x} cy={y} r="1.5" fill="transparent" pointerEvents="all" />
                <rect
                  x={x - 0.58}
                  y={y - 0.58}
                  width="1.16"
                  height="1.16"
                  fill={saved ? "var(--destructive)" : isBuilding ? "var(--warning)" : "var(--background)"}
                  stroke={saved ? "var(--destructive)" : "var(--warning)"}
                  strokeWidth="0.2"
                  strokeDasharray={saved ? undefined : "0.4 0.25"}
                />
                {isBuilding ? (
                  <BuildingIcon
                    x={x - 0.8}
                    y={y - 0.8}
                    width="1.6"
                    height="1.6"
                    weight="fill"
                    aria-hidden="true"
                    style={{ color: "var(--background)" }}
                  />
                ) : null}
                <title>
                  {label} · {saved ? "saved" : "not saved"}
                </title>
              </g>
            );
          })
        : null}
      {touchdownPoint
        ? (() => {
            const [x, y] = mapPoint(touchdownPoint);
            return (
              <path
                d={`M ${x} ${y - 1.4} L ${x - 1.2} ${y + 1} L ${x + 1.2} ${y + 1} Z`}
                fill="var(--success)"
                stroke="var(--background)"
                strokeWidth="0.25"
              >
                <title>Touchdown</title>
              </path>
            );
          })()
        : null}
      {lastPositionPoint && Object.keys(primaryDiagnostic).length > 0
        ? (() => {
            const [x, y] = mapPoint(lastPositionPoint);
            const code = textValue(primaryDiagnostic.code, "Last position");
            const time = numberValue(primaryDiagnostic.time_s);
            return (
              <g
                role="button"
                tabIndex={0}
                aria-label={`Select diagnostic ${code}${time === null ? "" : ` at ${time.toFixed(1)} seconds`}`}
                onClick={onSelectDiagnostic}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onSelectDiagnostic();
                  }
                }}
                className="cursor-pointer outline-none focus-visible:drop-shadow-[0_0_2px_var(--ring)]"
              >
                <circle cx={x} cy={y} r="1.2" fill="var(--destructive)" stroke="var(--background)" strokeWidth="0.3" />
                <text x={x + 1.4} y={y - 1.2} fill="var(--destructive)" fontSize="2.2">
                  {code}
                </text>
                <title>
                  {code}
                  {time === null ? "" : ` at ${time.toFixed(1)} s`}
                </title>
              </g>
            );
          })()
        : null}
      {first ? (
        <circle cx={first[0]} cy={first[1]} r="1.25" fill="var(--success)" stroke="var(--background)" strokeWidth="0.3">
          <title>Start</title>
        </circle>
      ) : null}
      {last ? (
        <circle
          cx={last[0]}
          cy={last[1]}
          r="1.25"
          fill="var(--foreground)"
          stroke="var(--background)"
          strokeWidth="0.3"
        >
          <title>End</title>
        </circle>
      ) : null}
    </svg>
  );
}
