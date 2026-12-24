/* Sequence-row drag payloads and shared row classes.
   Payload shape and malformed-drag handling stay identical to the previous
   inline implementation in `sequence-controls.tsx`. */

import type { DragEvent } from "react";

const SEQUENCE_DRAG_MIME = "application/x-skytrack-sequence-item";
export const SEQUENCE_LIST_ITEM_BASE_CLASS =
  "relative rounded-none first:[border-top-left-radius:var(--radius)] first:[border-top-right-radius:var(--radius)] last:[border-bottom-left-radius:var(--radius)] last:[border-bottom-right-radius:var(--radius)]";
export const SEQUENCE_LIST_ITEM_CLASS = SEQUENCE_LIST_ITEM_BASE_CLASS;
export const SEQUENCE_ROW_LEADING_SLOT_CLASS = "flex-[0_0_auto] min-w-7.5";
export const SEQUENCE_ROW_LEADING_BADGE_CLASS = "w-full rounded-(--radius)";

export type SequenceDragItem =
  | { kind: "waypoint"; id: string; routeId: string }
  | { kind: "action"; id: string; waypointId: string; routeId: string }
  | { kind: "ai-workflow-start"; id: string; routeId: string }
  | { kind: "ai-workflow-stop"; id: string; routeId: string };
export type SequenceDropPosition = "before" | "after";

export function sequenceDropPosition(event: DragEvent<HTMLElement>): SequenceDropPosition {
  const bounds = event.currentTarget.getBoundingClientRect();
  return event.clientY < bounds.top + bounds.height / 2 ? "before" : "after";
}

export function hasSequenceDrag(event: DragEvent<HTMLElement>): boolean {
  return Array.from(event.dataTransfer.types).includes(SEQUENCE_DRAG_MIME);
}

export function readSequenceDragItem(event: DragEvent<HTMLElement>): SequenceDragItem | null {
  try {
    const value = JSON.parse(event.dataTransfer.getData(SEQUENCE_DRAG_MIME)) as SequenceDragItem;
    if (
      value &&
      (value.kind === "waypoint" ||
        value.kind === "action" ||
        value.kind === "ai-workflow-start" ||
        value.kind === "ai-workflow-stop")
    )
      return value;
  } catch {
    // Ignore malformed or external drag payloads.
  }
  return null;
}

export function writeSequenceDragItem(event: DragEvent<HTMLElement>, item: SequenceDragItem) {
  event.dataTransfer.setData(SEQUENCE_DRAG_MIME, JSON.stringify(item));
  event.dataTransfer.effectAllowed = "move";
}

/** Actions run after arrival. Dropping before a waypoint attaches to the
 * previous waypoint in this rendered sequence, never another Route or Area. */
export function actionDropWaypointId(
  waypointIds: readonly string[],
  targetWaypointId: string,
  position: SequenceDropPosition,
): string | null {
  const index = waypointIds.indexOf(targetWaypointId);
  if (index < 0) return null;
  return waypointIds[Math.max(0, index - (position === "before" ? 1 : 0))] ?? null;
}
