import { triangulatePlacementRing } from "./exclusion-surface-patch";
import type { PlacementPoint2 } from "./exclusion-placement-types";
import type { SurfaceHit, SurfaceVector3 } from "./exclusion-surface-types";
import type { ExclusionSolidMesh } from "./exclusion-solid-query";
export type RelativeVolumeResult =
  | { readonly ok: true; readonly mesh: ExclusionSolidMesh; readonly bottomZ: number; readonly topZ: number }
  | { readonly ok: false; readonly diagnostic: { readonly code: string; readonly message: string } };
const fail = (code: string, message: string): RelativeVolumeResult => ({ ok: false, diagnostic: { code, message } });
const key = (p: PlacementPoint2) => `${p.x},${p.y}`;
export function relativeVolumeSamplePoints(boundary: readonly PlacementPoint2[]): readonly PlacementPoint2[] | null {
  return triangulatePlacementRing(boundary)?.ring ?? null;
}
function closeMesh(
  points: readonly PlacementPoint2[],
  tris: readonly [number, number, number][],
  lows: readonly number[],
  highs: readonly number[],
): ExclusionSolidMesh {
  const vertices: SurfaceVector3[] = [
    ...points.map((p, i) => ({ x: p.x, y: p.y, z: lows[i] ?? 0 })),
    ...points.map((p, i) => ({ x: p.x, y: p.y, z: highs[i] ?? 1 })),
  ];
  const n = points.length,
    indices: number[] = [];
  for (const [a, b, c] of tris) {
    indices.push(n + a, n + b, n + c, c, b, a);
  }
  const edgeCount = new Map<string, { count: number; edge: [number, number] }>();
  for (const [a, b, c] of tris)
    for (const [u, v] of [
      [a, b],
      [b, c],
      [c, a],
    ] as const) {
      const k = `${Math.min(u, v)}:${Math.max(u, v)}`,
        record = edgeCount.get(k);
      if (record) record.count++;
      else edgeCount.set(k, { count: 1, edge: [u, v] });
    }
  for (const {
    count,
    edge: [u, v],
  } of edgeCount.values())
    if (count === 1) indices.push(u, v, n + v, u, n + v, n + u);
  return { frame: "MISSION_ENU_METERS", vertices, indices };
}
/** Builds a closed polygon prism directly from the picked boundary anchors. */
export function buildRelativeExclusionVolume(input: {
  readonly boundary: readonly PlacementPoint2[];
  readonly anchors: readonly SurfaceHit[];
  readonly mode: "surface" | "offset";
  readonly heightM: number;
}): RelativeVolumeResult {
  if (!Number.isFinite(input.heightM) || input.heightM <= 0)
    return fail("INVALID_SETTINGS", "Zone height must be positive.");
  if (input.anchors.length !== input.boundary.length || input.anchors.length < 3 || input.anchors.length > 128)
    return fail("INVALID_FOOTPRINT", "Place between 3 and 128 boundary points.");
  const triangulated = triangulatePlacementRing(input.boundary);
  if (!triangulated) return fail("INVALID_FOOTPRINT", "Footprint must be a finite simple polygon.");
  const anchorByPoint = new Map(
    input.anchors.map((anchor) => [key({ x: anchor.position.x, y: anchor.position.y }), anchor]),
  );
  const ringAnchors = triangulated.ring.map((point) => anchorByPoint.get(key(point)));
  if (ringAnchors.some((anchor) => !anchor || !Number.isFinite(anchor.position.z)))
    return fail("INVALID_FOOTPRINT", "Boundary anchors must have finite surface heights.");
  const points = triangulated.ring;
  const ids = new Map(points.map((point, index) => [key(point), index]));
  const triangles = triangulated.triangles.map(
    (triangle) => triangle.map((point) => ids.get(key(point)) ?? -1) as [number, number, number],
  );
  if (triangles.some((triangle) => triangle.some((id) => id < 0)))
    return fail("INVALID_FOOTPRINT", "Polygon triangulation failed.");
  const anchorFloors = ringAnchors.map((anchor) => anchor!.position.z);
  const base = Math.max(...input.anchors.map((anchor) => anchor.position.z));
  const lows = input.mode === "surface" ? anchorFloors : points.map(() => base);
  const flatTop = (input.mode === "surface" ? Math.max(...lows) : base) + input.heightM;
  const highs = points.map(() => flatTop);
  const mesh = closeMesh(points, triangles, lows, highs);
  return { ok: true, mesh, bottomZ: Math.min(...lows), topZ: flatTop };
}
