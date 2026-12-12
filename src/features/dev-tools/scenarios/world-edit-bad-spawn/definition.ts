import type { DevScenarioDefinition } from "@/features/dev-tools/types";
export default {
  id: "world-edit-bad-spawn",
  scope: { kind: "route", routeId: "library.worlds.edit" },
  name: "World editing · bad spawn",
  description: "Simulate a spawn point with no collision surface.",
  keywords: ["world", "spawn", "collision"],
} satisfies DevScenarioDefinition;
