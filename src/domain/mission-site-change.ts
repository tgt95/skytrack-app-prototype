import type { StudioMission } from "./mission-types";

export interface MissionSiteChangeImpact {
  routes: number;
  authoredWaypoints: number;
  areas: number;
  avoids: number;
  total: number;
}

export function describeSiteChangeImpact(mission: StudioMission): MissionSiteChangeImpact {
  const routes = mission.routes?.length ?? 0;
  const authoredWaypoints = mission.waypoints.filter((waypoint) => !waypoint.generatedByArea).length;
  const areas = mission.areas.length;
  const avoids = mission.avoids.length;
  return { routes, authoredWaypoints, areas, avoids, total: routes + authoredWaypoints + areas + avoids };
}

export function clearMissionGeometry(mission: StudioMission): StudioMission {
  return { ...mission, waypoints: [], areas: [], avoids: [], sequenceOrder: [] };
}
