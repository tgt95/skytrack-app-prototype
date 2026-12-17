import { Button } from "skytrack-ui/button";
import { computeScaleFromTwoPoints } from "@/domain/world-management";
import type { WorldCalibrationInspectorProps } from "./world-calibration-inspector-types";
import { formatPoint, InspectorGroup, NumericField, RangeField } from "./world-calibration-inspector-controls";

function PointRow({ index, label, value, active }: { index: 1 | 2; label: string; value?: string; active: boolean }) {
  return (
    <div className="flex min-w-0 items-center justify-between gap-3 text-sm">
      <div className="flex shrink-0 items-center gap-2.5">
        <span
          className={[
            "inline-flex size-5 shrink-0 items-center justify-center rounded-full text-xs font-medium",
            active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
          ].join(" ")}
        >
          {index}
        </span>
        <span className="text-muted-foreground">{label}</span>
      </div>
      <span
        className={[
          "min-w-0 truncate text-right tabular-nums",
          value ? "font-medium text-foreground" : "text-foreground",
        ].join(" ")}
      >
        {value ?? "Not selected"}
      </span>
    </div>
  );
}

export function WorldCalibrationScalePanel({
  params,
  scalePoints,
  scalePointTarget,
  realDistance,
  manualScaleFactor,
  readOnly = false,
  onPickScalePoint,
  onRealDistanceChange,
  onManualScaleFactorChange,
}: WorldCalibrationInspectorProps) {
  const pointA = scalePoints[0];
  const pointB = scalePoints[1];
  const measured = pointA && pointB ? computeScaleFromTwoPoints(pointA, pointB, realDistance) : null;
  const pickingB = Boolean(pointA && !pointB && scalePointTarget === 1);
  const pickLabel = pointA && pointB ? "Re-pick" : pickingB ? "Pick B" : "Pick";
  const scaled = {
    x: params.bboxM.x * params.scale,
    y: params.bboxM.y * params.scale,
    z: params.bboxM.z * params.scale,
  };

  return (
    <div className="flex flex-col gap-0">
      <InspectorGroup title="Measure on 3D model">
        <p className="m-0 text-sm text-muted-foreground">Pick two points on the terrain to estimate distance.</p>
        <div className="overflow-hidden rounded-(--radius) border border-border bg-card-nested">
          <div className="flex items-stretch justify-between gap-3 p-3.5 bg-card">
            <div className="flex min-w-0 flex-1 flex-col">
              <PointRow
                index={1}
                label="Point A"
                value={pointA ? formatPoint(pointA) : undefined}
                active={scalePointTarget === 0 && !pointA}
              />
              <div className="ml-2.5 h-3.5 border-l border-dashed border-border" aria-hidden="true" />
              <PointRow
                index={2}
                label="Point B"
                value={pointB ? formatPoint(pointB) : undefined}
                active={scalePointTarget === 1 && !pointB}
              />
            </div>
            <div className="flex shrink-0 items-center border-l border-border pl-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={readOnly}
                onClick={() => onPickScalePoint(pickingB ? 1 : 0)}
                data-testid="world-scale-pick"
              >
                {pickLabel}
              </Button>
            </div>
          </div>
          <div className="flex items-center justify-between border-t border-border px-3.5 py-2.5 text-sm">
            <span className="text-muted-foreground">Model distance</span>
            <span className="font-medium text-foreground tabular-nums">
              {measured ? `${measured.measuredM.toFixed(2)} m` : "Not calculated"}
            </span>
          </div>
        </div>
      </InspectorGroup>

      <InspectorGroup title="Real-world distance">
        <div className="overflow-hidden rounded-(--radius) border border-border bg-card">
          <div className="p-3.5">
            <NumericField
              label="Real distance (optional)"
              value={realDistance}
              step="0.01"
              unit="m"
              disabled={readOnly}
              placeholder="Enter distance"
              onChange={onRealDistanceChange}
            />
          </div>
          <div className="flex items-center justify-between border-t border-border px-3.5 py-2.5 text-sm bg-card-nested">
            <span className="text-muted-foreground">Computed factor</span>
            <span className="font-medium text-foreground tabular-nums">
              {measured ? `${measured.factor.toFixed(4)}×` : "Not calculated"}
            </span>
          </div>
        </div>
        {measured && !manualScaleFactor ? (
          <p className="m-0 text-xs text-muted-foreground">Computed scale applies automatically.</p>
        ) : null}
      </InspectorGroup>

      <InspectorGroup title="Scale factor">
        <RangeField
          label="Uniform scale"
          value={params.scale}
          min={0.1}
          max={10}
          inputMin={0.01}
          inputMax={100}
          step={0.001}
          unit="×"
          disabled={readOnly}
          description="Applied uniformly to X, Y and Z axes in the SDF pose/scale parameters."
          onChange={onManualScaleFactorChange}
        />
        <div className="flex items-center justify-between border-t border-border pt-3 text-sm">
          <span className="text-sm font-medium">Scaled bounds</span>
          <span className="text-sm font-medium tabular-nums">
            {scaled.x.toFixed(1)} × {scaled.y.toFixed(1)} × {scaled.z.toFixed(1)} m
          </span>
        </div>
      </InspectorGroup>
    </div>
  );
}
