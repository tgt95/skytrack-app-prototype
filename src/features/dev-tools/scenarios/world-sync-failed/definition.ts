import type { DevScenarioDefinition } from "@/features/dev-tools/types";
export default {
  id: "world-sync-failed",
  scope: { kind: "route", routeId: "library.worlds.detail" },
  name: "World sync · failed",
  description: "Show a failed cloud sync with retry.",
  keywords: ["world", "sync", "cloud"],
} satisfies DevScenarioDefinition;
