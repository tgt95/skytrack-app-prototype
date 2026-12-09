import { DEV_SCENARIO_IDS } from "@/shared/dev-scenario-state";
import type { DevScenarioDefinition } from "@/features/dev-tools/types";

const dronesNoSearchResultsScenario = {
  id: DEV_SCENARIO_IDS.dronesNoSearchResults,
  scope: { kind: "route", routeId: "library.drones" },
  requiresGlobalScenarioId: DEV_SCENARIO_IDS.libraryEmptyState,
  name: "No search/filter results",
  description:
    "Keep drone items, but make the current search return no matches.",
  keywords: ["drones", "empty", "search", "filter", "no results"],
} satisfies DevScenarioDefinition;

export default dronesNoSearchResultsScenario;
