import type { DevScenarioDefinition } from "@/features/dev-tools/types";
export default {
  id: "world-reconstruct-video-too-long",
  scope: { kind: "route", routeId: "library.worlds" },
  name: "World reconstruction · video too long",
  description: "Reject a video beyond the reconstruction duration limit.",
  keywords: ["world", "video", "validation", "duration"],
} satisfies DevScenarioDefinition;
