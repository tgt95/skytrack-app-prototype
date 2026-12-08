import { missionStudioRouteKey } from "@/features/library/router";
import { useDevScenarioRouteScope } from "@/shared/dev-scenario-state";
import type { MissionStudioRoute } from "@/features/library/router";

export function useMissionStudioDevScenarioRoute(route: MissionStudioRoute) {
  useDevScenarioRouteScope(missionStudioRouteKey(route));
}
