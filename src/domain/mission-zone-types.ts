export type MissionZoneKind = "exclusion" | "inclusion" | "noLanding";
export type ZoneTool = "avoid" | "inclusion" | "noLanding";

export function isZoneTool(tool: string): tool is ZoneTool {
  return tool === "avoid" || tool === "inclusion" || tool === "noLanding";
}

export function zoneKindForTool(tool: ZoneTool): MissionZoneKind {
  return tool === "inclusion" || tool === "noLanding" ? tool : "exclusion";
}

export function zoneKindOf(zone: { zoneKind?: MissionZoneKind }): MissionZoneKind {
  return zone.zoneKind ?? "exclusion";
}
