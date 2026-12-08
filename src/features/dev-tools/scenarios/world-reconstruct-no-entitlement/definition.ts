import type { DevScenarioDefinition } from "@/features/dev-tools/types";
export default {
  id: "world-reconstruct-no-entitlement",
  scope: { kind: "route", routeId: "library.worlds" },
  name: "World reconstruction · no entitlement",
  description: "Show the Community plan reconstruction limit.",
  keywords: ["world", "reconstruction", "plan", "entitlement"],
} satisfies DevScenarioDefinition;
