import type { MissionMoveTarget } from "@/domain/mission-move";

export interface ActiveTargetMoveBridge {
  target: MissionMoveTarget;
  referenceAltM: number;
  onDragStart?: () => void;
  onDragDelta: (dx: number, dy: number) => void;
  onDragEnd?: () => void;
}
