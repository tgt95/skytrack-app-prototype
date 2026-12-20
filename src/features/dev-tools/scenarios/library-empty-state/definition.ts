import { DEV_SCENARIO_IDS } from "@/shared/dev-scenario-state";
import type { DevScenarioDefinition } from "@/features/dev-tools/types";

const libraryEmptyStateScenario = {
  id: DEV_SCENARIO_IDS.libraryEmptyState,
  scope: { kind: "global" },
  currentRouteScope: "library",
  name: "State view · No items",
  description: "Show routes and workspaces with no items in their collections.",
  keywords: ["empty", "no items", "no data", "library", "workspace"],
} satisfies DevScenarioDefinition;

export default libraryEmptyStateScenario;
