import { CheckboxRoot } from "skytrack-ui/checkbox";
import { FieldDescription, FieldLabel, FieldRoot } from "skytrack-ui/field";
import {
  clampExclusionFloor,
  EXCLUSION_FLOOR_MAX,
  EXCLUSION_FLOOR_MIN,
  RULER_STEP,
} from "@/features/design/drawing/drawing-altitude-utils";
import { distanceFromDisplay, distanceToDisplay, distanceUnit, useMeasurementSystem } from "@/shared/measurement-units";
import SliderField from "./slider-field";

export interface ExclusionPlacementFieldsProps {
  mode: "surface" | "offset" | null;
  minimumGapM?: number;
  floorAltitudeM?: number;
  onModeChange: (mode: "surface" | "offset") => void;
  onMinimumGapChange?: (meters: number) => void;
  onFloorAltitudeChange?: (meters: number) => void;
  disabled?: boolean;
}

/** Controlled placement mode selector. Geometry and commit gating belong to the parent. */
export function ExclusionPlacementFields({
  mode,
  floorAltitudeM,
  onModeChange,
  onFloorAltitudeChange,
  disabled = false,
}: ExclusionPlacementFieldsProps) {
  const unitSystem = useMeasurementSystem();

  return (
    <div className="flex min-w-0 flex-col gap-3" data-testid="ms-exclusion-placement-fields">
      <FieldRoot className="gap-1.5" disabled={disabled}>
        <FieldLabel className="flex cursor-pointer items-center gap-2">
          <CheckboxRoot
            checked={mode === "surface"}
            indeterminate={mode === null}
            disabled={disabled}
            onCheckedChange={(checked) => {
              if (!disabled) onModeChange(checked ? "surface" : "offset");
            }}
          />
          <span>Attach to surface</span>
        </FieldLabel>
        <FieldDescription className="pl-6">
          {mode === "surface"
            ? "Base follows 3D ground, roofs, or trees."
            : mode === "offset"
              ? "Flat base at the floor altitude below or set on the ruler."
              : "Legacy zone. Check to attach to 3D surfaces, or uncheck to set a flat floor altitude."}
        </FieldDescription>
      </FieldRoot>
      {mode === "offset" && onFloorAltitudeChange ? (
        <SliderField
          label="Floor altitude"
          value={distanceToDisplay(floorAltitudeM ?? 0, unitSystem)}
          min={distanceToDisplay(EXCLUSION_FLOOR_MIN, unitSystem)}
          max={distanceToDisplay(EXCLUSION_FLOOR_MAX, unitSystem)}
          step={unitSystem === "imperial" ? 1 : RULER_STEP}
          unit={distanceUnit(unitSystem)}
          onChange={(displayVal) => {
            if (!disabled) onFloorAltitudeChange(clampExclusionFloor(distanceFromDisplay(displayVal, unitSystem)));
          }}
        />
      ) : null}
    </div>
  );
}
