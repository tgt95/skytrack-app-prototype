import { useId } from "react";
import { Alert, AlertDescription } from "skytrack-ui/alert";
import { Button } from "skytrack-ui/button";
import { InspectorField } from "@/features/design/controls/inspector-field";
import { Toggle } from "skytrack-ui/toggle";
import { ToggleGroup } from "skytrack-ui/toggle-group";
import { ExclusionIcon, InclusionIcon } from "@/ui/components/custom-icons";
import { zoneKindOf, type AvoidZone } from "@/domain/mission-model";
import { distanceFromDisplay, distanceToDisplay, distanceUnit, useMeasurementSystem } from "@/shared/measurement-units";
import SliderField from "@/features/design/controls/slider-field";
import { ExclusionPlacementFields } from "@/features/design/controls/exclusion-placement-fields";
import type { ExclusionZonePlacementStatus } from "@/features/design/controls/exclusion-zone-fields";
import { InspectorSubpageFooter, InspectorSubpageLayout } from "@/ui/layout/inspector-subpage-layout";

export interface AvoidEditPlacementProps {
  mode: "surface" | "offset" | null;
  minimumGapM: number;
  floorAltitudeM: number;
  status: ExclusionZonePlacementStatus;
  statusMessage?: string | null;
  canSave: boolean;
  disabled?: boolean;
  onModeChange: (mode: "surface" | "offset") => void;
  onMinimumGapChange: (meters: number) => void;
  onFloorAltitudeChange: (meters: number) => void;
  onHeightCommit: () => void;
}

interface AvoidEditPanelProps {
  draft: AvoidZone;
  placement?: AvoidEditPlacementProps;
  onDraftChange: (nextDraft: AvoidZone) => void;
  onCancel: () => void;
  onCommit: () => void;
}

export function AvoidEditPanel({ draft, placement, onDraftChange, onCancel, onCommit }: AvoidEditPanelProps) {
  const isInclusion = zoneKindOf(draft) === "inclusion";
  const typeLabelId = `${useId()}-zone-type`;
  const unitSystem = useMeasurementSystem();
  const saveDisabled = placement ? !placement.canSave : false;

  return (
    <InspectorSubpageLayout
      as="form"
      aria-label={`Edit ${draft.label} zone settings`}
      data-testid="ms-avoid-edit-panel"
      title={
        <h2 className="m-0 flex items-center gap-2 text-lg font-semibold">
          {isInclusion ? (
            <InclusionIcon aria-hidden="true" className="ms-route-icon w-4 h-4 text-foreground shrink-0" />
          ) : (
            <ExclusionIcon aria-hidden="true" className="ms-route-icon w-4 h-4 text-foreground shrink-0" />
          )}
          {isInclusion ? "Edit inclusion zone" : "Edit exclusion zone"}
        </h2>
      }
      headerExtra={<p className="m-0 mt-1 text-sm text-muted-foreground">{draft.label}</p>}
      onCancel={onCancel}
      footer={
        <InspectorSubpageFooter>
          <Button type="button" size="default" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" size="default" variant="default" disabled={saveDisabled}>
            Save changes
          </Button>
        </InspectorSubpageFooter>
      }
      onSubmit={(event) => {
        event.preventDefault();
        if (!saveDisabled) onCommit();
      }}
    >
      {placement ? (
        <ExclusionPlacementFields
          mode={placement.mode}
          minimumGapM={placement.minimumGapM}
          floorAltitudeM={placement.floorAltitudeM}
          onModeChange={placement.onModeChange}
          onMinimumGapChange={placement.onMinimumGapChange}
          onFloorAltitudeChange={placement.onFloorAltitudeChange}
          disabled={placement.disabled}
        />
      ) : null}
      {!isInclusion ? (
        <InspectorField
          label="Exclusion type"
          labelId={typeLabelId}
          orientation="vertical"
          description="Choose whether this is a static physical obstacle or a people/privacy exclusion zone."
        >
          <ToggleGroup
            value={[draft.type ?? "obstacle"]}
            variant="segmented"
            aria-labelledby={typeLabelId}
            className="ms-avoid-type-toggle w-full"
            onValueChange={(values) => {
              const value = values[0];
              if (value === "obstacle" || value === "privacy") onDraftChange({ ...draft, type: value });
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
        value={distanceToDisplay(draft.heightM ?? 15, unitSystem)}
        min={distanceToDisplay(1, unitSystem)}
        max={distanceToDisplay(150, unitSystem)}
        step={unitSystem === "imperial" ? 1 : 0.5}
        unit={distanceUnit(unitSystem)}
        onCommit={placement?.onHeightCommit}
        onChange={(value) =>
          onDraftChange({
            ...draft,
            heightM: Math.max(1, distanceFromDisplay(value, unitSystem)),
          })
        }
      />
      {!isInclusion ? (
        <SliderField
          label="Flight clearance"
          value={distanceToDisplay(draft.clearanceM ?? 2, unitSystem)}
          min={distanceToDisplay(0, unitSystem)}
          max={distanceToDisplay(50, unitSystem)}
          step={unitSystem === "imperial" ? 1 : 0.5}
          unit={distanceUnit(unitSystem)}
          onChange={(value) =>
            onDraftChange({
              ...draft,
              clearanceM: Math.max(0, distanceFromDisplay(value, unitSystem)),
            })
          }
        />
      ) : null}
      {placement?.statusMessage ? (
        <Alert
          variant={
            placement.status === "error" || placement.status === "collision"
              ? "destructive"
              : placement.status === "stale"
                ? "warning"
                : placement.status === "loading" || placement.status === "resolving"
                  ? "info"
                  : "default"
          }
          role={
            placement.status === "error" || placement.status === "stale" || placement.status === "collision"
              ? "alert"
              : "status"
          }
          aria-live={
            placement.status === "error" || placement.status === "stale" || placement.status === "collision"
              ? "assertive"
              : "polite"
          }
          data-testid="ms-exclusion-placement-status"
        >
          <AlertDescription>{placement.statusMessage}</AlertDescription>
        </Alert>
      ) : null}
    </InspectorSubpageLayout>
  );
}
