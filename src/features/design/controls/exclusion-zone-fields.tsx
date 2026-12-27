import { useId } from "react";
import { InspectorField } from "./inspector-field";
import { Toggle } from "skytrack-ui/toggle";
import { ToggleGroup } from "skytrack-ui/toggle-group";
import { distanceFromDisplay, distanceToDisplay, distanceUnit, useMeasurementSystem } from "@/shared/measurement-units";
import { ExclusionPlacementFields } from "./exclusion-placement-fields";
import SliderField from "./slider-field";

export type ExclusionZonePlacementStatus = "idle" | "loading" | "resolving" | "ready" | "error" | "stale" | "collision";

export interface ExclusionZoneFieldsProps {
  /** Retained for caller compatibility; the selector always uses segmented toggles. */
  typeControl?: "tabs" | "segmented";
  typeLabel?: string;
  showType?: boolean;
  showClearance?: boolean;
  showPlacement?: boolean;
  placementMode?: "surface" | "offset" | null;
  minimumGapM?: number;
  floorAltitudeM?: number;
  placementDisabled?: boolean;
  onPlacementModeChange?: (mode: "surface" | "offset") => void;
  onMinimumGapChange?: (meters: number) => void;
  onFloorAltitudeChange?: (meters: number) => void;
  type: "obstacle" | "privacy";
  heightM: number;
  clearanceM: number;
  onTypeChange: (type: "obstacle" | "privacy") => void;
  onHeightChange: (heightM: number) => void;
  onClearanceChange: (clearanceM: number) => void;
}

/** Shared Exclusion inspector field stack matching ui-contract.md order:
 * Base placement -> Exclusion type -> Zone height -> Flight clearance.
 * Exposes no manual per-vertex XYZ fields.
 */
export function ExclusionZoneFields({
  typeLabel = "Exclusion type",
  showType = true,
  showClearance = true,
  showPlacement = false,
  placementMode = "surface",
  minimumGapM = 2,
  floorAltitudeM,
  placementDisabled = false,
  onPlacementModeChange,
  onMinimumGapChange,
  onFloorAltitudeChange,
  type,
  heightM,
  clearanceM,
  onTypeChange,
  onHeightChange,
  onClearanceChange,
}: ExclusionZoneFieldsProps) {
  const fieldId = useId();
  const unitSystem = useMeasurementSystem();
  const unit = distanceUnit(unitSystem);

  return (
    <div className="flex min-w-0 flex-col gap-3" data-testid="ms-exclusion-zone-fields">
      {showPlacement && onPlacementModeChange && onMinimumGapChange ? (
        <ExclusionPlacementFields
          mode={placementMode}
          minimumGapM={minimumGapM}
          floorAltitudeM={floorAltitudeM}
          onModeChange={onPlacementModeChange}
          onMinimumGapChange={onMinimumGapChange}
          onFloorAltitudeChange={onFloorAltitudeChange}
          disabled={placementDisabled}
        />
      ) : null}
      {showType ? (
        <InspectorField label={typeLabel} labelId={`${fieldId}-zone-type`} orientation="vertical">
          <ToggleGroup
            value={[type]}
            variant="segmented"
            aria-labelledby={`${fieldId}-zone-type`}
            className="ms-avoid-type-toggle w-full"
            onValueChange={(values) => {
              const value = values[0];
              if (value === "obstacle" || value === "privacy") onTypeChange(value);
            }}
          >
            <Toggle value="obstacle" className="flex-1">
              Obstacle
            </Toggle>
            <Toggle value="privacy" className="flex-1">
              People / Privacy
            </Toggle>
          </ToggleGroup>
        </InspectorField>
      ) : null}
      <SliderField
        label="Zone height"
        value={distanceToDisplay(heightM, unitSystem)}
        min={distanceToDisplay(1, unitSystem)}
        max={distanceToDisplay(150, unitSystem)}
        step={unitSystem === "imperial" ? 1 : 0.5}
        unit={unit}
        onChange={(value) => onHeightChange(Math.max(1, distanceFromDisplay(value, unitSystem)))}
      />
      {showClearance ? (
        <SliderField
          label="Flight clearance"
          value={distanceToDisplay(clearanceM, unitSystem)}
          min={distanceToDisplay(0, unitSystem)}
          max={distanceToDisplay(50, unitSystem)}
          step={unitSystem === "imperial" ? 1 : 0.5}
          unit={unit}
          onChange={(value) => onClearanceChange(Math.max(0, distanceFromDisplay(value, unitSystem)))}
        />
      ) : null}
    </div>
  );
}
