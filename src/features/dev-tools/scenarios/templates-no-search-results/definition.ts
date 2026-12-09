import { DEV_SCENARIO_IDS } from "@/shared/dev-scenario-state";
import type { DevScenarioDefinition } from "@/features/dev-tools/types";

export default {
  id: DEV_SCENARIO_IDS.templatesNoSearchResults,
  scope: { kind: "route", routeId: "library.templates" },
  requiresGlobalScenarioId: DEV_SCENARIO_IDS.libraryEmptyState,
  name: "Search returns no results",
  description:
    "Keep templates available, but make the current search return no matches.",
  keywords: ["templates", "empty", "search", "no results"],
} satisfies DevScenarioDefinition;
