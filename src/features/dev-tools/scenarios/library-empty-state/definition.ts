import { DEV_SCENARIO_IDS } from "@/shared/dev-scenario-state";
import type { DevScenarioDefinition } from "@/features/dev-tools/types";

const libraryEmptyStateScenario = {
  id: DEV_SCENARIO_IDS.libraryEmptyState,
  scope: { kind: "global" },
  name: "Library · Empty state",
  description: "Show empty collections across Library routes and workspaces.",
  keywords: ["empty", "no data", "library", "workspace", "collections"],
} satisfies DevScenarioDefinition;

export default libraryEmptyStateScenario;
