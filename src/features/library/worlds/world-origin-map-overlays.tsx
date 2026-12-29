import type { GeoAttribution } from "@/domain/mission-types";
import { latToWorldY, lonToWorldX } from "./world-origin-map-math";

export type WorldOriginMapFootprint =
  | {
      kind: "map-features";
      label: string;
      bounds: readonly [west: number, south: number, east: number, north: number];
      lineStyle: "solid";
    }
  | {
      kind: "terrain";
      label: string;
      bounds: readonly [west: number, south: number, east: number, north: number];
      lineStyle: "dashed";
    };

export interface WorldOriginMapSelection {
  displayName?: string;
  attribution?: GeoAttribution;
}

interface ProjectedFootprint {
  footprint: WorldOriginMapFootprint;
  left: number;
  top: number;
  width: number;
  height: number;
}

function formatRadius(radiusM: number): string {
  return radiusM >= 1000 ? `${Number((radiusM / 1000).toFixed(1))} km` : `${Math.round(radiusM)} m`;
}

export function WorldOriginMapOverlays({
  footprints = [],
  originSelected,
  originLat,
  originLon,
  coverageRadiusM,
  zoom,
  centerWorldX,
  centerWorldY,
  halfWidth,
  halfHeight,
}: {
  footprints?: readonly WorldOriginMapFootprint[];
  originSelected: boolean;
  originLat: number;
  originLon: number;
  coverageRadiusM?: number;
  zoom: number;
  centerWorldX: number;
  centerWorldY: number;
  halfWidth: number;
  halfHeight: number;
}) {
  const projectedFootprints: ProjectedFootprint[] = footprints.flatMap((footprint) => {
    const [west, south, east, north] = footprint.bounds;
    if (![west, south, east, north].every(Number.isFinite)) return [];
    const x1 = lonToWorldX(west, zoom) - centerWorldX + halfWidth;
    const x2 = lonToWorldX(east, zoom) - centerWorldX + halfWidth;
    const y1 = latToWorldY(north, zoom) - centerWorldY + halfHeight;
    const y2 = latToWorldY(south, zoom) - centerWorldY + halfHeight;
    return [
      {
        footprint,
        left: Math.min(x1, x2),
        top: Math.min(y1, y2),
        width: Math.max(2, Math.abs(x2 - x1)),
        height: Math.max(2, Math.abs(y2 - y1)),
      },
    ];
  });
  const hasCoverageRadius =
    originSelected && Number.isFinite(coverageRadiusM) && Boolean(coverageRadiusM && coverageRadiusM > 0);
  const scale = (2 * Math.PI * 6378137 * Math.cos((originLat * Math.PI) / 180)) / 256;
  const pinLeft = originSelected ? lonToWorldX(originLon, zoom) - centerWorldX + halfWidth : halfWidth;
  const pinTop = originSelected ? latToWorldY(originLat, zoom) - centerWorldY + halfHeight : halfHeight;
  const diameter = hasCoverageRadius && coverageRadiusM ? (2 * coverageRadiusM * 2 ** zoom) / scale : 0;

  return (
    <>
      {projectedFootprints.map(({ footprint, left, top, width, height }, index) => {
        const featureFootprint = footprint.kind === "map-features";
        const lineClass = footprint.lineStyle === "solid" ? "border-solid" : "border-dashed";
        return (
          <div
            key={`${footprint.kind}-${index}`}
            role="img"
            aria-label={`${footprint.label} extent`}
            data-testid={featureFootprint ? "map-feature-footprint" : "map-terrain-footprint"}
            className={[
              "pointer-events-none absolute z-10 rounded-(--radius) border-2",
              lineClass,
              featureFootprint ? "border-primary bg-primary/5" : "border-info bg-info/5",
            ].join(" ")}
            style={{ left, top, width, height }}
          >
            <span
              className={[
                "absolute left-1 top-1 whitespace-nowrap rounded-(--radius) border px-1.5 py-0.5 text-xs font-medium",
                "bg-background/75 dark:bg-background/70 backdrop-blur-sm",
                featureFootprint ? "border-primary text-primary" : "border-info text-info",
              ].join(" ")}
              aria-hidden="true"
            >
              {footprint.label}
            </span>
          </div>
        );
      })}
      {diameter > 0 ? (
        <>
          <div
            data-testid="terrain-coverage-circle"
            aria-hidden="true"
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 border-2 border-dotted border-warning bg-warning/10"
            style={{ left: pinLeft, top: pinTop, width: diameter, height: diameter }}
          />
          <span
            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-(--radius) border border-warning bg-background/75 px-1.5 py-0.5 text-xs font-medium text-warning backdrop-blur-sm dark:bg-background/70"
            style={{ left: pinLeft, top: pinTop - diameter / 2 }}
          >
            GEDTM30 · {formatRadius(coverageRadiusM ?? 0)}
          </span>
        </>
      ) : null}
    </>
  );
}
