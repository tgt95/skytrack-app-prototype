import { DEV_SCENARIO_IDS } from "@/shared/dev-scenario-state";
import type { DevScenarioDefinition } from "@/features/dev-tools/types";

export default {
  id: DEV_SCENARIO_IDS.aiModelsNoCategoryResults,
  scope: { kind: "route", routeId: "library.aimodels" },
  requiresGlobalScenarioId: DEV_SCENARIO_IDS.libraryEmptyState,
  name: "Shared category has no models",
  description: "Keep models in other categories, but leave Shared empty.",
  keywords: ["AI models", "empty", "category", "shared", "no results"],
} satisfies DevScenarioDefinition;
