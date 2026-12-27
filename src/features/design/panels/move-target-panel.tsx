import { ArrowsOutCardinalIcon } from "@phosphor-icons/react";
import { Alert, AlertDescription } from "skytrack-ui/alert";
import { Button } from "skytrack-ui/button";
import SliderField from "@/features/design/controls/slider-field";
import { InspectorSubpageFooter, InspectorSubpageLayout } from "@/ui/layout/inspector-subpage-layout";
import { distanceFromDisplay, distanceToDisplay, distanceUnit, useMeasurementSystem } from "@/shared/measurement-units";
import { resolveMoveTargetLabel } from "@/domain/mission-move";
import type { StudioMission } from "@/domain/mission-model";
import type useTargetMoveActions from "@/features/design/use-target-move-actions";

export function MoveTargetPanel({
  mission,
  move,
}: {
  mission: StudioMission;
  move: ReturnType<typeof useTargetMoveActions>;
}) {
  const units = useMeasurementSystem();
  const {
    movingTarget,
    kindLabel,
    moveOffset: offset,
    moveError: error,
    setMoveOffset,
    applyMoveOffset,
    cancelMoveTarget: onCancel,
    commitMoveTarget: onCommit,
  } = move;
  if (!movingTarget) return null;
  const label = resolveMoveTargetLabel(mission, movingTarget);
  const axisField = (axis: "x" | "y") => {
    const boundM = Math.max(100, Math.ceil(Math.max(Math.abs(offset[axis]), 100) / 50) * 50);
    return (
      <SliderField
        label={`Offset ${axis.toUpperCase()}`}
        value={distanceToDisplay(offset[axis], units)}
        min={distanceToDisplay(-boundM, units)}
        max={distanceToDisplay(boundM, units)}
        step={units === "imperial" ? 0.5 : 0.1}
        unit={distanceUnit(units)}
        onChange={(value) => {
          const next = { ...offset, [axis]: distanceFromDisplay(value, units) };
          setMoveOffset(next);
          applyMoveOffset(next);
        }}
      />
    );
  };
  return (
    <InspectorSubpageLayout
      as="form"
      aria-label={`Move ${label}`}
      data-testid="ms-move-target-panel"
      title={
        <h2 className="m-0 flex items-center gap-2 text-lg font-semibold">
          <ArrowsOutCardinalIcon aria-hidden="true" className="w-4 h-4 shrink-0" />
          Move {kindLabel}
        </h2>
      }
      headerExtra={<p className="m-0 mt-1 text-sm text-muted-foreground">{label}</p>}
      onCancel={onCancel}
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
      <Alert variant="default">
        <AlertDescription>
          Drag the highlighted item to move horizontally, drag empty space to orbit, right-drag to pan, or adjust the X
          / Y sliders.
        </AlertDescription>
      </Alert>
      {axisField("x")}
      {axisField("y")}
      {error ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
    </InspectorSubpageLayout>
  );
}
