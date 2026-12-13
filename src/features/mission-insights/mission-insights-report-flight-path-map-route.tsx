import { type MapLayer } from "./mission-insights-report-flight-path-map-types";

type Point = [number, number];
type AltitudeSample = { coordinates: Point; altitude: number };

export function FlightPathMapRoute({
  layers,
  altitudeSamples,
  minPathAltitude,
  maxPathAltitude,
  altitudePalette,
  mapPoint,
}: {
  layers: Record<MapLayer, boolean>;
  altitudeSamples: AltitudeSample[];
  minPathAltitude: number;
  maxPathAltitude: number;
  altitudePalette: string[];
  mapPoint: (point: Point) => readonly [number, number];
}) {
  return (
    <>
      {layers.route && layers.altitude ? (
        altitudeSamples.slice(1).map((point, index) => {
          const previous = altitudeSamples[index];
          if (!previous) return null;
          const start = mapPoint(previous.coordinates);
          const end = mapPoint(point.coordinates);
          const ratio =
            maxPathAltitude > minPathAltitude
              ? (point.altitude - minPathAltitude) / (maxPathAltitude - minPathAltitude)
              : 0;
          const bucket = Math.min(altitudePalette.length - 1, Math.floor(ratio * altitudePalette.length));
          const color = altitudePalette[bucket];
          if (!color) return null;
          return (
            <line
              key={`map-path-${index}`}
              x1={start[0]}
              y1={start[1]}
              x2={end[0]}
              y2={end[1]}
              stroke={color}
              strokeWidth="1.2"
              vectorEffect="non-scaling-stroke"
            >
              <title>{point.altitude.toFixed(1)} m altitude</title>
            </line>
          );
        })
      ) : layers.route ? (
        altitudeSamples.length > 1 ? (
          <polyline
            points={altitudeSamples.map((point) => mapPoint(point.coordinates).join(",")).join(" ")}
            fill="none"
            stroke="var(--info)"
            strokeWidth="1.2"
            vectorEffect="non-scaling-stroke"
          />
        ) : null
      ) : null}
    </>
  );
}
