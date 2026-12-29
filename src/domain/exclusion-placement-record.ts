import type { AvoidZone, EnuPoint, StudioMission } from "./mission-types";
import type { SurfaceHit, SurfaceMeshIdentity, SurfaceVector3 } from "./exclusion-surface-types";
import { isValidRing } from "./area-scan";
import { sameSurfaceIdentity } from "./exclusion-surface-patch";
import { missionPointToSurfaceEnu } from "./exclusion-coordinate-frame";
import {
  classifyExclusionSolidPoint,
  freezeExclusionSolidMesh,
  intersectExclusionSolidSegment,
  validateExclusionSolidMesh,
  type ExclusionSolidMesh,
} from "./exclusion-solid-query";
export interface ExclusionPlacementRecord {
  readonly version: 1;
  readonly mode: "surface" | "offset";
  readonly minimumGapM: number;
  readonly source: SurfaceMeshIdentity;
  readonly anchors: readonly SurfaceHit[];
  readonly resolved?: {
    readonly key: string;
    readonly mesh: ExclusionSolidMesh;
    readonly bottomZ: number;
    readonly topZ: number;
  };
}
export interface ExclusionPlacementZoneInput {
  readonly points: readonly EnuPoint[];
  readonly heightM?: number;
  readonly shape?: "polygon" | "cylinder";
  readonly zoneKind?: "exclusion" | "inclusion" | "noLanding";
}
export interface ExclusionPlacementRecordDiagnostic {
  readonly code:
    | "INVALID_PLACEMENT"
    | "UNSUPPORTED_PLACEMENT"
    | "UNRESOLVED_PLACEMENT"
    | "STALE_RESOLUTION"
    | "STALE_WORLD"
    | "INVALID_QUERY";
  readonly message: string;
}
export type ExclusionPlacementRecordResult =
  | { readonly ok: true; readonly placement: ExclusionPlacementRecord }
  | { readonly ok: false; readonly diagnostic: ExclusionPlacementRecordDiagnostic };
export interface PlacedExclusionQueryOptions {
  readonly clearanceM?: number;
  readonly resolveGround?: (point: EnuPoint) => number;
  readonly expectedSource?: SurfaceMeshIdentity;
}
type Failure = Extract<ExclusionPlacementRecordResult, { ok: false }>;
const failure = (code: ExclusionPlacementRecordDiagnostic["code"], message: string): Failure => ({
  ok: false,
  diagnostic: { code, message },
});
const object = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const onlyKeys = (v: Record<string, unknown>, allowed: readonly string[]) =>
  Object.keys(v).every((key) => allowed.includes(key));
const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const text = (v: unknown, max = 4096): v is string => typeof v === "string" && v.length > 0 && v.length <= max;
const vector = (v: unknown): v is SurfaceVector3 =>
  object(v) && onlyKeys(v, ["x", "y", "z"]) && finite(v.x) && finite(v.y) && finite(v.z);
