/** Geometry coordinates are meters in the mission's local east/north/up frame, not Route AGL. */
export interface SurfaceVector3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Provenance is valid only for this immutable source and calibration identity. */
export interface SurfaceMeshIdentity {
  readonly worldId: string;
  readonly revisionId: string;
  readonly assetId: string;
  readonly transformKey: string;
}

export interface SurfaceTriangle {
  readonly a: SurfaceVector3;
  readonly b: SurfaceVector3;
  readonly c: SurfaceVector3;
  /** Structural child-index path within the parsed asset. */
  readonly primitiveId: string;
  readonly triangleIndex: number;
}

export interface WorldSurfaceMesh {
  readonly frame: "MISSION_ENU_METERS";
  readonly identity: SurfaceMeshIdentity;
  readonly triangles: readonly SurfaceTriangle[];
}

export type SurfaceMeshErrorCode =
  | "INVALID_IDENTITY"
  | "INVALID_TRANSFORM"
  | "INVALID_GEOMETRY"
  | "DEGENERATE_TRIANGLE"
  | "UNSUPPORTED_GEOMETRY"
  | "GEOMETRY_BUDGET"
  | "EMPTY_MESH";

export interface SurfaceMeshError {
  readonly code: SurfaceMeshErrorCode;
  readonly primitiveId?: string;
  readonly message: string;
}

export type SurfaceMeshResult =
  { readonly ok: true; readonly mesh: WorldSurfaceMesh } | { readonly ok: false; readonly error: SurfaceMeshError };

export interface SurfaceRay {
  readonly origin: SurfaceVector3;
  readonly direction: SurfaceVector3;
}

export interface SurfaceRayOptions {
  readonly side?: "both" | "front" | "back";
  /** Positive ray distance in meters; intersections at or below this distance are excluded. */
  readonly minDistanceM?: number;
  readonly maxDistanceM?: number;
}

export interface SurfaceHit {
  readonly frame: "MISSION_ENU_METERS";
  readonly identity: SurfaceMeshIdentity;
  readonly primitiveId: string;
  readonly triangleIndex: number;
  readonly position: SurfaceVector3;
  /** Geometric winding normal; never flipped toward the ray. Does not establish solid interior. */
  readonly normal: SurfaceVector3;
  readonly barycentric: readonly [number, number, number];
  readonly distanceM: number;
  readonly side: "front" | "back";
}

export type SurfaceRayResult =
  | { readonly ok: true; readonly hit: SurfaceHit | null }
  | { readonly ok: false; readonly error: "INVALID_RAY" | "INVALID_OPTIONS" | "INVALID_MESH" };
