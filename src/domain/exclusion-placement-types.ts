import type { SurfaceHit, SurfaceMeshIdentity, SurfaceTriangle, SurfaceVector3 } from "./exclusion-surface-types";

export interface PlacementPoint2 {
  readonly x: number;
  readonly y: number;
}
export interface PlacementDiagnostic {
  readonly code:
    | "INVALID_FOOTPRINT"
    | "INVALID_MESH"
    | "STALE_WORLD"
    | "INVALID_SEED"
    | "UNSUPPORTED_SUPPORT"
    | "AMBIGUOUS_SHEET"
    | "COVERAGE_HOLE"
    | "BOUNDARY_LAYER_MISMATCH"
    | "GEOMETRY_BUDGET"
    | "INVALID_SETTINGS"
    | "OTHER_LAYER_COLLISION"
    | "UNRESOLVED_CONTAINMENT";
  readonly message: string;
}
export interface ResolvedNumericMesh {
  readonly frame: "MISSION_ENU_METERS";
  readonly vertices: readonly SurfaceVector3[];
  readonly indices: readonly number[];
}
export interface SelectedSurfacePatch {
  readonly frame: "MISSION_ENU_METERS";
  readonly identity: SurfaceMeshIdentity;
  readonly seed: SurfaceHit;
  readonly boundary: readonly PlacementPoint2[];
  readonly footprintTriangles: readonly (readonly [PlacementPoint2, PlacementPoint2, PlacementPoint2])[];
  readonly sourceTriangleIndices: readonly number[];
  readonly clippedTriangles: readonly SurfaceTriangle[];
  /** Vertical contact connectors; excluded from projected coverage area. */
  readonly riserTriangles?: readonly SurfaceTriangle[];
  readonly minZ: number;
  readonly maxZ: number;
  /** Projected numerical certification tolerance in square meters. */
  readonly areaToleranceM2: number;
}
export type PatchResult =
  | { readonly ok: true; readonly patch: SelectedSurfacePatch }
  | { readonly ok: false; readonly diagnostic: PlacementDiagnostic };
export interface OffsetVolume {
  readonly mode: "offset";
  readonly baseZ: number;
  readonly topZ: number;
  readonly minimumGapM: number;
  readonly heightM: number;
  readonly selection: SelectedSurfacePatch;
  readonly mesh: ResolvedNumericMesh;
}
export type OffsetResult =
  | { readonly ok: true; readonly volume: OffsetVolume }
  | { readonly ok: false; readonly diagnostic: PlacementDiagnostic; readonly collisions?: readonly string[] };
