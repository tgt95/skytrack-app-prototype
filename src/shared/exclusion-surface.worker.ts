import { decodeWorldSurfaceAsset, type WorldSurfaceAsset } from "./world-surface-asset";
import { resolveWorldExclusionPlacement } from "./exclusion-placement-resolver";
import type { ExclusionSurfaceMessage, ExclusionSurfaceResponse } from "./exclusion-surface-protocol";

const scope = globalThis as unknown as {
  addEventListener(type: "message", listener: (event: { data: ExclusionSurfaceMessage }) => void): void;
  postMessage(message: ExclusionSurfaceResponse): void;
};
let asset: WorldSurfaceAsset | null = null;
let generation = -1;
let queue: Promise<void> = Promise.resolve();
async function handle(message: ExclusionSurfaceMessage): Promise<void> {
  const identity = { requestId: message.requestId, generation: message.generation };
  try {
    if (message.kind === "init") {
      asset?.dispose();
      asset = null;
      generation = message.generation;
      const result = await decodeWorldSurfaceAsset(message.blob, message.identity, message.calibration);
      if (!result.ok) {
        scope.postMessage({ ...identity, kind: "error", diagnostic: result.error });
        return;
      }
      asset = result.asset;
      scope.postMessage({ ...identity, kind: "ready", boundsXY: result.asset.boundsXY });
      return;
    }
    if (message.generation !== generation) {
      scope.postMessage({
        ...identity,
        kind: "error",
        diagnostic: { code: "STALE_GENERATION", message: "Worker belongs to another World generation." },
      });
      return;
    }
    if (message.kind === "dispose") {
      asset?.dispose();
      asset = null;
      scope.postMessage({ ...identity, kind: "disposed" });
      return;
    }
    if (!asset) {
      scope.postMessage({
        ...identity,
        kind: "error",
        diagnostic: { code: "NOT_READY", message: "World geometry has not loaded." },
      });
      return;
    }
    if (message.kind === "query") {
      scope.postMessage({ ...identity, kind: "query", result: asset.queryRay(message.ray, message.options) });
      return;
    }
    const result = await resolveWorldExclusionPlacement(asset, message.request);
    scope.postMessage({ ...identity, kind: "resolve", result });
  } catch (error) {
    scope.postMessage({
      ...identity,
      kind: "error",
      diagnostic: {
        code: "WORKER_ERROR",
        message: error instanceof Error ? error.message : "World geometry operation failed.",
      },
    });
  }
}
scope.addEventListener("message", (event) => {
  queue = queue.then(() => handle(event.data));
});
