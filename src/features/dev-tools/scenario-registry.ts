import restartToUpdateScenario from "./scenarios/restart-to-update/definition";
import restartToUpdateMajorScenario from "./scenarios/restart-to-update-major/definition";
import cloudSimAccessScenario from "./scenarios/cloud-sim-access/definition";
import type { DevScenarioDefinition } from "./types";

function registerScenarios(
  scenarios: readonly DevScenarioDefinition[],
): readonly DevScenarioDefinition[] {
  const ids = new Set<string>();

  for (const scenario of scenarios) {
    if (ids.has(scenario.id)) {
      throw new Error(`Duplicate Dev Tool scenario ID: ${scenario.id}`);
    }
    if (scenario.scope.kind === "route" && !scenario.scope.routeId.trim()) {
      throw new Error(
        `Route Dev Tool scenario "${scenario.id}" must name a route ID.`,
      );
    }
    ids.add(scenario.id);
  }

  return Object.freeze([...scenarios]);
}

export const GLOBAL_DEV_SCENARIOS = registerScenarios([
  restartToUpdateScenario,
  restartToUpdateMajorScenario,
  cloudSimAccessScenario,
]);

export const ROUTE_DEV_SCENARIOS = registerScenarios([]);

export const DEV_SCENARIOS = registerScenarios([
  ...GLOBAL_DEV_SCENARIOS,
  ...ROUTE_DEV_SCENARIOS,
]);

export function getRouteDevScenarios(
  routeId: string | null,
): readonly DevScenarioDefinition[] {
  if (!routeId) return [];
  return ROUTE_DEV_SCENARIOS.filter(
    (scenario) =>
      scenario.scope.kind === "route" && scenario.scope.routeId === routeId,
  );
}
