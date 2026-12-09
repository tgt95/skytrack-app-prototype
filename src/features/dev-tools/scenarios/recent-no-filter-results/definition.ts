import { DEV_SCENARIO_IDS } from "@/shared/dev-scenario-state";
import type { DevScenarioDefinition } from "@/features/dev-tools/types";

export default {
  id: DEV_SCENARIO_IDS.recentNoFilterResults,
  scope: { kind: "route", routeId: "library.recent" },
  requiresGlobalScenarioId: DEV_SCENARIO_IDS.libraryEmptyState,
  name: "Filters return no results",
  description:
    "Keep recent missions, but make workspace/user filters return no matches.",
  keywords: ["recent", "empty", "filter", "no results"],
} satisfies DevScenarioDefinition;
