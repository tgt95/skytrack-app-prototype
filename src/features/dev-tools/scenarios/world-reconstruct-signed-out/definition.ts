import type { DevScenarioDefinition } from "@/features/dev-tools/types";
export default {
  id: "world-reconstruct-signed-out",
  scope: { kind: "route", routeId: "library.worlds" },
  name: "World reconstruction · signed out",
  description: "Show the sign-in requirement for Cloud reconstruction.",
  keywords: ["world", "reconstruction", "cloud", "sign in"],
} satisfies DevScenarioDefinition;
