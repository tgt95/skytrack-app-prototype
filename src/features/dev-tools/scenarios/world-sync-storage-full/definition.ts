import type { DevScenarioDefinition } from "@/features/dev-tools/types";
export default {
  id: "world-sync-storage-full",
  scope: { kind: "route", routeId: "library.worlds.detail" },
  name: "World sync · storage full",
  description: "Show the workspace cloud storage limit.",
  keywords: ["world", "sync", "cloud"],
} satisfies DevScenarioDefinition;
