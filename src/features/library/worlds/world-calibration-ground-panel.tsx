import { ArrowsInCardinalIcon } from "@phosphor-icons/react";
import { Button } from "skytrack-ui/button";
import type { WorldCalibrationInspectorProps } from "./world-calibration-inspector-types";
import { InspectorGroup, RangeField } from "./world-calibration-inspector-controls";
import { WorldGroundAlignSection } from "./world-ground-align-section";

type GroundPanelProps = WorldCalibrationInspectorProps & { hasGlb?: boolean };

export function WorldCalibrationGroundPanel(props: GroundPanelProps) {
  const { params, onChange, onCenterGround, readOnly = false } = props;
  const rotate = (axis: "x" | "y" | "z", deg: number) => {
    if (props.onQuickAxisRotate) props.onQuickAxisRotate(axis, deg);
    else if (axis === "x") onChange({ ...params, groundRollDeg: (params.groundRollDeg ?? 0) + deg });
    else if (axis === "y") onChange({ ...params, groundTiltDeg: params.groundTiltDeg + deg });
    else onChange({ ...params, groundYawDeg: (params.groundYawDeg ?? 0) + deg });
  };
  return (
    <div className="flex flex-col gap-0">
      <WorldGroundAlignSection
        {...props}
        hasGlb={
          props.hasGlb ??
          Boolean(props.world.glbAssetId || props.world.glbFileName || (props.world.sourceType as string) === "glb")
        }
      />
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
          label="Roll (X)"
          value={params.groundRollDeg ?? 0}
          min={-180}
          max={180}
          step={0.1}
          unit="°"
          disabled={readOnly}
          onChange={(value) => onChange({ ...params, groundRollDeg: value })}
        />
        <RangeField
          label="Pitch (Y)"
          value={params.groundTiltDeg}
          min={-180}
          max={180}
          step={0.1}
          unit="°"
          disabled={readOnly}
          onChange={(value) => onChange({ ...params, groundTiltDeg: value })}
        />
        <RangeField
          label="Yaw (Z)"
          value={params.groundYawDeg ?? 0}
          min={-180}
          max={180}
          step={0.1}
          unit="°"
          disabled={readOnly}
          onChange={(value) => onChange({ ...params, groundYawDeg: value })}
        />
        <div className="flex flex-wrap gap-2">
          {(
            [
              [-90, "x", "-90° X"],
              [90, "x", "+90° X"],
              [-90, "y", "-90° Y"],
              [90, "y", "+90° Y"],
              [180, "x", "Flip 180°"],
            ] as const
          ).map(([deg, axis, label]) => (
            <Button key={label} size="sm" variant="outline" disabled={readOnly} onClick={() => rotate(axis, deg)}>
              {label}
            </Button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 pt-1">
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
