import type { Dispatch, SetStateAction } from "react";
import { PathIcon } from "@phosphor-icons/react";
import { Badge } from "skytrack-ui/badge";
import { Button } from "skytrack-ui/button";
import type { StudioMission } from "@/domain/mission-model";
import { DraftAxisInput } from "@/features/design/controls/design-controls";
import type { PendingMissionPoint } from "@/features/studio/use-drawing-session";
import { InspectorSubpageFooter, InspectorSubpageLayout } from "@/ui/layout/inspector-subpage-layout";

interface RouteDraftPanelProps {
  mission: StudioMission;
  pending: PendingMissionPoint[];
  routeDraftZ: number;
  setPending: Dispatch<SetStateAction<PendingMissionPoint[]>>;
  onCancel: () => void;
  onCommit: () => void;
}

export default function RouteDraftPanel({
  mission,
  pending,
  routeDraftZ,
  setPending,
  onCancel,
  onCommit,
}: RouteDraftPanelProps) {
  return (
    <InspectorSubpageLayout
      aria-label="New route"
      title={
        <h2 className="m-0 flex items-center gap-2 text-lg font-semibold">
          <PathIcon aria-hidden="true" className="w-4 h-4 text-foreground shrink-0" />
          New route
        </h2>
      }
      headerTestId="ms-route-draft-head"
      footer={
        <InspectorSubpageFooter dataTestId="ms-route-draft-actions">
          <Button size="default" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button size="default" variant="default" onClick={() => onCommit()} disabled={pending.length < 2}>
            Add
          </Button>
        </InspectorSubpageFooter>
      }
      onCancel={onCancel}
    >
      <p className="m-0 text-sm text-muted-foreground leading-[1.5]">
        Click the map to add waypoints. Add at least 2 to create the route.
      </p>
      <p
        className="m-0 text-sm text-muted-foreground leading-[1.5]"
        role="status"
        aria-live="polite"
        data-testid="ms-route-draft-count"
      >
        {pending.length < 2
          ? `${pending.length} of 2 minimum waypoints. Add ${2 - pending.length} more to add the route.`
          : `${pending.length} waypoints ready to add.`}
      </p>
      {pending.length > 0 ? (
        <ol
          className="flex flex-col m-0 p-0 border border-border rounded-(--radius) overflow-hidden [list-style:none]"
          aria-label="Pending route waypoints"
        >
          {pending.map((point, index) => {
            const pointZ = point.z ?? routeDraftZ;
            const sequence = mission.waypoints.length + index + 1;
            const updatePoint = (change: Partial<PendingMissionPoint>) => {
              setPending((previous) =>
                previous.map((item, itemIndex) => (itemIndex === index ? { ...item, ...change } : item)),
              );
            };
            return (
              <li
                className="flex items-center gap-2 min-w-0 px-3 py-0.5 border-b border-border last:border-b-0 bg-card"
                key={`route-draft-${sequence}`}
                data-testid="ms-route-draft-row"
              >
                <Badge
                  count={sequence}
                  maxCount={Number.MAX_SAFE_INTEGER}
                  status="default"
                  className="min-w-7.5 shrink-0 rounded-(--radius)"
                  data-testid="ms-route-draft-seq"
                />
                <span
                  className="flex flex-1 items-center gap-3 pl-1 min-w-0 text-foreground [font-variant-numeric:tabular-nums]"
                  role="group"
                  aria-label={`Pending waypoint ${sequence} coordinates`}
                >
                  <DraftAxisInput
                    label={`Pending waypoint ${sequence} X`}
                    axis="X"
                    value={point.x}
                    min={-2000}
                    max={2000}
                    precision={0.1}
                    onChange={(x) => updatePoint({ x })}
                  />
                  <DraftAxisInput
                    label={`Pending waypoint ${sequence} Y`}
                    axis="Y"
                    value={point.y}
                    min={-2000}
                    max={2000}
                    precision={0.1}
                    onChange={(y) => updatePoint({ y })}
                  />
                  <DraftAxisInput
                    label={`Pending waypoint ${sequence} altitude`}
                    axis="Z"
                    value={pointZ}
                    min={0}
                    max={Number.POSITIVE_INFINITY}
                    precision={0.01}
                    onChange={(z) => updatePoint({ z })}
                  />
                </span>
              </li>
            );
          })}
        </ol>
      ) : null}
    </InspectorSubpageLayout>
  );
}
