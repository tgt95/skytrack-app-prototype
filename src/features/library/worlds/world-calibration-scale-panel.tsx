import { computeScaleFromTwoPoints } from "@/domain/world-management";
import type { WorldCalibrationInspectorProps } from "./world-calibration-inspector-types";
import { InspectorGroup, NumericField, PointCard, RangeField } from "./world-calibration-inspector-controls";

export function WorldCalibrationScalePanel({
  params,
  scalePoints,
  scalePointTarget,
  realDistance,
  manualScaleFactor,
  onPickScalePoint,
  onRealDistanceChange,
  onManualScaleFactorChange,
}: WorldCalibrationInspectorProps) {
  const pointA = scalePoints[0];
  const pointB = scalePoints[1];
  const measured = pointA && pointB ? computeScaleFromTwoPoints(pointA, pointB, realDistance) : null;
  const scaled = {
    x: params.bboxM.x * params.scale,
    y: params.bboxM.y * params.scale,
    z: params.bboxM.z * params.scale,
  };
  return (
    <div className="flex flex-col gap-0">
      <InspectorGroup title="Estimate on World">
        <p className="m-0 text-sm text-muted-foreground">
          Pick two landmarks on the terrain and enter their known distance.
        </p>
        <PointCard
          label="Point A"
          point={pointA}
          active={scalePointTarget === 0}
          onRepick={() => onPickScalePoint(0)}
        />
        <PointCard
          label="Point B"
          point={pointB}
          active={scalePointTarget === 1}
          onRepick={() => onPickScalePoint(1)}
        />
        <div className="flex items-center justify-between border-t border-border pt-3 text-sm">
          <span>Measured in model</span>
          <strong>{measured ? `${measured.measuredM.toFixed(2)} m` : "—"}</strong>
        </div>
      </InspectorGroup>
      <InspectorGroup title="Estimate on real World">
        <NumericField label="Real distance (m)" value={realDistance} step="0.01" onChange={onRealDistanceChange} />
        <div className="flex items-center justify-between border-t border-border pt-3 text-sm">
          <span>Computed factor</span>
          <strong>{measured ? `${measured.factor.toFixed(4)}×` : "Pick two points"}</strong>
        </div>
        {measured && !manualScaleFactor ? (
          <p className="m-0 text-xs text-muted-foreground">Scale factor follows the measured distance.</p>
        ) : null}
      </InspectorGroup>
      <InspectorGroup title="Scale factor">
        <NumericField
          label="Uniform scale factor"
          value={params.scale}
          step="0.0001"
          onChange={onManualScaleFactorChange}
        />
        <RangeField
          label="Scale"
          value={params.scale}
          min={0.1}
          max={2}
          step={0.001}
          unit="×"
          onChange={onManualScaleFactorChange}
        />
        <p className="m-0 text-xs text-muted-foreground">Applied uniformly to the X, Y and Z axes.</p>
        <div className="flex items-center justify-between border-t border-border pt-3 text-sm">
          <span>Scaled bounds</span>
          <strong>
            {scaled.x.toFixed(1)} × {scaled.y.toFixed(1)} × {scaled.z.toFixed(1)} m
          </strong>
        </div>
      </InspectorGroup>
    </div>
  );
}
