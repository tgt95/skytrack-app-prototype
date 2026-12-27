import { createExclusionSurfaceClient, type ExclusionSurfaceClient } from "./exclusion-surface-client";
import type { ExclusionSurfaceInitialization, ExclusionSurfacePort } from "./exclusion-surface-protocol";

/** Browser-only entry; actual Worker/WASM startup remains a runtime integration gate. */
export function createBrowserExclusionSurfaceClient(
  initialization: ExclusionSurfaceInitialization,
): ExclusionSurfaceClient {
  const worker = new Worker(new URL("./exclusion-surface.worker.ts", import.meta.url), {
    type: "module",
    name: "exclusion-surface",
  });
  return createExclusionSurfaceClient(worker as unknown as ExclusionSurfacePort, initialization);
}
