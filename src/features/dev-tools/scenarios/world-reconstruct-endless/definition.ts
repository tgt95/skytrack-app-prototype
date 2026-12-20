import { DEV_SCENARIO_IDS } from "@/shared/dev-scenario-state";
import type { DevScenarioDefinition } from "@/features/dev-tools/types";

export default {
  id: DEV_SCENARIO_IDS.worldReconstructEndless,
  scope: { kind: "global" },
  currentRouteScope: "worlds",
  name: "World reconstruction · endless timer",
  description: "Keep the reconstruction timer running endlessly to preview the loading state.",
  keywords: ["world", "reconstruction", "timer", "endless", "loading", "animation"],
} satisfies DevScenarioDefinition;
