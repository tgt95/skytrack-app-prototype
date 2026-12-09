import { DEV_SCENARIO_IDS } from "@/shared/dev-scenario-state";
import type { DevScenarioDefinition } from "@/features/dev-tools/types";

export default {
  id: DEV_SCENARIO_IDS.worldsNoSearchResults,
  scope: { kind: "route", routeId: "library.worlds" },
  requiresGlobalScenarioId: DEV_SCENARIO_IDS.libraryEmptyState,
  name: "Search returns no results",
  description:
    "Keep Worlds available, but make the current search return no matches.",
  keywords: ["worlds", "empty", "search", "no results"],
} satisfies DevScenarioDefinition;
