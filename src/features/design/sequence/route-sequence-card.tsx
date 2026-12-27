import { ArrowCounterClockwiseIcon, GearIcon } from "@phosphor-icons/react";
import { Button } from "skytrack-ui/button";
import { NumberField, NumberFieldGroup, NumberFieldInput } from "skytrack-ui/number-field";
import { Switch, SwitchThumb } from "skytrack-ui/switch";
import type { SequenceDropPosition } from "./sequence-drag";
import type { AIModelCardModel } from "@/ui/components/ai-model-card";
import { ReconCaptureSummary } from "@/features/design/panels/reconnaissance-inspector";
import { SkyTooltip } from "@/ui/components/sky-tooltip";
import {
  actionLabel,
  createGimbalAngleAction,
  getMissionRoutes,
  assignMissionBlock,
  dist3,
  type ReconFlightSettings,
  type SceneSelection,
  type StudioMission,
  type MissionRouteMeta,
  type CameraActionKind,
  uid,
} from "@/domain/mission-model";
import type { DerivedTransfer } from "@/domain/transfer-planner";
import { EndMissionControl } from "./sequence-transfer";
import { RouteWaypointList } from "./route-waypoint-list";
import { InspectorField } from "@/features/design/controls/inspector-field";
import { RouteSequenceCardHeader } from "./route-sequence-card-header";
import { AssignedDroneSelect } from "./assigned-drone-select";
import { speedFromDisplay, speedToDisplay, speedUnit, useMeasurementSystem } from "@/shared/measurement-units";
import { resolveMissionBlockCameraProfile } from "@/shared/drone-camera";

type Waypoint = StudioMission["waypoints"][number];

export interface RouteSequenceCardProps {
  route: MissionRouteMeta;
  routeIndex: number;
  mission: StudioMission;
  orderedWaypoints: Waypoint[];
  worldType: "2D" | "3D";
  recon: ReconFlightSettings;
  collapsed: boolean;
  grabbedWaypointId: string | null;
  selected: SceneSelection | null;
  transfer?: DerivedTransfer;
  isFinalSequenceItem: boolean;
  onToggleCollapsed: () => void;
  onOpenRecon: () => void;
  onUpdateMission: (next: StudioMission, label?: string) => void;
  onPreviewMission: (next: StudioMission, options?: { skipRoutingRefresh?: boolean }) => void;
  onCommitPreview: (next: StudioMission, label?: string) => void;
  onDeleteRoute: (routeId: string) => void;
  onEditRoute: (route: MissionRouteMeta) => void;
  onMoveRoute?: (route: MissionRouteMeta) => void;
  onInsertActionAt: (wpId: string, actionIndex: number, kind: CameraActionKind) => void;
  aiModels: AIModelCardModel[];
  onManageAIModels: () => void;
  onDeleteAIModel: (modelId: string) => boolean;
  onSelect: (selection: SceneSelection | null) => void;
  onPickUpWaypoint: (id: string) => void;
  onPreviewMoveWaypoint: (id: string, dir: -1 | 1) => void;
  onDropPreviewWaypoint: (id: string) => void;
  onCancelPreviewWaypoint: (id: string) => void;
  onReorderWaypoint: (id: string, toIndex: number) => void;
  onMoveAction: (
    fromWpId: string,
    actionId: string,
    toWpId: string,
    toActionId?: string,
    position?: SequenceDropPosition,
  ) => void;
  onDeleteWaypoint: (id: string) => void;
  onDeleteAction: (wpId: string, actionId: string) => void;
  onAnnounce: (message: string) => void;
}

