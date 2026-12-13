import type { EnuPoint } from "./mission-types";

/** Find the shortest visible-vertex connector that stays inside a ring. */
export function connectorInsideRing(
  from: EnuPoint,
  to: EnuPoint,
  ring: EnuPoint[],
  segmentInsideRing: (a: EnuPoint, b: EnuPoint, ring: EnuPoint[]) => boolean,
): EnuPoint[] {
  if (segmentInsideRing(from, to, ring)) return [from, to];
  const nodes = [from, to, ...ring];
  const distance = nodes.map(() => Number.POSITIVE_INFINITY);
  const previous = nodes.map(() => -1);
  const visited = nodes.map(() => false);
  distance[0] = 0;
  for (let step = 0; step < nodes.length; step += 1) {
    let current = -1;
    for (let index = 0; index < nodes.length; index += 1) {
      const candidateDistance = distance[index];
      const currentDistance = current < 0 ? undefined : distance[current];
      if (
        !visited[index] &&
        candidateDistance !== undefined &&
        (currentDistance === undefined || candidateDistance < currentDistance)
      )
        current = index;
    }
    const currentDistance = distance[current];
    if (current < 0 || currentDistance === undefined || !Number.isFinite(currentDistance)) break;
    if (current === 1) break;
    visited[current] = true;
    for (let candidate = 0; candidate < nodes.length; candidate += 1) {
      const currentNode = nodes[current];
      const candidateNode = nodes[candidate];
      if (
        !currentNode ||
        !candidateNode ||
        candidate === current ||
        visited[candidate] ||
        !segmentInsideRing(currentNode, candidateNode, ring)
      )
        continue;
      const nextDistance =
        currentDistance + Math.hypot(candidateNode.x - currentNode.x, candidateNode.y - currentNode.y);
      const candidateDistance = distance[candidate];
      if (candidateDistance !== undefined && nextDistance < candidateDistance) {
        distance[candidate] = nextDistance;
        previous[candidate] = current;
      }
    }
  }
  const endDistance = distance[1];
  if (endDistance === undefined || !Number.isFinite(endDistance)) return [from, to];
  const route: EnuPoint[] = [];
  for (let at: number | undefined = 1; at !== undefined && at >= 0; at = previous[at]) {
    const node = nodes[at];
    if (node) route.push(node);
    if (at === 0) break;
  }
  return route.reverse();
}
