import type { SurfaceMeshIdentity, SurfaceRay, SurfaceRayOptions, SurfaceRayResult } from "@/domain/mission-model";
import type { WorldModelTransform } from "./world-model-transform";
import type { ExclusionPlacementRequest, ExclusionPlacementResult } from "./exclusion-placement-resolver";

interface TransportIdentity {
  readonly requestId: number;
  readonly generation: number;
}
export type ExclusionSurfaceMessage = TransportIdentity &
  (
    | {
        readonly kind: "init";
        readonly blob: Blob;
        readonly identity: SurfaceMeshIdentity;
        readonly calibration?: WorldModelTransform;
      }
    | { readonly kind: "query"; readonly ray: SurfaceRay; readonly options?: SurfaceRayOptions }
    | { readonly kind: "resolve"; readonly request: ExclusionPlacementRequest }
    | { readonly kind: "dispose" }
  );
export type ExclusionSurfaceResponse = TransportIdentity &
  (
    | {
        readonly kind: "ready";
        readonly boundsXY?: {
          readonly minX: number;
          readonly minY: number;
          readonly maxX: number;
          readonly maxY: number;
        };
      }
    | { readonly kind: "query"; readonly result: SurfaceRayResult }
    | { readonly kind: "resolve"; readonly result: ExclusionPlacementResult }
    | { readonly kind: "disposed" }
    | { readonly kind: "error"; readonly diagnostic: { readonly code: string; readonly message: string } }
  );
export interface ExclusionSurfacePort {
  postMessage(message: ExclusionSurfaceMessage): void;
  addEventListener(
    type: "message" | "error" | "messageerror",
    listener: (event: { data?: ExclusionSurfaceResponse; message?: string }) => void,
  ): void;
  removeEventListener(
    type: "message" | "error" | "messageerror",
    listener: (event: { data?: ExclusionSurfaceResponse; message?: string }) => void,
  ): void;
  terminate(): void;
}
export interface ExclusionSurfaceInitialization {
  readonly blob: Blob;
  readonly identity: SurfaceMeshIdentity;
  readonly calibration?: WorldModelTransform;
  readonly generation?: number;
}
