import type { ManifoldToplevel } from "manifold-3d";

let initialization: Promise<ManifoldToplevel> | undefined;
/** Lazy browser/Worker bootstrap; caller owns the lifetime of every created solid.
 * The module runtime was verified in Node; browser WASM loading still requires runtime evidence.
 */
export function loadExclusionSolidKernel(): Promise<ManifoldToplevel> {
  if (!initialization) {
    initialization = Promise.all([import("manifold-3d"), import("manifold-3d/manifold.wasm?url")])
      .then(async ([{ default: createModule }, { default: wasmUrl }]) => {
        const kernel = await createModule({ locateFile: () => wasmUrl });
        kernel.setup();
        return kernel;
      })
      .catch((error: unknown) => {
        initialization = undefined;
        throw error;
      });
  }
  return initialization;
}
