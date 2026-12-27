import type { SurfaceVector3, SurfaceTriangle } from "./exclusion-surface-types";
import { clipSurfaceToConvex } from "./exclusion-surface-clipping";
const EPS = 1e-10;
const trianglePoints = (t: SurfaceTriangle) => [t.a, t.b, t.c];
const projectedArea = (p: readonly SurfaceVector3[]) =>
  p.reduce((sum, a, i) => {
    const b = p[(i + 1) % p.length];
    return b ? sum + a.x * b.y - a.y * b.x : sum;
  }, 0) / 2;
const fail = (code: "GEOMETRY_BUDGET", message: string) => ({ ok: false as const, diagnostic: { code, message } });
export function extendStepSupport(
  normals: SurfaceVector3[],
  neighbors: number[][],
  pieces: SurfaceTriangle[][],
  selected: Set<number>,
  queue: number[],
  seedNormalZ: number,
  area: number,
) {
  // Cross a vertical step only into a same-facing sheet whose projected
  // interior does not overlap the selected sheet. Finish each sheet before
  // considering connectors, so a wall cannot turn a floor into its roof.
  const vertical = (index: number) => {
    const n = normals[index];
    return n && Math.abs(n.z) <= Math.hypot(n.x, n.y, n.z) * 1e-6;
  };
  const verticalSeen = new Set<number>();
  const risers = new Set<number>();
  let bridgeWork = 0;
  for (let supportCursor = 0; supportCursor < queue.length; supportCursor++) {
    const support = queue[supportCursor];
    if (support === undefined) continue;
    for (const connector of neighbors[support] ?? []) {
      if (!vertical(connector) || verticalSeen.has(connector)) continue;
      const wall = [connector];
      verticalSeen.add(connector);
      const adjacent = new Set<number>();
      for (let wi = 0; wi < wall.length; wi++) {
        for (const next of neighbors[wall[wi] ?? -1] ?? []) {
          if (++bridgeWork > 1_000_000) return fail("GEOMETRY_BUDGET", "Step adjacency budget exceeded.");
          if (vertical(next)) {
            if (!verticalSeen.has(next)) {
              verticalSeen.add(next);
              wall.push(next);
            }
          } else if (!selected.has(next) && pieces[next]?.length && (normals[next]?.z ?? 0) * seedNormalZ > 0) {
            adjacent.add(next);
          }
        }
      }
      const candidateSeen = new Set<number>();
      for (const entry of adjacent) {
        if (candidateSeen.has(entry)) continue;
        const group = [entry];
        candidateSeen.add(entry);
        for (let gi = 0; gi < group.length; gi++) {
          const current = group[gi];
          const n = normals[current ?? -1];
          if (!n) continue;
          for (const next of neighbors[current ?? -1] ?? []) {
            const nn = normals[next];
            if (
              !nn ||
              selected.has(next) ||
              candidateSeen.has(next) ||
              vertical(next) ||
              !pieces[next]?.length ||
              nn.z * seedNormalZ <= 0 ||
              n.x * nn.x + n.y * nn.y + n.z * nn.z <= 0
            )
              continue;
            candidateSeen.add(next);
            group.push(next);
          }
        }
        let overlaps = false;
        for (const candidate of group.flatMap((i) => pieces[i] ?? [])) {
          const cb = trianglePoints(candidate);
          if (projectedArea(cb) < 0) cb.reverse();
          for (const existing of [...selected].flatMap((i) => pieces[i] ?? [])) {
            if (++bridgeWork > 1_000_000) return fail("GEOMETRY_BUDGET", "Step overlap budget exceeded.");
            if (
              Math.abs(projectedArea(clipSurfaceToConvex(trianglePoints(existing), cb))) > Math.max(EPS, area * 1e-9)
            ) {
              overlaps = true;
              break;
            }
          }
          if (overlaps) break;
        }
        if (!overlaps) for (const index of wall) risers.add(index);
        if (!overlaps)
          for (const index of group)
            if (!selected.has(index)) {
              selected.add(index);
              queue.push(index);
            }
      }
    }
  }

  return { ok: true as const, risers };
}
