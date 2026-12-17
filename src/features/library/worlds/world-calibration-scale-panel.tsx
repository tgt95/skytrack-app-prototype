import { computeScaleFromTwoPoints } from "@/domain/world-management";
import type { WorldCalibrationInspectorProps } from "./world-calibration-inspector-types";
import { InspectorGroup, NumericField, PointCard } from "./world-calibration-inspector-controls";

export function WorldCalibrationScalePanel({
  scalePoints,
  scalePointTarget,
  realDistance,
  manualScaleFactor,
  onPickScalePoint,
  onRealDistanceChange,
}: WorldCalibrationInspectorProps) {
  const pointA = scalePoints[0];
  const pointB = scalePoints[1];
  const measured = pointA && pointB ? computeScaleFromTwoPoints(pointA, pointB, realDistance) : null;
  return (
    <div className="flex flex-col gap-0">
      <InspectorGroup title="Measure on 3D model">
        <p className="m-0 text-sm text-muted-foreground">
          Pick two landmarks on the 3D mesh to measure their model distance.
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
          <span>Model distance</span>
          <strong>{measured ? `${measured.measuredM.toFixed(2)} m` : "—"}</strong>
        </div>
      </InspectorGroup>
      <InspectorGroup title="Real-world distance">
        <NumericField
          label="Known distance"
          value={realDistance}
          step="0.01"
          unit="m"
          onChange={onRealDistanceChange}
        />
        <div className="flex items-center justify-between border-t border-border pt-3 text-sm">
          <span>Computed factor</span>
          <strong>{measured ? `${measured.factor.toFixed(4)}×` : "Pick two points"}</strong>
        </div>
        {measured && !manualScaleFactor ? (
          <p className="m-0 text-xs text-muted-foreground">
            Computed scale applies automatically; fine-tune in Location if needed.
          </p>
        ) : null}
      </InspectorGroup>
    </div>
  );
}
