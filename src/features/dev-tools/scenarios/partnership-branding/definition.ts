import { DEV_SCENARIO_IDS } from "@/shared/dev-scenario-state";
import type { DevScenarioDefinition } from "@/features/dev-tools/types";

const partnershipBrandingScenario = {
  id: DEV_SCENARIO_IDS.partnershipBranding,
  scope: { kind: "global" },
  name: "Partnership branding",
  description:
    "Show partner logo with SkyTrack attribution in the Library header.",
  keywords: ["partnership", "partner", "branding", "logo"],
} satisfies DevScenarioDefinition;

export default partnershipBrandingScenario;
