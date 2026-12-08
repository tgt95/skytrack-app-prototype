import type { DevScenarioDefinition } from "@/features/dev-tools/types";
export default {
  id: "world-reconstruct-failed",
  scope: { kind: "route", routeId: "library.worlds.reconstruct" },
  name: "World reconstruction · failed",
  description: "Show a failed reconstruction with a retry action.",
  keywords: ["world", "reconstruction", "failure", "retry"],
} satisfies DevScenarioDefinition;
