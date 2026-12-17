import { CrosshairIcon } from "@phosphor-icons/react";
import { Button } from "skytrack-ui/button";
import type { WorldCalibrationInspectorProps } from "./world-calibration-inspector-types";
import { InspectorGroup, RangeField } from "./world-calibration-inspector-controls";

export function WorldCalibrationGroundPanel({ params, onChange }: WorldCalibrationInspectorProps) {
  return (
    <div className="flex flex-col gap-0">
      <InspectorGroup title="Position">
        <RangeField
          label="Elevation (Z)"
          value={params.groundOffsetZ}
          min={-50}
          max={50}
          step={0.01}
          unit="m"
          onChange={(value) => onChange({ ...params, groundOffsetZ: value })}
        />
        <RangeField
          label="X"
          value={params.groundOffsetX ?? 0}
          min={-200}
          max={200}
          step={0.1}
          unit="m"
          onChange={(value) => onChange({ ...params, groundOffsetX: value })}
        />
        <RangeField
          label="Y"
          value={params.groundOffsetY ?? 0}
          min={-200}
          max={200}
          step={0.1}
          unit="m"
          onChange={(value) => onChange({ ...params, groundOffsetY: value })}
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
          onChange={(value) => onChange({ ...params, groundRollDeg: value })}
        />
        <RangeField
          label="Pitch"
          value={params.groundTiltDeg}
          min={-180}
          max={180}
          step={0.1}
          unit="°"
          onChange={(value) => onChange({ ...params, groundTiltDeg: value })}
        />
        <RangeField
          label="Yaw"
          value={params.groundYawDeg ?? 0}
          min={0}
          max={360}
          step={0.1}
          unit="°"
          onChange={(value) => onChange({ ...params, groundYawDeg: value })}
        />
        <div className="pt-1">
          <Button
            variant="outline"
            onClick={() => onChange({ ...params, groundOffsetZ: 0, groundRollDeg: 0, groundTiltDeg: 0 })}
          >
            <CrosshairIcon aria-hidden="true" /> Zero elevation &amp; tilt
          </Button>
        </div>
      </InspectorGroup>
    </div>
  );
}
