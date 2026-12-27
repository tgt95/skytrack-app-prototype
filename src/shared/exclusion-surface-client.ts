import type { SurfaceRay, SurfaceRayOptions, SurfaceRayResult } from "@/domain/mission-model";
import type { ExclusionPlacementRequest, ExclusionPlacementResult } from "./exclusion-placement-resolver";
import type {
  ExclusionSurfaceInitialization,
  ExclusionSurfaceMessage,
  ExclusionSurfacePort,
  ExclusionSurfaceResponse,
} from "./exclusion-surface-protocol";

export interface ExclusionSurfaceClient {
  readonly ready: Promise<void>;
  getWorldBounds?(): { minX: number; minY: number; maxX: number; maxY: number } | null;
  queryRay(ray: SurfaceRay, options?: SurfaceRayOptions): Promise<SurfaceRayResult>;
  resolve(request: ExclusionPlacementRequest): Promise<ExclusionPlacementResult>;
  dispose(): void;
}
type ResponseValue = SurfaceRayResult | ExclusionPlacementResult | undefined;
interface Pending {
  id: number;
  kind: "init" | "query" | "resolve";
  accept: (value: ResponseValue) => void;
  reject: (reason: Error) => void;
}
type ResolvePending = Pending & { request: ExclusionPlacementRequest };
/** Pure transport client; only the latest queued resolution survives behind an active solve. */
export function createExclusionSurfaceClient(
  port: ExclusionSurfacePort,
  initialization: ExclusionSurfaceInitialization,
): ExclusionSurfaceClient {
  const generation = initialization.generation ?? 1;
  let counter = 0,
    disposed = false,
    resolving = false;
  let worldBoundsXY: { minX: number; minY: number; maxX: number; maxY: number } | null = null;
  let queued: ResolvePending | null = null;
  const pending = new Map<number, Pending>();
  const error = (code: string, message = code) => Object.assign(new Error(message), { code });
  const send = (record: Pending, message: ExclusionSurfaceMessage) => {
    if (disposed) {
      record.reject(error("DISPOSED"));
      return;
    }
    pending.set(record.id, record);
    try {
      port.postMessage(message);
    } catch (cause) {
      failAll(error("WORKER_ERROR", cause instanceof Error ? cause.message : "Worker transport failed."));
    }
  };
  const dispatchResolve = (record: ResolvePending) => {
    resolving = true;
    send(record, { kind: "resolve", requestId: record.id, generation, request: record.request });
  };
  const flush = () => {
    resolving = false;
    const next = queued;
    queued = null;
    if (next && !disposed) dispatchResolve(next);
  };
  const onMessage = (event: { data?: ExclusionSurfaceResponse }) => {
    const message = event.data;
    if (!message || disposed) return;
    const record = pending.get(message.requestId);
    if (!record) return;
    pending.delete(record.id);
    if (message.generation !== generation)
      record.reject(error("STALE_GENERATION", "A stale World Worker response was discarded."));
    else if (message.kind === "error") {
      const reason = error(message.diagnostic.code, message.diagnostic.message);
      record.reject(reason);
      if (record.kind === "init") failAll(reason);
    } else if (record.kind === "init" && message.kind === "ready") {
      worldBoundsXY = message.boundsXY ?? null;
      record.accept(undefined);
    } else if (
      (record.kind === "query" && message.kind === "query") ||
      (record.kind === "resolve" && message.kind === "resolve")
    )
      record.accept(message.result);
    else record.reject(error("INVALID_RESPONSE", "Worker response does not match its request."));
    if (record.kind === "resolve") flush();
  };
  const onError = (event: { message?: string }) =>
    failAll(error("WORKER_ERROR", event.message ?? "World geometry Worker stopped."));
  const cleanup = () => {
    port.removeEventListener("message", onMessage);
    port.removeEventListener("error", onError);
    port.removeEventListener("messageerror", onError);
    port.terminate();
  };
  function failAll(reason: Error) {
    if (disposed) return;
    disposed = true;
    worldBoundsXY = null;
    for (const record of pending.values()) record.reject(reason);
    pending.clear();
    queued?.reject(reason);
    queued = null;
    resolving = false;
    cleanup();
  }
  port.addEventListener("message", onMessage);
  port.addEventListener("error", onError);
  port.addEventListener("messageerror", onError);
  const ready = new Promise<void>((accept, reject) => {
    const id = ++counter;
    send(
      { id, kind: "init", accept: () => accept(), reject },
      {
        kind: "init",
        requestId: id,
        generation,
        blob: initialization.blob,
        identity: initialization.identity,
        calibration: initialization.calibration,
      },
    );
  });
  // Retain rejection for callers while avoiding an unhandled rejection if disposed before they subscribe.
  void ready.catch(() => {});
  return {
    ready,
    getWorldBounds: () => worldBoundsXY,
    queryRay(ray, options) {
      return new Promise((accept, reject) => {
        void ready.then(() => {
          const id = ++counter;
          send(
            { id, kind: "query", accept: (value) => accept(value as SurfaceRayResult), reject },
            { kind: "query", requestId: id, generation, ray, options },
          );
        }, reject);
      });
    },
    resolve(request) {
      return new Promise((accept, reject) => {
        void ready.then(() => {
          if (disposed) {
            reject(error("DISPOSED"));
            return;
          }
          const record: ResolvePending = {
            id: ++counter,
            kind: "resolve",
            request,
            accept: (value) => accept(value as ExclusionPlacementResult),
            reject,
          };
          if (!resolving) dispatchResolve(record);
          else {
            queued?.reject(error("SUPERSEDED", "A newer geometry request replaced this queued solve."));
            queued = record;
          }
        }, reject);
      });
    },
    dispose() {
      if (disposed) return;
      try {
        port.postMessage({ kind: "dispose", requestId: ++counter, generation });
      } catch {
        /* Termination still releases the Worker. */
      }
      failAll(error("DISPOSED", "World geometry client has been disposed."));
    },
  };
}