export default function RouteSequenceCard({
  route,
  routeIndex,
  mission,
  orderedWaypoints,
  worldType,
  recon,
  collapsed,
  grabbedWaypointId,
  selected,
  transfer,
  isFinalSequenceItem,
  onToggleCollapsed,
  onOpenRecon,
  onUpdateMission,
  onPreviewMission,
  onCommitPreview,
  onDeleteRoute,
  onEditRoute,
  onMoveRoute,
  onInsertActionAt,
  aiModels,
  onManageAIModels,
  onDeleteAIModel,
  onSelect,
  onPickUpWaypoint,
  onPreviewMoveWaypoint,
  onDropPreviewWaypoint,
  onCancelPreviewWaypoint,
  onReorderWaypoint,
  onMoveAction,
  onDeleteWaypoint,
  onDeleteAction,
  onAnnounce,
}: RouteSequenceCardProps) {
  const unitSystem = useMeasurementSystem();
  const routeWaypoints = orderedWaypoints.filter(
    (waypoint) =>
      !waypoint.generatedByArea &&
      !waypoint.generatedByAvoid &&
      (waypoint.routeId === route.id || (!waypoint.routeId && routeIndex === 0)),
  );
  const routeLength = routeWaypoints.slice(1).reduce((sum, waypoint, index) => {
    const previous = routeWaypoints[index];
    return previous ? sum + dist3(previous, waypoint) : sum;
  }, 0);
  const routeActions = routeWaypoints.reduce((sum, waypoint) => sum + waypoint.actions.length, 0);
  const latestWaypoint = routeWaypoints.at(-1);
  const toggleRecon = () => {
    const enabled = !recon.enabled;
    const firstRouteId = getMissionRoutes(mission)[0]?.id;
    const authored = mission.waypoints
      .filter(
        (waypoint) =>
          !waypoint.generatedByArea && !waypoint.generatedByAvoid && (waypoint.routeId ?? firstRouteId) === route.id,
      )
      .sort((left, right) => left.seq - right.seq);
    const firstWaypointId = authored[0]?.id;
    const waypoints = enabled
      ? mission.waypoints.map((waypoint) => {
          const belongs =
            !waypoint.generatedByArea && !waypoint.generatedByAvoid && (waypoint.routeId ?? firstRouteId) === route.id;
          if (!belongs) return waypoint;
          let actions = waypoint.actions;
          if (waypoint.id === firstWaypointId && !actions.some((action) => action.kind === "gimbal-angle"))
            actions = [createGimbalAngleAction(uid("act"), recon.gimbalPitchDeg), ...actions];
          if (actions.some((action) => action.kind === "photo"))
            return actions === waypoint.actions ? waypoint : { ...waypoint, actions };
          return {
            ...waypoint,
            actions: [...actions, { id: uid("act"), kind: "photo" as const, label: actionLabel("photo") }],
          };
        })
      : mission.waypoints;
    onUpdateMission(
      {
        ...mission,
        routes: getMissionRoutes(mission).map((item) =>
          item.id === route.id ? { ...item, reconnaissance: { ...recon, enabled } } : item,
        ),
        waypoints,
      },
      `${route.label} reconnaissance ${enabled ? "on" : "off"}.`,
    );
  };
  const speed = route.targetSpeedMS ?? mission.targetSpeedMS;
  const showAssignedDrone =
    (mission.drones?.length ?? 0) > 1 ||
    (route.assignedDroneId !== undefined &&
      !(mission.drones ?? []).some((drone) => drone.id === route.assignedDroneId));
  const speedRow = (
    <InspectorField label={`Target speed (${speedUnit(unitSystem)})`} labelId={`ms-speed-label-${route.id}`}>
      <div className="flex w-full min-w-0 items-center gap-1.5">
        <NumberField
          size="sm"
          className="min-w-0 flex-1"
          value={speedToDisplay(speed, unitSystem)}
          min={speedToDisplay(0.5, unitSystem)}
          max={speedToDisplay(15, unitSystem)}
          step={0.5}
          onValueChange={(value) =>
            typeof value === "number" &&
            onUpdateMission({
              ...mission,
              routes: getMissionRoutes(mission).map((item) =>
                item.id === route.id
                  ? {
                      ...item,
                      targetSpeedMS: Math.min(15, Math.max(0.5, speedFromDisplay(value, unitSystem))),
                    }
                  : item,
              ),
            })
          }
        >
          <NumberFieldGroup showSteppers={false} className="w-full">
            <NumberFieldInput inputMode="decimal" aria-labelledby={`ms-speed-label-${route.id}`} />
          </NumberFieldGroup>
        </NumberField>
        <SkyTooltip>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={`Reset ${route.label} target speed to mission default`}
            title="Reset to mission default speed"
            onClick={() =>
              onUpdateMission(
                {
                  ...mission,
                  routes: getMissionRoutes(mission).map((item) => {
                    if (item.id !== route.id) return item;
                    const { targetSpeedMS, ...rest } = item;
                    void targetSpeedMS;
                    return rest;
                  }),
                },
                `${route.label} target speed reset to mission default.`,
              )
            }
          >
            <ArrowCounterClockwiseIcon aria-hidden="true" />
          </Button>
        </SkyTooltip>
      </div>
    </InspectorField>
  );

  return (
    <section
      className="border border-border rounded-(--radius) bg-background p-0 gap-3 [&:has([data-selected=true])]:border-(--primary)"
      aria-label={`${route.label} sequence, ${routeWaypoints.length} waypoints, ${routeActions} actions`}
    >
      <RouteSequenceCardHeader
        route={route}
        routeIndex={routeIndex}
        routeLength={routeLength}
        waypointCount={routeWaypoints.length}
        actionCount={routeActions}
        latestWaypoint={latestWaypoint}
        collapsed={collapsed}
        onToggleCollapsed={onToggleCollapsed}
        onDeleteRoute={onDeleteRoute}
        onEditRoute={() => onEditRoute(route)}
        onMoveRoute={onMoveRoute ? () => onMoveRoute(route) : undefined}
        onInsertActionAt={onInsertActionAt}
      />
      {worldType === "2D" ? (
        <div>
          {showAssignedDrone ? (
            <div className="px-3 py-2 first:pt-0">
              <AssignedDroneSelect
                blockLabel={route.label}
                blockId={route.id}
                assignedDroneId={route.assignedDroneId}
                drones={mission.drones ?? []}
                fullWidth
                onChange={(droneId) =>
                  onUpdateMission(
                    assignMissionBlock(mission, "route", route.id, droneId),
                    `${route.label} assigned to ${mission.drones?.find((drone) => drone.id === droneId)?.name ?? "Unassigned"}.`,
                  )
                }
              />
            </div>
          ) : null}
          <div className="px-3 py-2">
            <InspectorField label="Reconnaissance flight">
              <div className="flex w-full items-center justify-end gap-3">
                <Switch
                  className="flex-[0_0_auto]"
                  checked={recon.enabled}
                  size="sm"
                  aria-label={`${route.label} reconnaissance flight`}
                  onCheckedChange={toggleRecon}
                >
                  <SwitchThumb size="sm" />
                </Switch>
                <SkyTooltip>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Reconnaissance settings for ${route.label}`}
                    onClick={onOpenRecon}
                  >
                    <GearIcon aria-hidden="true" />
                  </Button>
                </SkyTooltip>
              </div>
            </InspectorField>
          </div>
          {!collapsed ? <div className="px-3 py-2">{speedRow}</div> : null}
        </div>
      ) : showAssignedDrone || !collapsed ? (
        <div>
          {showAssignedDrone ? (
            <div className="px-3 py-2 first:pt-0">
              <AssignedDroneSelect
                blockLabel={route.label}
                blockId={route.id}
                assignedDroneId={route.assignedDroneId}
                drones={mission.drones ?? []}
                fullWidth
                onChange={(droneId) =>
                  onUpdateMission(
                    assignMissionBlock(mission, "route", route.id, droneId),
                    `${route.label} assigned to ${mission.drones?.find((drone) => drone.id === droneId)?.name ?? "Unassigned"}.`,
                  )
                }
              />
            </div>
          ) : null}
          {!collapsed ? <div className="px-3 py-2">{speedRow}</div> : null}
        </div>
      ) : null}
      {worldType === "2D" && recon.enabled ? (
        <ReconCaptureSummary
          mission={mission}
          waypoints={routeWaypoints}
          settings={recon}
          pathLength={routeLength}
          cameraProfile={resolveMissionBlockCameraProfile(mission, route.assignedDroneId)}
        />
      ) : null}
      {!collapsed ? (
        <>
          <RouteWaypointList
            sequenceId={route.id}
            sequenceLabel={route.label}
            routeWaypoints={routeWaypoints}
            orderedWaypoints={orderedWaypoints}
            mission={mission}
            worldType={worldType}
            grabbedWaypointId={grabbedWaypointId}
            selected={selected}
            transfer={transfer}
            onSelect={onSelect}
            onUpdateMission={onUpdateMission}
            onPreviewMission={onPreviewMission}
            onCommitPreview={onCommitPreview}
            onInsertActionAt={onInsertActionAt}
            aiModels={aiModels}
            onManageAIModels={onManageAIModels}
            onDeleteAIModel={onDeleteAIModel}
            onPickUpWaypoint={onPickUpWaypoint}
            onPreviewMoveWaypoint={onPreviewMoveWaypoint}
            onDropPreviewWaypoint={onDropPreviewWaypoint}
            onCancelPreviewWaypoint={onCancelPreviewWaypoint}
            onReorderWaypoint={onReorderWaypoint}
            onMoveAction={onMoveAction}
            onDeleteWaypoint={onDeleteWaypoint}
            onDeleteAction={onDeleteAction}
            onAnnounce={onAnnounce}
          />
          {isFinalSequenceItem && !transfer ? (
            <EndMissionControl mission={mission} onUpdateMission={onUpdateMission} />
          ) : null}
        </>
      ) : null}
    </section>
  );
}
