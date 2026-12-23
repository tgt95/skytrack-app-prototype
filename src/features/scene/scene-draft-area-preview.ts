import { isValidRing, type EnuPoint } from "@/domain/mission-model";

export type AreaDraftPoint = EnuPoint & { z?: number };

export interface AreaDraftPreview {
  edge: Readonly<{ from: AreaDraftPoint; to: AreaDraftPoint }>;
  closingEdge: Readonly<{ from: AreaDraftPoint; to: AreaDraftPoint }> | null;
  candidateRing: AreaDraftPoint[] | null;
}

const AREA_START_SNAP_METERS = 2;

/** Resolve cursor-only Area preview geometry without changing placed points. */
export function areaDraftPreview(
  points: readonly AreaDraftPoint[],
  cursor: AreaDraftPoint | null,
  closeAtStart: boolean,
): AreaDraftPreview | null {
  if (!cursor || points.length === 0) return null;
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last) return null;

  const snapToStart = closeAtStart && Math.hypot(cursor.x - first.x, cursor.y - first.y) <= AREA_START_SNAP_METERS;
  const endpoint = snapToStart ? first : cursor;
  const candidateRing = points.length >= 2 && !snapToStart ? [...points, cursor] : null;

  return {
    edge: { from: last, to: endpoint },
    closingEdge: points.length >= 2 && !snapToStart ? { from: cursor, to: first } : null,
    candidateRing: candidateRing && isValidRing(candidateRing) ? candidateRing : null,
  };
}
