import { Button } from "skytrack-ui/button";
import { Toggle } from "skytrack-ui/toggle";
import { ToggleGroup } from "skytrack-ui/toggle-group";
import { ExclusionIcon } from "@/ui/components/custom-icons";
import type { AvoidZone } from "@/domain/mission-model";
import { distanceFromDisplay, distanceToDisplay, distanceUnit, useMeasurementSystem } from "@/shared/measurement-units";
import SliderField from "@/features/design/controls/slider-field";

interface AvoidEditPanelProps {
  draft: AvoidZone;
  onDraftChange: (nextDraft: AvoidZone) => void;
  onCancel: () => void;
  onCommit: () => void;
}

export function AvoidEditPanel({ draft, onDraftChange, onCancel, onCommit }: AvoidEditPanelProps) {
  const unitSystem = useMeasurementSystem();

  return (
    <form
      className="ms-inspector box-border flex h-full min-h-0 w-full min-w-0 flex-col gap-0 overflow-hidden"
      aria-label={`Edit ${draft.label} zone settings`}
      data-testid="ms-avoid-edit-panel"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          onCancel();
        } else if (event.key === "Enter") {
          if (event.target instanceof HTMLElement && event.target.getAttribute("role") === "slider") {
            event.preventDefault();
            event.currentTarget.requestSubmit();
          }
        }
      }}
      onSubmit={(event) => {
        event.preventDefault();
        onCommit();
      }}
    >
      <header className="sticky top-0 z-2 w-full min-w-0 border-b border-border bg-card p-4">
        <h2 className="m-0 flex items-center gap-2 text-lg font-semibold">
          <ExclusionIcon aria-hidden="true" className="ms-route-icon w-4 h-4 text-foreground shrink-0" />
          Edit exclusion zone
        </h2>
        <p className="m-0 mt-1 text-sm text-muted-foreground">{draft.label}</p>
      </header>
      <div className="flex min-h-0 w-full min-w-0 flex-1 flex-col gap-4 overflow-x-hidden overflow-y-auto p-4">
        <p className="m-0 text-sm text-muted-foreground leading-[1.5]">
          Choose whether this is a static physical obstacle or a people/privacy exclusion zone.
        </p>
        <ToggleGroup
          value={[draft.type ?? "obstacle"]}
          variant="segmented"
          size="xs"
          aria-label={`${draft.label} type`}
          className="ms-avoid-type-toggle"
          onValueChange={(values) => {
            const value = values[0];
            if (value === "obstacle" || value === "privacy") onDraftChange({ ...draft, type: value });
          }}
        >
          <Toggle value="obstacle">Obstacle</Toggle>
          <Toggle value="privacy">People / Privacy</Toggle>
        </ToggleGroup>
        <SliderField
          label={`Zone height (${distanceUnit(unitSystem)})`}
          value={distanceToDisplay(draft.heightM ?? 15, unitSystem)}
          min={distanceToDisplay(1, unitSystem)}
          max={distanceToDisplay(150, unitSystem)}
          step={unitSystem === "imperial" ? 1 : 0.5}
          unit={distanceUnit(unitSystem)}
          onChange={(value) =>
            onDraftChange({
              ...draft,
              heightM: Math.max(1, distanceFromDisplay(value, unitSystem)),
            })
          }
        />
        <SliderField
          label={`Flight clearance (${distanceUnit(unitSystem)})`}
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
      </div>
      <footer className="sticky bottom-0 flex w-full min-w-0 justify-end gap-2 border-t border-border bg-card p-3">
        <Button type="button" size="default" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" size="default" variant="default">
          Save changes
        </Button>
      </footer>
    </form>
  );
}
