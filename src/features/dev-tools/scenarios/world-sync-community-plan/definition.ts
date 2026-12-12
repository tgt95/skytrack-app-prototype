import type { DevScenarioDefinition } from "@/features/dev-tools/types";
export default {
  id: "world-sync-community-plan",
  scope: { kind: "route", routeId: "library.worlds.detail" },
  name: "World sync · Community plan",
  description: "Show the cloud sync plan gate.",
  keywords: ["world", "sync", "cloud"],
} satisfies DevScenarioDefinition;
