import type { DevScenarioDefinition } from "@/features/dev-tools/types";
export default {
  id: "world-sync-waf-blocked",
  scope: { kind: "route", routeId: "library.worlds.detail" },
  name: "World sync · WAF blocked",
  description: "Show blocked metadata checks before upload.",
  keywords: ["world", "sync", "cloud"],
} satisfies DevScenarioDefinition;
