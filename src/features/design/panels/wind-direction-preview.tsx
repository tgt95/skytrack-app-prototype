import { useEffect, useMemo, useState, type RefObject } from "react";
import type { CameraViewSource } from "@/shared/camera-view-basis";
import { useWindPreviewCamera } from "./use-wind-preview-camera";
import { useWindPreviewVersion } from "@/shared/dev-scenario-state";
import { Switch, SwitchThumb } from "skytrack-ui/switch";
import { meteorologicalFromAzimuthToEnuPushTo } from "@/domain/mission-model";
import {
  CENTER,
  createWindPreviewProjection,
  pointAlongPolyline,
  SHOW_COORDINATE_AXES,
  SHOW_WIND_ANGLE_FACE,
  SPHERE_RADIUS,
  WIND_ARROW_COUNT,
} from "./wind-direction-preview-geometry";

interface WindDirectionPreviewProps {
  sceneRef: RefObject<CameraViewSource | null>;
  windFromDeg: number;
  elevationDeg: number;
  speedMS: number;
  useEnuFrame: boolean;
  onUseEnuFrameChange: (useEnuFrame: boolean) => void;
}

export function WindDirectionPreview({
  sceneRef,
  windFromDeg,
  elevationDeg,
  speedMS,
  useEnuFrame,
  onUseEnuFrameChange,
}: WindDirectionPreviewProps) {
  const { version } = useWindPreviewVersion();
  const legacy = version === "legacy";
  const camera = useWindPreviewCamera(sceneRef);
  const { project, pointAtElevation, pointAtCompassBearing, projectWindAngleFace, projectWindAngleVolume, sectorPath } =
    useMemo(() => createWindPreviewProjection(camera), [camera]);
  const horizon = Array.from({ length: 97 }, (_, index) => pointAtCompassBearing((index * 360) / 96));
  const compassLabels = [
    { label: "N", point: pointAtCompassBearing(0, 1.12) },
    { label: "E", point: pointAtCompassBearing(90, 1.12) },
    { label: "S", point: pointAtCompassBearing(180, 1.12) },
    { label: "W", point: pointAtCompassBearing(270, 1.12) },
  ];
  const [motionAllowed, setMotionAllowed] = useState(true);
  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: no-preference)");
    const syncPreference = () => setMotionAllowed(preference.matches);
    syncPreference();
    preference.addEventListener("change", syncPreference);
    return () => preference.removeEventListener("change", syncPreference);
  }, []);

  const pushToAzimuthDeg = meteorologicalFromAzimuthToEnuPushTo(windFromDeg);
  const displayedAzimuthDeg = useEnuFrame ? pushToAzimuthDeg : windFromDeg;
  const pushToBearingDeg = (90 - pushToAzimuthDeg + 360) % 360;
  const isVerticalFlow = Math.abs(elevationDeg) === 90;
  const elevation = (elevationDeg * Math.PI) / 180;
  const target = pointAtElevation(pushToBearingDeg, elevation);
  // Legacy schematic keeps its incoming leg on the horizon; both use the live camera.
  const source = legacy
    ? pointAtCompassBearing(windFromDeg)
    : { x: 2 * CENTER.x - target.x, y: 2 * CENTER.y - target.y };
  const windAngleFace = projectWindAngleFace(windFromDeg);
  const windPathPoints = [source, CENTER, target];
  const windPath = windPathPoints.map((point, index) => `${index === 0 ? "M" : "L"}${point.x},${point.y}`).join(" ");
  const xAxisTarget = project(1, 0, 0);
  const yAxisTarget = project(0, 1, 0);
  const zAxisTarget = project(0, 0, 1);
  const bearingArcStart = useEnuFrame ? 90 : 0;
  const bearingArcSweep = useEnuFrame ? displayedAzimuthDeg : windFromDeg;
  const bearingArcDirection = useEnuFrame ? -1 : 1;
  const bearingArcSteps = Math.max(24, Math.ceil(bearingArcSweep / 5));
  const bearingAngles = Array.from(
    { length: bearingArcSteps + 1 },
    (_, index) => bearingArcStart + (bearingArcDirection * bearingArcSweep * index) / bearingArcSteps,
  );
  const bearingArc = bearingAngles.map((angle) => pointAtCompassBearing(angle));
  const angleVolume =
    isVerticalFlow || legacy ? null : projectWindAngleVolume(bearingAngles, useEnuFrame ? elevation : -elevation);
  const bearingSector = sectorPath(bearingArc);
  const bearingLabelAngle = bearingArcStart + (bearingArcDirection * bearingArcSweep) / 2;
  const bearingLabel = pointAtCompassBearing((bearingLabelAngle + 360) % 360, 0.74);
  const elevationArc = Array.from({ length: 17 }, (_, index) =>
    pointAtElevation(pushToBearingDeg, (elevation * index) / 16),
  );
  const elevationSector = sectorPath(elevationArc);
  const elevationLabelAngle = elevation * 0.5;
  const elevationLabel = pointAtElevation(pushToBearingDeg, elevationLabelAngle, 0.58);
  const elevationLabelText = `${elevationDeg > 0 ? "+" : ""}${elevationDeg}°`;
  const durationSeconds = Math.min(6, Math.max(0.45, 1.4 * (6 / Math.max(speedMS, 0.1))));
  const windArrows = Array.from({ length: WIND_ARROW_COUNT }, (_, index) => ({
    index,
    point: pointAlongPolyline(windPathPoints, (index + 0.5) / WIND_ARROW_COUNT),
  }));
  return (
    <div className="flex flex-col gap-1">
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex min-w-0 items-center justify-between gap-3">
          <div className="group-data-disabled/field:cursor-not-allowed group-data-disabled/field:opacity-50 min-w-0 text-sm leading-normal font-medium text-muted-foreground">
            Wind direction preview
          </div>
          <div className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
            <span className="text-xs text-muted-foreground">FROM North</span>
            <Switch
              checked={useEnuFrame}
              onCheckedChange={onUseEnuFrameChange}
              size="sm"
              aria-label="Show ENU TO azimuth instead of FROM North bearing"
              data-testid="ms-wind-preview-enu-toggle"
            >
              <SwitchThumb />
            </Switch>
            <span className="text-xs text-muted-foreground">ENU TO</span>
          </div>
        </div>
        <span className="self-end text-xs text-muted-foreground" data-testid="ms-wind-preview-angles">
          {isVerticalFlow ? "Azimuth —" : `${displayedAzimuthDeg}° ${useEnuFrame ? "TO" : "FROM"}`} / {elevationDeg}°
          flow
        </span>
      </div>
      <section
        className="box-border flex w-full min-w-0 flex-col gap-2 overflow-hidden rounded-(--radius) border border-border p-3"
        aria-label="Wind direction preview"
        data-testid="ms-wind-direction-preview"
        data-preview-version={version}
      >
        <svg
          viewBox="0 0 320 280"
          className="mx-auto block h-auto max-h-64 w-full max-w-80 text-muted-foreground"
          role="img"
          aria-label={
            isVerticalFlow
              ? `Wind flows vertically ${elevationDeg > 0 ? "upward" : "downward"}. Horizontal azimuth is undefined. Flow elevation is ${elevationDeg} degrees.`
              : useEnuFrame
                ? `Wind flows toward an ENU azimuth of ${displayedAzimuthDeg} degrees counter-clockwise from East. Flow elevation is ${elevationDeg} degrees.`
                : `Wind comes from ${windFromDeg} degrees clockwise from true North and flows toward ${(windFromDeg + 180) % 360} degrees. Flow elevation is ${elevationDeg} degrees.`
          }
        >
          <defs>
            <clipPath id="ms-wind-sphere-clip">
              <circle cx={CENTER.x} cy={CENTER.y} r={SPHERE_RADIUS} />
            </clipPath>
            <marker
              id="ms-wind-direction-arrow"
              markerWidth="12"
              markerHeight="12"
              refX="12"
              refY="6"
              orient="auto"
              markerUnits="userSpaceOnUse"
            >
              <path d="M0,0 L12,6 L0,12 Z" fill="var(--primary)" />
            </marker>
            <marker
              id="ms-wind-axis-arrow"
              markerWidth="5"
              markerHeight="5"
              refX="4.5"
              refY="2.5"
              orient="auto"
              markerUnits="userSpaceOnUse"
            >
              <path d="M0,0 L5,2.5 L0,5 Z" fill="var(--foreground)" />
            </marker>
          </defs>

          <g transform="translate(160 140) scale(1.35) translate(-160 -104)">
            {SHOW_WIND_ANGLE_FACE && !isVerticalFlow ? (
              <polyline
                points={windAngleFace.map(({ x, y }) => `${x},${y}`).join(" ")}
                fill="none"
                stroke="currentColor"
                strokeDasharray="3 4"
                strokeWidth="0.75"
                strokeOpacity="0.25"
              />
            ) : null}
            <circle
              cx={CENTER.x}
              cy={CENTER.y}
              r={SPHERE_RADIUS}
              fill="none"
              stroke="currentColor"
              strokeWidth="0.75"
              strokeOpacity="0.25"
            />
            <polyline
              points={horizon.map(({ x, y }) => `${x},${y}`).join(" ")}
              fill="none"
              stroke="currentColor"
              strokeWidth="0.75"
              strokeOpacity="0.25"
            />
            {SHOW_COORDINATE_AXES ? (
              <g aria-hidden="true" fill="none" stroke="var(--foreground)" strokeWidth="0.75" strokeOpacity="0.25">
                <line
                  x1={CENTER.x}
                  y1={CENTER.y}
                  x2={xAxisTarget.x}
                  y2={xAxisTarget.y}
                  markerEnd="url(#ms-wind-axis-arrow)"
                />
                <line
                  x1={CENTER.x}
                  y1={CENTER.y}
                  x2={yAxisTarget.x}
                  y2={yAxisTarget.y}
                  markerEnd="url(#ms-wind-axis-arrow)"
                />
                <line
                  x1={CENTER.x}
                  y1={CENTER.y}
                  x2={zAxisTarget.x}
                  y2={zAxisTarget.y}
                  markerEnd="url(#ms-wind-axis-arrow)"
                />
              </g>
            ) : null}
            {angleVolume ? (
              <g aria-hidden="true" data-testid="ms-wind-angle-volume" pointerEvents="none">
                <path d={angleVolume.surface} fill="var(--primary)" fillOpacity="0.1" fillRule="nonzero" />
                <path
                  d={angleVolume.outline}
                  fill="none"
                  stroke="var(--primary)"
                  strokeOpacity="0.25"
                  strokeWidth="0.6"
                  strokeLinejoin="round"
                />
              </g>
            ) : null}
            {!isVerticalFlow ? <path d={bearingSector} fill="var(--primary)" fillOpacity="0.12" /> : null}
            <path d={elevationSector} fill="var(--chart-2)" fillOpacity="0.12" />
            {!isVerticalFlow ? (
              <polyline
                points={bearingArc.map(({ x, y }) => `${x},${y}`).join(" ")}
                fill="none"
                stroke="var(--border)"
                strokeDasharray="3 4"
                strokeWidth="0.75"
                strokeOpacity="1"
              />
            ) : null}
            <polyline
              points={elevationArc.map(({ x, y }) => `${x},${y}`).join(" ")}
              fill="none"
              stroke="var(--border)"
              strokeDasharray="3 4"
              strokeWidth="0.75"
              strokeOpacity="1"
            />
            <path
              d={windPath}
              fill="none"
              stroke="var(--primary)"
              strokeWidth="1.5"
              markerEnd="url(#ms-wind-direction-arrow)"
            />
            {speedMS > 0 ? (
              <g clipPath="url(#ms-wind-sphere-clip)" aria-hidden="true">
                {windArrows.map(({ index, point }) =>
                  point ? (
                    <g
                      key={`wind-arrow-${index}`}
                      opacity={0.82}
                      transform={motionAllowed ? undefined : `translate(${point.x} ${point.y}) rotate(${point.angle})`}
                    >
                      <path d="M-3,-2.5 L3,0 L-3,2.5 Z" fill="var(--primary)" />
                      {motionAllowed ? (
                        <animateMotion
                          path={windPath}
                          rotate="auto"
                          dur={`${durationSeconds}s`}
                          begin={`${-(durationSeconds * index) / WIND_ARROW_COUNT}s`}
                          repeatCount="indefinite"
                        />
                      ) : null}
                    </g>
                  ) : null,
                )}
              </g>
            ) : null}
            <circle cx={source.x} cy={source.y} r="4" fill="var(--card)" stroke="var(--primary)" strokeWidth="2" />
            {!isVerticalFlow ? (
              <text
                x={bearingLabel.x}
                y={bearingLabel.y}
                textAnchor="middle"
                className="fill-primary text-[9px] font-semibold"
              >
                {displayedAzimuthDeg}°
              </text>
            ) : null}
            <text
              x={elevationLabel.x + (elevationLabel.x > CENTER.x ? 8 : -8)}
              y={elevationLabel.y - 5}
              textAnchor={elevationLabel.x > CENTER.x ? "start" : "end"}
              fill="var(--chart-2)"
              className="text-[9px] font-semibold"
            >
              {elevationLabelText}
            </text>
            <circle cx={CENTER.x} cy={CENTER.y} r="4" fill="currentColor" />
            {SHOW_COORDINATE_AXES ? (
              <>
                <text
                  x={xAxisTarget.x + 5}
                  y={xAxisTarget.y - 8}
                  className="fill-muted-foreground text-[9px] font-medium"
                >
                  X
                </text>
                <text
                  x={yAxisTarget.x - 18}
                  y={yAxisTarget.y - 10}
                  textAnchor="end"
                  className="fill-muted-foreground text-[9px] font-medium"
                >
                  Y
                </text>
                <text
                  x={zAxisTarget.x + 5}
                  y={zAxisTarget.y + 18}
                  textAnchor="middle"
                  className="fill-muted-foreground text-[9px] font-medium"
                >
                  Z
                </text>
              </>
            ) : null}
            {compassLabels.map(({ label, point }) => (
              <text
                key={label}
                x={point.x}
                y={point.y + 4}
                textAnchor="middle"
                className="fill-muted-foreground text-xs sub-heading"
                data-compass-direction={label}
              >
                {label}
              </text>
            ))}
          </g>
        </svg>
      </section>
    </div>
  );
}