function identity(v: unknown): v is SurfaceMeshIdentity {
  return (
    object(v) &&
    onlyKeys(v, ["worldId", "revisionId", "assetId", "transformKey"]) &&
    text(v.worldId) &&
    text(v.revisionId) &&
    text(v.assetId) &&
    text(v.transformKey)
  );
}
function hit(v: unknown, source: SurfaceMeshIdentity): v is SurfaceHit {
  if (
    !object(v) ||
    !onlyKeys(v, [
      "frame",
      "identity",
      "primitiveId",
      "triangleIndex",
      "position",
      "normal",
      "barycentric",
      "distanceM",
      "side",
    ]) ||
    v.frame !== "MISSION_ENU_METERS" ||
    !identity(v.identity) ||
    !sameSurfaceIdentity(v.identity, source)
  )
    return false;
  if (
    !text(v.primitiveId) ||
    !Number.isInteger(v.triangleIndex) ||
    (v.triangleIndex as number) < 0 ||
    (v.triangleIndex as number) > 0xffffffff
  )
    return false;
  if (
    !vector(v.position) ||
    !vector(v.normal) ||
    !finite(v.distanceM) ||
    v.distanceM < 0 ||
    (v.side !== "front" && v.side !== "back")
  )
    return false;
  const normalLength = Math.hypot(v.normal.x, v.normal.y, v.normal.z);
  if (!Number.isFinite(normalLength) || normalLength === 0) return false;
  return (
    Array.isArray(v.barycentric) &&
    v.barycentric.length === 3 &&
    v.barycentric.every((n) => finite(n) && n >= -1e-8 && n <= 1 + 1e-8) &&
    Math.abs(v.barycentric.reduce((sum: number, n: number) => sum + n, 0) - 1) <= 1e-6
  );
}
const identityValues = (v: SurfaceMeshIdentity) => [v.worldId, v.revisionId, v.assetId, v.transformKey];
const vectorValues = (v: SurfaceVector3) => [v.x, v.y, v.z];

