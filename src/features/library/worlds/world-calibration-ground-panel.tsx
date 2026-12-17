import { ArrowsInCardinalIcon, CrosshairIcon } from "@phosphor-icons/react";
import { Button } from "skytrack-ui/button";
import type { WorldCalibrationInspectorProps } from "./world-calibration-inspector-types";
import { InspectorGroup, RangeField } from "./world-calibration-inspector-controls";

export function WorldCalibrationGroundPanel({
  params,
  onChange,
  onCenterGround,
  readOnly = false,
}: WorldCalibrationInspectorProps) {
  return (
    <div className="flex flex-col gap-0">
      <InspectorGroup title="Position">
        <RangeField
          label="X"
          value={params.groundOffsetX ?? 0}
          min={-200}
          max={200}
          inputMin={-5000}
          inputMax={5000}
          step={0.1}
          unit="m"
          disabled={readOnly}
          onChange={(value) => onChange({ ...params, groundOffsetX: value })}
        />
        <RangeField
          label="Y"
          value={params.groundOffsetY ?? 0}
          min={-200}
          max={200}
          inputMin={-5000}
          inputMax={5000}
          step={0.1}
          unit="m"
          disabled={readOnly}
          onChange={(value) => onChange({ ...params, groundOffsetY: value })}
        />
        <RangeField
          label="Height (Z)"
          value={params.groundOffsetZ}
          min={-50}
          max={50}
          step={0.01}
          unit="m"
          disabled={readOnly}
          onChange={(value) => onChange({ ...params, groundOffsetZ: value })}
        />
      </InspectorGroup>
      <InspectorGroup title="Rotation">
        <RangeField
          label="Roll"
          value={params.groundRollDeg ?? 0}
          min={-180}
          max={180}
          step={0.1}
          unit="°"
          disabled={readOnly}
          onChange={(value) => onChange({ ...params, groundRollDeg: value })}
        />
        <RangeField
          label="Pitch"
          value={params.groundTiltDeg}
          min={-180}
          max={180}
          step={0.1}
          unit="°"
          disabled={readOnly}
          onChange={(value) => onChange({ ...params, groundTiltDeg: value })}
        />
        <RangeField
          label="Yaw"
          value={params.groundYawDeg ?? 0}
          min={-180}
          max={180}
          step={0.1}
          unit="°"
          disabled={readOnly}
          onChange={(value) => onChange({ ...params, groundYawDeg: value })}
        />
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Button
            variant="outline"
            disabled={readOnly}
            onClick={() => onChange({ ...params, groundOffsetZ: 0, groundRollDeg: 0, groundTiltDeg: 0 })}
          >
            <CrosshairIcon aria-hidden="true" /> Flatten to ground
          </Button>
          <Button
            variant="outline"
            disabled={readOnly}
            onClick={() => {
              if (onCenterGround) onCenterGround();
              else onChange({ ...params, groundOffsetX: 0, groundOffsetY: 0 });
            }}
            data-testid="world-ground-center-grid"
          >
            <ArrowsInCardinalIcon aria-hidden="true" /> Center on grid
          </Button>
        </div>
      </InspectorGroup>
    </div>
  );
}
