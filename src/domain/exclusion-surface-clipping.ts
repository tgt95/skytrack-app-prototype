import type { SurfaceVector3 } from "./exclusion-surface-types";
import type { PlacementPoint2 } from "./exclusion-placement-types";
const EPS = 1e-10;
const cross2 = (a: PlacementPoint2, b: PlacementPoint2, c: PlacementPoint2) =>
  (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
export function clipSurfaceHalfSpace(
  points: readonly SurfaceVector3[],
  distance: (p: SurfaceVector3) => number,
): SurfaceVector3[] {
  const out: SurfaceVector3[] = [];
  if (!points.length) return out;
  let previous = points[points.length - 1];
  if (!previous) return out;
  const signed = (p: SurfaceVector3) => {
    const d = distance(p);
    return Math.abs(d) <= EPS ? 0 : d;
  };
  let pd = signed(previous);
  for (const current of points) {
    const cd = signed(current);
    if (pd >= 0 !== cd >= 0) {
      const t = Math.max(0, Math.min(1, pd / (pd - cd)));
      out.push({
        x: previous.x + t * (current.x - previous.x),
        y: previous.y + t * (current.y - previous.y),
        z: previous.z + t * (current.z - previous.z),
      });
    }
    if (cd >= 0) out.push(current);
    previous = current;
    pd = cd;
  }
  return out;
}
export function clipSurfaceToConvex(
  points: readonly SurfaceVector3[],
  clip: readonly PlacementPoint2[],
): SurfaceVector3[] {
  let result = [...points];
  for (let i = 0; i < clip.length; i++) {
    const a = clip[i],
      b = clip[(i + 1) % clip.length];
    if (a && b) result = clipSurfaceHalfSpace(result, (p) => cross2(a, b, p));
  }
  return result;
}
