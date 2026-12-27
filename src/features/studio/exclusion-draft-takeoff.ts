import {
  circleFootprint,
  findTakeoffExclusionConflict,
  isValidRing,
  type AvoidZone,
  type StudioMission,
} from "@/domain/mission-model";
import { buildExclusionPlacementRecord, type ExclusionPlacementDraftState } from "./exclusion-placement-state";

export function exclusionTakeoffMessageForZone(mission: StudioMission, zone: AvoidZone): string | null {
  const conflict = findTakeoffExclusionConflict(mission, [zone]);
  return conflict ? `Exclusion overlaps Take-off for ${conflict.droneId}. Move Take-off or resize the zone.` : null;
}

export function exclusionDraftTakeoffMessage(
  mission: StudioMission,
  points: readonly { x: number; y: number }[],
  heightM: number,
  draft: ExclusionPlacementDraftState,
  clearanceM: number,
): string | null {
  const built = buildExclusionPlacementRecord(points, heightM, draft);
  if (!built.ok || !built.placement.resolved) return null;
  const candidate: AvoidZone = {
    id: "pending-exclusion",
    label: "Pending Exclusion zone",
    zoneKind: "exclusion",
    shape: "polygon",
    points: [...points],
    heightM,
    clearanceM,
    baseAltM: Math.max(0, built.placement.resolved.bottomZ),
    placement: built.placement,
  };
  return exclusionTakeoffMessageForZone(mission, candidate);
}

export function nonPlacedExclusionDraftTakeoffMessage(
  mission: StudioMission,
  input: {
    points: readonly { x: number; y: number }[];
    shape: "polygon" | "cylinder";
    cursor: { x: number; y: number } | null;
    heightM: number;
    clearanceM: number;
    baseAltM: number;
  },
): string | null {
  const center = input.points[0];
  const radius = center && input.cursor ? Math.hypot(input.cursor.x - center.x, input.cursor.y - center.y) : 0;
  const points = input.shape === "cylinder" && center && radius >= 0.5 ? circleFootprint(center, radius) : input.points;
  if (!isValidRing([...points])) return null;
  return exclusionTakeoffMessageForZone(mission, {
    id: "pending-non-placed-exclusion",
    label: "Pending Exclusion zone",
    zoneKind: "exclusion",
    shape: "polygon",
    points: [...points],
    heightM: input.heightM,
    clearanceM: input.clearanceM,
    baseAltM: input.baseAltM,
  });
}

export function exclusionDraftTakeoffGate(
  mission: StudioMission,
  points: readonly { x: number; y: number }[],
  heightM: number,
  draft: ExclusionPlacementDraftState,
  clearanceM: number,
  status: ExclusionPlacementDraftState["status"],
  canCommit: boolean,
  statusMessage: string | null,
) {
  const message = exclusionDraftTakeoffMessage(mission, points, heightM, draft, clearanceM);
  return {
    status: message ? ("collision" as const) : status,
    statusMessage: message ?? statusMessage,
    commitGate: { ok: canCommit && !message, reason: message ?? statusMessage },
  };
}
