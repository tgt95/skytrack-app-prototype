import { DEV_SCENARIO_IDS } from "@/shared/dev-scenario-state";
import type { DevScenarioDefinition } from "@/features/dev-tools/types";

const libraryDefaultThumbnailScenario = {
  id: DEV_SCENARIO_IDS.libraryDefaultThumbnail,
  scope: { kind: "global" },
  currentRouteScope: "library",
  name: "Card thumbnails · Default",
  description: "Show empty thumbnails when card images are unavailable.",
  keywords: ["thumbnail", "image", "fallback", "empty", "card"],
} satisfies DevScenarioDefinition;

export default libraryDefaultThumbnailScenario;
