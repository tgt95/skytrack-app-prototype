import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createMissionGroundSurface } from "@/domain/mission-model";
import type {
  SurfaceMeshIdentity,
  SurfaceRay,
  SurfaceRayOptions,
  SurfaceRayResult,
  StudioMission,
} from "@/domain/mission-model";
import { createBrowserExclusionSurfaceClient } from "@/shared/exclusion-surface-client-browser";
import type { ExclusionSurfaceClient } from "@/shared/exclusion-surface-client";
import type { ExclusionPlacementRequest, ExclusionPlacementResult } from "@/shared/exclusion-placement-resolver";
import { resolveWorldExclusionPlacement } from "@/shared/exclusion-placement-resolver";
import type { MissionWorldModelSource } from "@/features/scene/mission-scene-types";
import type { ExclusionWorkerStatus } from "./exclusion-placement-state";

export interface ExclusionPlacementResolverHandle {
  readonly is3dWorldMission: boolean;
  readonly isPlacementMission: boolean;
  readonly isWorldActive: boolean;
  readonly workerStatus: ExclusionWorkerStatus;
  readonly workerError: string | null;
  readonly worldIdentity: SurfaceMeshIdentity | null;
  readonly worldBoundsXY?: { minX: number; minY: number; maxX: number; maxY: number } | null;
  queryRay(ray: SurfaceRay, options?: SurfaceRayOptions): Promise<SurfaceRayResult>;
  resolvePlacement(request: ExclusionPlacementRequest): Promise<ExclusionPlacementResult>;
}

const identityKeyOf = (id: SurfaceMeshIdentity | null) =>
  id ? `${id.worldId}|${id.revisionId}|${id.assetId}|${id.transformKey}` : "";
const NOT_READY_ERROR: ExclusionPlacementResult = {
  ok: false,
  diagnostic: { code: "NOT_READY", message: "3D World geometry is still loading. Wait a moment and try again." },
  requestKey: "",
};

