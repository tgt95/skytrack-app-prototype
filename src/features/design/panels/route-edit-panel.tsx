import { PathIcon } from "@phosphor-icons/react";
import { Button } from "skytrack-ui/button";
import SliderField from "@/features/design/controls/slider-field";
import { getMissionRoutes, type StudioMission } from "@/domain/mission-model";
import { speedToDisplay, speedUnit, useMeasurementSystem } from "@/shared/measurement-units";
import { InspectorSubpageFooter, InspectorSubpageLayout } from "@/ui/layout/inspector-subpage-layout";
import { routeFloorM } from "@/features/design/use-route-edit-actions";

export function RouteEditPanel({
  routeId,
  mission,
  worldType,
  onFloorChange,
  onCancel,
  onCommit,
}: {
  routeId: string;
  mission: StudioMission;
  worldType: "2D" | "3D";
  onFloorChange: (routeId: string, floorM: number) => void;
  onCancel: () => void;
  onCommit: () => void;
}) {
  const unitSystem = useMeasurementSystem();
  const routes = getMissionRoutes(mission);
  const route = routes.find((item) => item.id === routeId);
  if (!route) return null;
  const waypoints = mission.waypoints.filter(
    (w) => !w.generatedByArea && !w.generatedByAvoid && (w.routeId ?? routes[0]?.id) === route.id,
  );
  const floorM = routeFloorM(waypoints, mission.takeoffAltM);
  const targetSpeedMS = route.targetSpeedMS ?? mission.targetSpeedMS;
  return (
    <InspectorSubpageLayout
      as="form"
      aria-label={`Edit ${route.label} route settings`}
      onCancel={onCancel}
      title={
        <h2 className="m-0 flex items-center gap-2 text-lg font-semibold">
          <PathIcon aria-hidden="true" className="w-4 h-4 text-foreground shrink-0" />
          Edit route
        </h2>
      }
      headerExtra={<p className="m-0 mt-1 text-sm text-muted-foreground">{route.label}</p>}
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
      {worldType === "3D" ? (
        <SliderField
          label="Floor altitude"
          value={floorM}
          min={0}
          max={500}
          step={0.1}
          unit="m"
          onChange={(floorM) => onFloorChange(route.id, floorM)}
        />
      ) : (
        <p className="m-0 text-sm text-muted-foreground">
          Target speed: {speedToDisplay(targetSpeedMS, unitSystem).toFixed(1)} {speedUnit(unitSystem)}
        </p>
      )}
    </InspectorSubpageLayout>
  );
}