export function placementInputKey(
  zone: Pick<ExclusionPlacementZoneInput, "points" | "heightM">,
  placement: Pick<ExclusionPlacementRecord, "mode" | "minimumGapM" | "source" | "anchors">,
): string {
  return `exclusion-placement:v1:${JSON.stringify([
    zone.points.map((p) => [p.x, p.y]),
    zone.heightM ?? 15,
    placement.mode,
    placement.minimumGapM,
    identityValues(placement.source),
    placement.anchors.map((a) => [
      a.primitiveId,
      a.triangleIndex,
      vectorValues(a.position),
      vectorValues(a.normal),
      [...a.barycentric],
      a.distanceM,
      a.side,
    ]),
  ])}`;
}
function cloneRecord(record: ExclusionPlacementRecord): ExclusionPlacementRecord {
  return {
    ...record,
    source: { ...record.source },
    anchors: record.anchors.map((a) => ({
      ...a,
      identity: { ...a.identity },
      position: { ...a.position },
      normal: { ...a.normal },
      barycentric: [...a.barycentric] as [number, number, number],
    })),
    ...(record.resolved
      ? {
          resolved: {
            ...record.resolved,
            mesh: {
              frame: "MISSION_ENU_METERS",
              vertices: record.resolved.mesh.vertices.map((p) => ({ x: p.x, y: p.y, z: p.z })),
              indices: [...record.resolved.mesh.indices],
            },
          },
        }
      : {}),
  };
}
function positiveVolume(mesh: ExclusionSolidMesh): boolean {
  const origin = mesh.vertices[0];
  if (!origin) return false;
  let volume6 = 0;
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const a = mesh.vertices[mesh.indices[i] ?? -1],
      b = mesh.vertices[mesh.indices[i + 1] ?? -1],
      c = mesh.vertices[mesh.indices[i + 2] ?? -1];
    if (!a || !b || !c) return false;
    const ax = a.x - origin.x,
      ay = a.y - origin.y,
      az = a.z - origin.z;
    const bx = b.x - origin.x,
      by = b.y - origin.y,
      bz = b.z - origin.z;
    const cx = c.x - origin.x,
      cy = c.y - origin.y,
      cz = c.z - origin.z;
    volume6 += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
  }
  return Number.isFinite(volume6) && volume6 > 0;
}
function validMesh(v: unknown): v is ExclusionSolidMesh {
  return (
    object(v) &&
    onlyKeys(v, ["frame", "vertices", "indices"]) &&
    v.frame === "MISSION_ENU_METERS" &&
    Array.isArray(v.vertices) &&
    v.vertices.length <= 50_000 &&
    v.vertices.every(vector) &&
    Array.isArray(v.indices) &&
    v.indices.length <= 150_000 &&
    v.indices.every((i) => Number.isInteger(i)) &&
    validateExclusionSolidMesh(v as unknown as ExclusionSolidMesh, { maxVertices: 50_000, maxTriangles: 50_000 }).ok &&
    positiveVolume(v as unknown as ExclusionSolidMesh)
  );
}
export function validateExclusionPlacementRecord(
  value: unknown,
  zone?: ExclusionPlacementZoneInput,
): ExclusionPlacementRecordResult {
  if (
    !object(value) ||
    !onlyKeys(value, ["version", "mode", "minimumGapM", "source", "anchors", "resolved"]) ||
    value.version !== 1 ||
    (value.mode !== "surface" && value.mode !== "offset") ||
    !finite(value.minimumGapM) ||
    value.minimumGapM < 0 ||
    !identity(value.source)
  )
    return failure("INVALID_PLACEMENT", "Exclusion placement version, mode, gap or World identity is invalid.");
  if (
    !Array.isArray(value.anchors) ||
    value.anchors.length < 3 ||
    value.anchors.length > 256 ||
    !value.anchors.every((a) => hit(a, value.source as SurfaceMeshIdentity))
  )
    return failure("INVALID_PLACEMENT", "Exclusion placement needs 3–256 valid source-matching anchors.");
  if (zone) {
    if (!["exclusion", "inclusion"].includes(zone.zoneKind ?? "exclusion"))
      return failure("UNSUPPORTED_PLACEMENT", "Surface placement is supported only for Exclusion and Inclusion zones.");
    if (
      !Array.isArray(zone.points) ||
      zone.points.length !== value.anchors.length ||
      !zone.points.every((p) => object(p) && finite(p.x) && finite(p.y)) ||
      !isValidRing([...zone.points]) ||
      !finite(zone.heightM ?? 15) ||
      (zone.heightM ?? 15) <= 0
    )
      return failure("INVALID_PLACEMENT", "Exclusion boundary and positive height must match its anchors.");
    if (
      !zone.points.every((point, index) => {
        const anchor = (value.anchors as SurfaceHit[])[index];
        return anchor && point.x === anchor.position.x && point.y === anchor.position.y;
      })
    )
      return failure("INVALID_PLACEMENT", "Boundary coordinates must exactly match their surface anchors.");
  }
  if (value.resolved !== undefined) {
    const resolved = value.resolved;
    if (
      !object(resolved) ||
      !onlyKeys(resolved, ["key", "mesh", "bottomZ", "topZ"]) ||
      !text(resolved.key, 524_288) ||
      !finite(resolved.bottomZ) ||
      !finite(resolved.topZ) ||
      resolved.bottomZ >= resolved.topZ ||
      !validMesh(resolved.mesh)
    )
      return failure("INVALID_PLACEMENT", "Resolved placement needs a finite positive closed mesh and valid bounds.");
    const tolerance = Math.max(
      1e-7,
      Math.abs(resolved.bottomZ) * Number.EPSILON * 64,
      Math.abs(resolved.topZ) * Number.EPSILON * 64,
    );
    if (
      resolved.mesh.vertices.some(
        (p) => p.z < (resolved.bottomZ as number) - tolerance || p.z > (resolved.topZ as number) + tolerance,
      )
    )
      return failure("INVALID_PLACEMENT", "Resolved mesh lies outside its saved vertical bounds.");
    if (zone && resolved.key !== placementInputKey(zone, value as unknown as ExclusionPlacementRecord))
      return failure("STALE_RESOLUTION", "Resolved geometry no longer matches the placement recipe.");
  }
  return { ok: true, placement: cloneRecord(value as unknown as ExclusionPlacementRecord) };
}
export const placementSourceMatches = (
  record: Pick<ExclusionPlacementRecord, "source">,
  expected: SurfaceMeshIdentity,
) => sameSurfaceIdentity(record.source, expected);
const placedRecordCache = new WeakMap<object, { key: string; result: ExclusionPlacementRecordResult }>();
function hasExactEnumerableKeys(value: object, a: string, b: string, c?: string): boolean {
  let count = 0;
  for (const key in value) {
    if (Object.prototype.hasOwnProperty.call(value, key)) {
      if (key !== a && key !== b && key !== c) return false;
      count++;
    }
  }
  return count === (c === undefined ? 2 : 3);
}
function meshExactlyMatches(source: ExclusionSolidMesh, cached: ExclusionSolidMesh): boolean {
  if (
    !source ||
    source.frame !== cached.frame ||
    !hasExactEnumerableKeys(source, "frame", "vertices", "indices") ||
    !Array.isArray(source.vertices) ||
    !Array.isArray(source.indices) ||
    source.vertices.length !== cached.vertices.length ||
    source.indices.length !== cached.indices.length
  )
    return false;
  for (let i = 0; i < source.vertices.length; i++) {
    const vertex = source.vertices[i],
      previous = cached.vertices[i];
    if (
      !vertex ||
      !previous ||
      !hasExactEnumerableKeys(vertex, "x", "y", "z") ||
      !Number.isFinite(vertex.x) ||
      !Number.isFinite(vertex.y) ||
      !Number.isFinite(vertex.z) ||
      !Object.is(vertex.x, previous.x) ||
      !Object.is(vertex.y, previous.y) ||
      !Object.is(vertex.z, previous.z)
    )
      return false;
  }
  for (let i = 0; i < source.indices.length; i++)
    if (!Number.isInteger(source.indices[i]) || !Object.is(source.indices[i], cached.indices[i])) return false;
  return true;
}
export function placedExclusionReady(
  zone: AvoidZone,
  expectedSource?: SurfaceMeshIdentity,
): ExclusionPlacementRecordResult {
  if (zone.placement === undefined) return failure("UNSUPPORTED_PLACEMENT", "This zone uses legacy placement.");
  const placement = zone.placement;
  let cacheKey: string;
  try {
    const resolved = placement.resolved;
    cacheKey = `${placementInputKey(zone, placement)}|${expectedSource ? identityValues(expectedSource).join("|") : ""}|${resolved?.key ?? "unresolved"}`;
  } catch {
    return validateExclusionPlacementRecord(placement, zone);
  }
  const cached = placedRecordCache.get(placement);
  const cachedResolved = cached?.result.ok ? cached.result.placement.resolved : undefined;
  let validated =
    cached?.key === cacheKey &&
    (placement.resolved
      ? Boolean(
          cachedResolved &&
          Object.is(placement.resolved.bottomZ, cachedResolved.bottomZ) &&
          Object.is(placement.resolved.topZ, cachedResolved.topZ) &&
          meshExactlyMatches(placement.resolved.mesh, cachedResolved.mesh),
        )
      : !cachedResolved)
      ? cached.result
      : undefined;
  if (!validated) {
    validated = validateExclusionPlacementRecord(placement, zone);
    if (validated.ok && validated.placement.resolved) {
      const internal = cloneRecord(validated.placement);
      if (internal.resolved) freezeExclusionSolidMesh(internal.resolved.mesh);
      validated = { ok: true, placement: internal };
    }
    placedRecordCache.set(placement, { key: cacheKey, result: validated });
  }
  if (!validated.ok) return validated;
  if (expectedSource && !placementSourceMatches(validated.placement, expectedSource))
    return failure("STALE_WORLD", "Placement geometry belongs to a different World revision or transform.");
  if (!validated.placement.resolved) return failure("UNRESOLVED_PLACEMENT", "Placement must be resolved before use.");
  return validated;
}
function queryInput(mission: StudioMission, zone: AvoidZone, options: PlacedExclusionQueryOptions) {
  if (!finite(options.clearanceM ?? 0) || (options.clearanceM ?? 0) < 0)
    return failure("INVALID_QUERY", "Geometric clearance must be finite and nonnegative.");
  const ready = placedExclusionReady(zone, options.expectedSource);
  if (!ready.ok) return ready;
  if (
    ready.placement.source.worldId === "mission-2d-ground"
      ? mission.worldType !== "2D"
      : mission.worldId !== undefined && mission.worldId !== ready.placement.source.worldId
  )
    return failure("STALE_WORLD", "Placement belongs to a different mission World.");
  const resolved = ready.placement.resolved;
  if (!resolved) return failure("UNRESOLVED_PLACEMENT", "Placement geometry is unresolved.");
  let magnitude = 0;
  for (const p of resolved.mesh.vertices) magnitude = Math.max(magnitude, Math.abs(p.x), Math.abs(p.y), Math.abs(p.z));
  const toleranceM = (options.clearanceM ?? 0) + Math.max(1e-7, magnitude * Number.EPSILON * 64);
  return { ok: true as const, mesh: resolved.mesh, toleranceM };
}
function queryPointEnu(
  mission: StudioMission,
  point: SurfaceVector3,
  resolveGround?: (point: EnuPoint) => number,
): SurfaceVector3 | null {
  try {
    const enu = missionPointToSurfaceEnu(mission, point, resolveGround);
    return vector(enu) ? enu : null;
  } catch {
    return null;
  }
}
export function placedExclusionPoint(
  mission: StudioMission,
  zone: AvoidZone,
  point: SurfaceVector3,
  options: PlacedExclusionQueryOptions = {},
):
  | {
      readonly ok: true;
      readonly inside: boolean;
      readonly location: "INSIDE" | "OUTSIDE" | "BOUNDARY";
      readonly pointEnu: SurfaceVector3;
    }
  | Failure {
  const input = queryInput(mission, zone, options);
  if (!input.ok) return input;
  if (!vector(point)) return failure("INVALID_QUERY", "Mission query coordinates must be finite.");
  const pointEnu = queryPointEnu(mission, point, options.resolveGround);
  if (!pointEnu) return failure("INVALID_QUERY", "The rendered mission point could not be resolved.");
  const result = classifyExclusionSolidPoint(input.mesh, pointEnu, input.toleranceM);
  if (!result.ok) return failure("INVALID_QUERY", result.diagnostic.message);
  return { ok: true, inside: result.location !== "OUTSIDE", location: result.location, pointEnu };
}
export function placedExclusionSegment(
  mission: StudioMission,
  zone: AvoidZone,
  from: SurfaceVector3,
  to: SurfaceVector3,
  options: PlacedExclusionQueryOptions = {},
):
  | {
      readonly ok: true;
      readonly intersects: boolean;
      readonly fromEnu: SurfaceVector3;
      readonly toEnu: SurfaceVector3;
    }
  | Failure {
  const input = queryInput(mission, zone, options);
  if (!input.ok) return input;
  if (!vector(from) || !vector(to)) return failure("INVALID_QUERY", "Mission segment coordinates must be finite.");
  const fromEnu = queryPointEnu(mission, from, options.resolveGround),
    toEnu = queryPointEnu(mission, to, options.resolveGround);
  if (!fromEnu || !toEnu) return failure("INVALID_QUERY", "The rendered mission segment could not be resolved.");
  const result = intersectExclusionSolidSegment(input.mesh, fromEnu, toEnu, input.toleranceM);
  if (!result.ok) return failure("INVALID_QUERY", result.diagnostic.message);
  return { ok: true, intersects: result.intersects, fromEnu, toEnu };
}
export function validPlacementZoneArray(
  value: unknown,
  kind: "area" | "avoid",
  legacyGuard: (zone: unknown) => boolean,
): boolean {
  return (
    Array.isArray(value) &&
    value.every((zone: unknown) => {
      if (!legacyGuard(zone) || !object(zone)) return false;
      return (
        zone.placement === undefined ||
        (kind === "avoid" &&
          validateExclusionPlacementRecord(zone.placement, zone as unknown as ExclusionPlacementZoneInput).ok)
      );
    })
  );
}