/** Owns 3D World Worker lifecycle and the synchronous 2D ground surface adapter. */
export function useExclusionPlacementResolver({
  mission,
  sceneWorld: w,
}: {
  mission: Pick<StudioMission, "worldType" | "world" | "origin" | "terrainLayer">;
  sceneWorld: MissionWorldModelSource;
}): ExclusionPlacementResolverHandle {
  const is3dWorldMission = mission.worldType === "3D" && mission.world !== "Blank space";
  const is2dMission = mission.worldType === "2D";
  const isPlacementMission = is3dWorldMission || is2dMission;
  const groundSurface = useMemo(
    () => (is2dMission ? createMissionGroundSurface(mission) : null),
    [is2dMission, mission.origin?.lat, mission.origin?.lng, mission.terrainLayer],
  );
  const isWorldActive = is2dMission
    ? Boolean(groundSurface?.ready)
    : is3dWorldMission && Boolean(w.blob && w.assetId && w.worldId && w.revisionId && w.transformKey);
  const worldIdentity = useMemo<SurfaceMeshIdentity | null>(
    () =>
      is2dMission && groundSurface?.ready
        ? groundSurface.identity
        : isWorldActive && w.worldId && w.revisionId && w.assetId && w.transformKey
          ? { worldId: w.worldId, revisionId: w.revisionId, assetId: w.assetId, transformKey: w.transformKey }
          : null,
    [groundSurface, is2dMission, isWorldActive, w.assetId, w.revisionId, w.transformKey, w.worldId],
  );
  const identityKey = identityKeyOf(worldIdentity);
  const clientRef = useRef<ExclusionSurfaceClient | null>(null);
  const generationRef = useRef(0);
  const [workerStatus, setWorkerStatus] = useState<ExclusionWorkerStatus>("inactive");
  const [workerError, setWorkerError] = useState<string | null>(null);
  useEffect(() => {
    if (is2dMission) {
      clientRef.current?.dispose();
      clientRef.current = null;
      generationRef.current += 1;
      setWorkerStatus(groundSurface?.ready ? "ready" : "error");
      setWorkerError(groundSurface?.error ?? null);
      return;
    }
    if (!isWorldActive || !w.blob || !worldIdentity) {
      clientRef.current?.dispose();
      clientRef.current = null;
      generationRef.current += 1;
      setWorkerStatus(w.loading ? "loading" : w.error ? "error" : "inactive");
      setWorkerError(w.error ?? null);
      return;
    }
    const generation = ++generationRef.current;
    let cancelled = false;
    setWorkerStatus("loading");
    setWorkerError(null);
    let client: ExclusionSurfaceClient | null = null;
    const onFail = (error: unknown, fallback: string) => {
      if (cancelled || generationRef.current !== generation) return;
      setWorkerStatus("error");
      setWorkerError(error instanceof Error ? error.message : fallback);
    };
    try {
      client = createBrowserExclusionSurfaceClient({
        blob: w.blob,
        identity: worldIdentity,
        calibration: w.worldTransform,
        generation,
      });
      clientRef.current = client;
      void client.ready.then(
        () => !cancelled && generationRef.current === generation && (setWorkerStatus("ready"), setWorkerError(null)),
        (error: unknown) => onFail(error, "Could not load 3D World geometry."),
      );
    } catch (error) {
      onFail(error, "Could not start the World geometry Worker.");
    }
    return () => {
      cancelled = true;
      client?.dispose();
      if (clientRef.current === client) clientRef.current = null;
    };
  }, [groundSurface, is2dMission, isWorldActive, w.blob, w.error, w.loading, identityKey]);
  const queryRay = useCallback(
    async (ray: SurfaceRay, options?: SurfaceRayOptions): Promise<SurfaceRayResult> => {
      if (is2dMission && groundSurface) return groundSurface.queryRay(ray, options);
      const client = clientRef.current;
      if (!client) return { ok: false, error: "INVALID_MESH" };
      const generation = generationRef.current;
      try {
        const result = await client.queryRay(ray, options);
        return generation === generationRef.current ? result : { ok: false, error: "INVALID_MESH" };
      } catch (error) {
        const code =
          typeof error === "object" && error !== null && "code" in error && typeof error.code === "string"
            ? error.code
            : "WORKER_ERROR";
        return { ok: false, error: code as Extract<SurfaceRayResult, { ok: false }>["error"] };
      }
    },
    [groundSurface, is2dMission],
  );
  const resolvePlacement = useCallback(
    async (request: ExclusionPlacementRequest): Promise<ExclusionPlacementResult> => {
      if (is2dMission && worldIdentity) return resolveWorldExclusionPlacement({ identity: worldIdentity }, request);
      const client = clientRef.current;
      if (!client) return { ...NOT_READY_ERROR, requestKey: request.requestKey };
      const generation = generationRef.current;
      try {
        const result = await client.resolve({ ...request, generation });
        return generation === generationRef.current
          ? result
          : {
              ok: false,
              diagnostic: { code: "STALE_GENERATION", message: "A newer 3D World replaced this pending solve." },
              requestKey: request.requestKey,
            };
      } catch (error) {
        const code =
          typeof error === "object" && error !== null && "code" in error && typeof error.code === "string"
            ? error.code
            : "RESOLUTION_FAILED";
        return {
          ok: false,
          diagnostic: {
            code,
            message: error instanceof Error ? error.message : "Surface geometry could not be resolved.",
          },
          requestKey: request.requestKey,
        };
      }
    },
    [is2dMission, worldIdentity],
  );
  const effStatus: ExclusionWorkerStatus = is2dMission
    ? groundSurface?.ready
      ? "ready"
      : "error"
    : isWorldActive
      ? workerStatus
      : w.loading
        ? "loading"
        : w.error
          ? "error"
          : "inactive";
  const effError = is2dMission ? (groundSurface?.error ?? null) : !isWorldActive ? (w.error ?? null) : workerError;
  return useMemo(
    () => ({
      is3dWorldMission,
      isPlacementMission,
      isWorldActive,
      workerStatus: effStatus,
      workerError: effError,
      worldIdentity,
      worldBoundsXY: is2dMission ? null : (clientRef.current?.getWorldBounds?.() ?? null),
      queryRay,
      resolvePlacement,
    }),
    [
      effError,
      effStatus,
      is2dMission,
      is3dWorldMission,
      isPlacementMission,
      isWorldActive,
      queryRay,
      resolvePlacement,
      worldIdentity,
    ],
  );
}
