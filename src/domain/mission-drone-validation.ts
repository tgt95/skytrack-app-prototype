import { vehicleSpecOf, type StudioMission, type ValidationIssue } from "./mission-types";
import { getMissionRouteWaypoints, getMissionRoutes, getMissionSequence } from "./mission-sequence";

export function validateMissionDroneAssignments(mission: StudioMission): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const routes = getMissionRoutes(mission);
  const droneById = new Map((mission.drones ?? []).map((drone) => [drone.id, drone] as const));
  for (const block of getMissionSequence(mission)) {
    const route = block.type === "route" ? routes.find((item) => item.id === block.id) : undefined;
    const area = block.type === "area" ? mission.areas.find((item) => item.id === block.id) : undefined;
    if (!route && !area) continue;
    const label = route?.label ?? area?.label ?? (block.type === "route" ? "Route" : "Area");
    const assignedDroneId = route?.assignedDroneId ?? area?.assignedDroneId;
    const targetWaypoint = route
      ? getMissionRouteWaypoints(mission, route.id)[0]
      : mission.waypoints.find((waypoint) => waypoint.generatedByArea === area?.id);
    if (!assignedDroneId || !droneById.has(assignedDroneId)) {
      issues.push({
        id: `unassigned-${block.type}-${block.id}`,
        level: "error",
        message: `${label} has no assigned drone. Assign a drone before Simulation.`,
        ...(targetWaypoint
          ? { target: { kind: "waypoint" as const, id: targetWaypoint.id } }
          : area
            ? { target: { kind: "area" as const, id: area.id } }
            : undefined),
      });
      continue;
    }
    const drone = droneById.get(assignedDroneId)!;
    const assignedSpec = vehicleSpecOf(drone.airframe) ?? vehicleSpecOf(drone.name);
    const waypoints = route
      ? getMissionRouteWaypoints(mission, route.id)
      : mission.waypoints.filter((waypoint) => waypoint.generatedByArea === area?.id);
    for (const waypoint of waypoints) {
      for (const action of waypoint.actions) {
        if (
          assignedSpec &&
          (action.kind === "video-start" || action.kind === "video-stop") &&
          !assignedSpec.supportsVideo
        ) {
          issues.push({
            id: `compat-${action.id}-${drone.id}`,
            level: "warning",
            message: `“${action.label}” (waypoint ${waypoint.seq}) may not run on ${assignedSpec.label}: no video support.`,
            target: { kind: "waypoint", id: waypoint.id },
          });
        }
        if (assignedSpec && action.kind === "lidar-scan" && !assignedSpec.supportsLidar) {
          issues.push({
            id: `compat-${action.id}-${drone.id}`,
            level: "warning",
            message: `“${action.label}” (waypoint ${waypoint.seq}) may not run on ${assignedSpec.label}: no LiDAR.`,
            target: { kind: "waypoint", id: waypoint.id },
          });
        }
      }
    }
    if (!assignedSpec && waypoints.some((waypoint) => waypoint.actions.length > 0)) {
      issues.push({
        id: `managed-drone-compat-unverified-${drone.id}-${block.id}`,
        level: "warning",
        message: `Hardware compatibility for ${drone.name} has not been verified; the stored component list is descriptive only.`,
        ...(targetWaypoint ? { target: { kind: "waypoint" as const, id: targetWaypoint.id } } : {}),
      });
    }
  }
  return issues;
}
