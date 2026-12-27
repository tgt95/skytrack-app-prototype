import { Button } from "skytrack-ui/button";
import { AreaIcon } from "@/ui/components/icons";
import { getAreaScanSpacingM, type MissionArea, type ReconCameraProfile } from "@/domain/mission-model";
import { distanceFromDisplay, distanceToDisplay, distanceUnit, useMeasurementSystem } from "@/shared/measurement-units";
import { InspectorSubpageFooter, InspectorSubpageLayout } from "@/ui/layout/inspector-subpage-layout";
import SliderField from "@/features/design/controls/slider-field";

interface AreaEditPanelProps {
  draft: MissionArea;
  cameraProfile?: ReconCameraProfile;
  onDraftChange: (draft: MissionArea) => void;
  onCancel: () => void;
  onCommit: () => void;
}

export function AreaEditPanel({ draft, cameraProfile, onDraftChange, onCancel, onCommit }: AreaEditPanelProps) {
  const unitSystem = useMeasurementSystem();
  const updateDistance = (key: "lineSpacingM" | "paddingM", value: number, min: number, max: number) => {
    onDraftChange({
      ...draft,
      [key]: distanceFromDisplay(
        Math.min(distanceToDisplay(max, unitSystem), Math.max(distanceToDisplay(min, unitSystem), value)),
        unitSystem,
      ),
    });
  };

  return (
    <InspectorSubpageLayout
      as="form"
      aria-label={`Edit ${draft.label} area settings`}
      onCancel={onCancel}
      title={
        <h2 className="m-0 flex items-center gap-2 text-lg font-semibold">
          <AreaIcon aria-hidden="true" className="ms-route-icon w-4 h-4 text-foreground shrink-0" />
          Edit area
        </h2>
      }
      headerExtra={<p className="m-0 mt-1 text-sm text-muted-foreground">{draft.label}</p>}
      footer={
        <InspectorSubpageFooter>
          <Button type="button" size="default" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" size="default" variant="default">
            Save changes
          </Button>
        </InspectorSubpageFooter>
      }
      onSubmit={(event) => {
        event.preventDefault();
        onCommit();
      }}
    >
      {draft.reconnaissance?.enabled ? (
        <p className="m-0 text-sm text-muted-foreground leading-[1.5]">
          Lane spacing follows Side overlap (
          {distanceToDisplay(getAreaScanSpacingM(draft, cameraProfile), unitSystem).toFixed(1)}{" "}
          {distanceUnit(unitSystem)}) while Recon is on. Turn Recon off to edit manual line spacing.
        </p>
      ) : (
        <SliderField
          label="Line spacing"
          value={distanceToDisplay(draft.lineSpacingM ?? 6, unitSystem)}
          min={distanceToDisplay(0.25, unitSystem)}
          max={distanceToDisplay(20, unitSystem)}
          step={unitSystem === "imperial" ? 0.5 : 0.25}
          unit={distanceUnit(unitSystem)}
          onChange={(value) => updateDistance("lineSpacingM", value, 0.25, 20)}
        />
      )}
      <SliderField
        label="Orientation"
        value={draft.orientationDeg ?? 0}
        min={-180}
        max={180}
        step={1}
        unit="°"
        onChange={(orientationDeg) => onDraftChange({ ...draft, orientationDeg })}
      />
      <SliderField
        label="Scan padding"
        value={distanceToDisplay(draft.paddingM ?? 0, unitSystem)}
        min={distanceToDisplay(0, unitSystem)}
        max={distanceToDisplay(20, unitSystem)}
        step={unitSystem === "imperial" ? 1 : 0.5}
        unit={distanceUnit(unitSystem)}
        onChange={(value) => updateDistance("paddingM", value, 0, 20)}
      />
    </InspectorSubpageLayout>
  );
}
