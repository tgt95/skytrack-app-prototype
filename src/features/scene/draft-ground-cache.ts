import type { Viewer } from "cesium";

export type DraftGroundPoint = Readonly<{ x: number; y: number }>;
export type DraftGroundHeight = number | null;

export type DraftGroundCacheOptions = Readonly<{
  /** Maximum recent sample values retained for each Viewer. */
  maxEntries?: number;
  /** How long an unavailable sample is reused before a later call retries it. */
  unavailableRetryMs?: number;
}>;

export type DraftGroundCache = Readonly<{
  /**
   * Return ground heights aligned with `points`, sampling only cache misses.
   * `contextKey` must include World surface/transform identity, mission origin,
   * and terrain readiness. Ordered point geometry is added to that key here.
   * A null result becomes eligible for retry after the configured TTL, when a
   * subsequent call is made; this helper does not schedule another call.
   */
  sample(
    viewer: Viewer,
    contextKey: string,
    points: readonly DraftGroundPoint[],
    sampleMissing: (points: readonly DraftGroundPoint[]) => readonly DraftGroundHeight[],
    now?: number,
  ): DraftGroundHeight[];
  /** Release the cache entries associated with one Viewer. */
  clear(viewer: Viewer): void;
}>;

type CacheEntry = { value: DraftGroundHeight; sampledAt: number };
type GeometryBatch = Map<string, CacheEntry>;
type ViewerCache = Map<string, GeometryBatch>;

const DEFAULT_MAX_ENTRIES = 4096;
const DEFAULT_UNAVAILABLE_RETRY_MS = 250;

/**
 * Create one bounded ground cache for a scene lifecycle. Entries are isolated
 * by Viewer and keyed by caller context plus the complete ordered geometry.
 * Spacing, orientation, and cursor state should stay out of `contextKey` when
 * the sampled polygon and its world surface have not changed.
 *
 * Example:
 * ```ts
 * const heights = cache.sample(viewer, `${surfaceKey}:${origin.lat}:${origin.lng}:${worldReady}`, ring, sampleWorld);
 * ```
 */
export function createDraftGroundCache(options: DraftGroundCacheOptions = {}): DraftGroundCache {
  const maxEntries = Math.max(1, Math.floor(options.maxEntries ?? DEFAULT_MAX_ENTRIES));
  const unavailableRetryMs = Math.max(0, options.unavailableRetryMs ?? DEFAULT_UNAVAILABLE_RETRY_MS);
  const viewers = new WeakMap<Viewer, ViewerCache>();

  return {
    sample(viewer, contextKey, points, sampleMissing, now = Date.now()) {
      const hasSampleablePoint = points.some((point) => Number.isFinite(point.x) && Number.isFinite(point.y));
      if (!hasSampleablePoint) return Array(points.length).fill(null);

      let entries = viewers.get(viewer);
      if (!entries) {
        entries = new Map();
        viewers.set(viewer, entries);
      }

      const geometryKey = JSON.stringify(
        points.map((point) => (Number.isFinite(point.x) && Number.isFinite(point.y) ? [point.x, point.y] : null)),
      );
      const batchKey = JSON.stringify([contextKey, geometryKey]);
      let batch = entries.get(batchKey);
      if (batch) {
        entries.delete(batchKey);
        entries.set(batchKey, batch);
      } else {
        batch = new Map();
        entries.set(batchKey, batch);
      }
      const result: DraftGroundHeight[] = Array(points.length).fill(null);
      const misses: number[] = [];

      points.forEach((point, index) => {
        if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return;
        const entry = batch?.get(pointKey(point));
        if (entry && (entry.value !== null || now - entry.sampledAt < unavailableRetryMs)) {
          result[index] = entry.value;
        } else {
          misses.push(index);
        }
      });

      if (misses.length > 0) {
        const missingPoints = misses
          .map((index) => points[index])
          .filter((point): point is DraftGroundPoint => !!point);
        let sampled: readonly DraftGroundHeight[] = [];
        try {
          sampled = sampleMissing(missingPoints);
        } catch {
          sampled = [];
        }
        const completeResult = sampled.length === missingPoints.length;
        misses.forEach((index, sampleIndex) => {
          const candidate = completeResult ? sampled[sampleIndex] : null;
          const value = typeof candidate === "number" && Number.isFinite(candidate) ? candidate : null;
          const point = points[index];
          if (!point) return;
          batch?.set(pointKey(point), { value, sampledAt: now });
          result[index] = value;
        });
      }

      // Extremely large batches still produce a result, but stay uncached so
      // one ring cannot exceed the per-Viewer sample budget by itself.
      if (batch.size > maxEntries) entries.delete(batchKey);
      let sampleCount = [...entries.values()].reduce((total, values) => total + values.size, 0);
      while (sampleCount > maxEntries) {
        const oldest = entries.keys().next().value;
        if (oldest === undefined) break;
        const removed = entries.get(oldest)?.size ?? 0;
        entries.delete(oldest);
        sampleCount -= removed;
      }
      return result;
    },
    clear(viewer) {
      viewers.delete(viewer);
    },
  };
}

function pointKey(point: DraftGroundPoint): string {
  return `${point.x},${point.y}`;
}
