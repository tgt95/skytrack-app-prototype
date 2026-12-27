import type { Manifold, ManifoldToplevel } from "manifold-3d";
import {
  classifyExclusionSolidPoint,
  validateExclusionSolidMesh,
  type ExclusionSolidBudget,
  type ExclusionSolidMesh,
  type SurfaceVector3,
} from "@/domain/mission-model";

export interface ExclusionSolidInput {
  readonly id: string;
  readonly mesh: ExclusionSolidMesh;
  readonly sourceFaceIds?: readonly number[];
}
export interface ExclusionSolidKernelOptions extends ExclusionSolidBudget {
  readonly toleranceM?: number;
}
export interface ExclusionSolidKernelDiagnostic {
  readonly code:
    | "INVALID_MESH"
    | "NON_MANIFOLD_INPUT"
    | "GEOMETRY_BUDGET"
    | "INVALID_SETTINGS"
    | "INVALID_SEED"
    | "AMBIGUOUS_SEED"
    | "NO_FREE_SPACE"
    | "KERNEL_ERROR";
  readonly message: string;
  readonly sourceId?: string;
}
export interface ExclusionSourceFace {
  readonly outputTriangle: number;
  readonly sourceId: string;
  readonly faceId: number;
}
export type ExclusionFreeSpaceResult =
  | {
      readonly ok: true;
      readonly mesh: ExclusionSolidMesh;
      readonly sourceFaces: readonly ExclusionSourceFace[];
      readonly componentCount: number;
      readonly volumeM3: number;
      readonly toleranceM: number;
    }
  | { readonly ok: false; readonly diagnostic: ExclusionSolidKernelDiagnostic };
export interface ExclusionSolidCollision {
  readonly sourceId: string;
  readonly intersectionVolumeM3: number;
  readonly gapM: number;
}
export type ExclusionSolidCollisionResult =
  | {
      readonly ok: true;
      readonly blocked: boolean;
      readonly collisions: readonly ExclusionSolidCollision[];
      readonly toleranceM: number;
    }
  | { readonly ok: false; readonly diagnostic: ExclusionSolidKernelDiagnostic };

type Failure = Extract<ExclusionFreeSpaceResult, { ok: false }>;
const failure = (code: ExclusionSolidKernelDiagnostic["code"], message: string, sourceId?: string): Failure => ({
  ok: false,
  diagnostic: { code, message, ...(sourceId ? { sourceId } : {}) },
});
const finite = (point: SurfaceVector3) => point && [point.x, point.y, point.z].every(Number.isFinite);
class KernelFailure extends Error {
  diagnostic: ExclusionSolidKernelDiagnostic;
  constructor(diagnostic: ExclusionSolidKernelDiagnostic) {
    super(diagnostic.message);
    this.diagnostic = diagnostic;
  }
}
function validateInputs(inputs: readonly ExclusionSolidInput[], options: ExclusionSolidKernelOptions) {
  if (!Number.isFinite(options.toleranceM ?? 1e-7) || (options.toleranceM ?? 1e-7) <= 0)
    return failure("INVALID_SETTINGS", "The kernel tolerance must be positive and finite.");
  if (inputs.length > 257) return failure("GEOMETRY_BUDGET", "Too many obstacle solids in one operation.");
  const ids = new Set<string>();
  let totalTriangles = 0,
    totalVertices = 0;
  for (const input of inputs) {
    if (!input.id || ids.has(input.id))
      return failure("INVALID_SETTINGS", "Solid source identifiers must be nonempty and unique.");
    ids.add(input.id);
    const valid = validateExclusionSolidMesh(input.mesh, options);
    if (!valid.ok)
      return failure(
        valid.diagnostic.code === "INVALID_QUERY" ? "INVALID_SETTINGS" : valid.diagnostic.code,
        valid.diagnostic.message,
        input.id,
      );
    totalTriangles += valid.triangleCount;
    totalVertices += input.mesh.vertices.length;
    if (
      input.sourceFaceIds &&
      (input.sourceFaceIds.length !== valid.triangleCount ||
        !input.sourceFaceIds.every((id) => Number.isInteger(id) && id >= 0 && id <= 0xffffffff))
    )
      return failure("INVALID_MESH", "Source face identifiers must match the triangle count and fit Uint32.", input.id);
  }
  if (totalTriangles > (options.maxTriangles ?? 250_000) || totalVertices > (options.maxVertices ?? 250_000))
    return failure("GEOMETRY_BUDGET", "Combined solid input exceeds the configured geometry budget.");
  const first = inputs[0];
  if (!first) return failure("INVALID_SETTINGS", "An envelope or candidate is required.");
  const valid = validateExclusionSolidMesh(first.mesh, options);
  if (!valid.ok) return failure("INVALID_MESH", valid.diagnostic.message, first.id);
  const origin = {
    x: (valid.min.x + valid.max.x) / 2,
    y: (valid.min.y + valid.max.y) / 2,
    z: (valid.min.z + valid.max.z) / 2,
  };
  const extent = Math.max(valid.max.x - valid.min.x, valid.max.y - valid.min.y, valid.max.z - valid.min.z);
  const toleranceM = Math.max(
    options.toleranceM ?? 1e-7,
    extent * 1e-10,
    Math.max(Math.abs(origin.x), Math.abs(origin.y), Math.abs(origin.z)) * Number.EPSILON * 64,
  );
  if (!finite(origin) || !Number.isFinite(toleranceM))
    return failure("INVALID_MESH", "The mesh coordinate range is not numerically representable.");
  return { ok: true as const, origin, toleranceM };
}
function createSession(kernel: ManifoldToplevel, origin: SurfaceVector3, options: ExclusionSolidKernelOptions) {
  const owned = new Set<Manifold>();
  const sourceIds = new Map<number, string>();
  const keep = (solid: Manifold) => {
    owned.add(solid);
    return solid;
  };
  const assertStatus = (solid: Manifold, sourceId?: string) => {
    const status = solid.status();
    if (status !== "NoError")
      throw new KernelFailure({
        code: "KERNEL_ERROR",
        message: `Solid kernel rejected geometry: ${status}.`,
        ...(sourceId ? { sourceId } : {}),
      });
    if (solid.numTri() > (options.maxTriangles ?? 250_000))
      throw new KernelFailure({ code: "GEOMETRY_BUDGET", message: "Resolved geometry exceeds the triangle budget." });
  };
  const ingest = (input: ExclusionSolidInput) => {
    const points: number[] = [],
      indices: number[] = [];
    const positionMap = new Map<string, number>();
    const vertexMap = input.mesh.vertices.map((point) => {
      const x = point.x - origin.x,
        y = point.y - origin.y,
        z = point.z - origin.z;
      const positionKey = `${x},${y},${z}`;
      let id = positionMap.get(positionKey);
      if (id === undefined) {
        id = points.length / 3;
        positionMap.set(positionKey, id);
        points.push(x, y, z);
      }
      return id;
    });
    for (const index of input.mesh.indices) {
      const mapped = vertexMap[index];
      if (mapped === undefined)
        throw new KernelFailure({ code: "INVALID_MESH", message: "A source vertex is missing.", sourceId: input.id });
      indices.push(mapped);
    }
    const originalID = kernel.Manifold.reserveIDs(1);
    sourceIds.set(originalID, input.id);
    const mesh = new kernel.Mesh64({
      numProp: 3,
      vertProperties: new Float64Array(points),
      triVerts: new Uint32Array(indices),
      runIndex: new Uint32Array([0, indices.length]),
      runOriginalID: new Uint32Array([originalID]),
      faceID: new Uint32Array(input.sourceFaceIds ?? Array.from({ length: indices.length / 3 }, (_, index) => index)),
    });
    const solid = keep(new kernel.Manifold(mesh));
    assertStatus(solid, input.id);
    if (!Number.isFinite(solid.volume()) || solid.volume() <= 0)
      throw new KernelFailure({
        code: "INVALID_MESH",
        message: "Solid winding must describe positive enclosed volume.",
        sourceId: input.id,
      });
    return solid;
  };
  const extract = (solid: Manifold) => {
    assertStatus(solid);
    const output = solid.getMesh64();
    if (output.vertProperties.length / output.numProp > (options.maxVertices ?? 250_000))
      throw new KernelFailure({ code: "GEOMETRY_BUDGET", message: "Resolved geometry exceeds the vertex budget." });
    const vertices: SurfaceVector3[] = [],
      indices: number[] = [];
    const positionMap = new Map<string, number>(),
      remap: number[] = [];
    for (let offset = 0; offset < output.vertProperties.length; offset += output.numProp) {
      const x = output.vertProperties[offset],
        y = output.vertProperties[offset + 1],
        z = output.vertProperties[offset + 2];
      if (x === undefined || y === undefined || z === undefined)
        throw new KernelFailure({ code: "KERNEL_ERROR", message: "Resolved positions are incomplete." });
      const positionKey = `${x},${y},${z}`;
      let index = positionMap.get(positionKey);
      if (index === undefined) {
        index = vertices.length;
        positionMap.set(positionKey, index);
        vertices.push({ x: x + origin.x, y: y + origin.y, z: z + origin.z });
      }
      remap.push(index);
    }
    for (const index of output.triVerts) {
      const mapped = remap[index];
      if (mapped === undefined)
        throw new KernelFailure({ code: "KERNEL_ERROR", message: "Resolved indices are invalid." });
      indices.push(mapped);
    }
    const sourceFaces: ExclusionSourceFace[] = [];
    for (let run = 0; run < output.runOriginalID.length; run++) {
      const originalID = output.runOriginalID[run];
      const start = output.runIndex[run],
        end = output.runIndex[run + 1];
      const sourceId = originalID === undefined ? undefined : sourceIds.get(originalID);
      if (!sourceId || start === undefined || end === undefined) continue;
      for (let triangle = start / 3; triangle < end / 3; triangle++) {
        const faceId = output.faceID[triangle];
        if (faceId !== undefined) sourceFaces.push({ outputTriangle: triangle, sourceId, faceId });
      }
    }
    const mesh: ExclusionSolidMesh = { frame: "MISSION_ENU_METERS", vertices, indices };
    const valid = validateExclusionSolidMesh(mesh, options);
    if (!valid.ok)
      throw new KernelFailure({
        code: "KERNEL_ERROR",
        message: `Resolved mesh failed validation: ${valid.diagnostic.message}`,
      });
    return { mesh, sourceFaces };
  };
  const dispose = () => {
    for (const object of [...owned].reverse()) object.delete();
    owned.clear();
  };
  return { keep, ingest, assertStatus, extract, dispose };
}
function caught(error: unknown): Failure {
  if (error instanceof KernelFailure) return { ok: false, diagnostic: error.diagnostic };
  return failure(
    "KERNEL_ERROR",
    error instanceof Error ? error.message : "The solid kernel could not resolve the geometry.",
  );
}

/** Internal synchronous wrapper. Caller certifies geometric solids; topology is checked here.
 * No inferred open surfaces, persistent handles, asset loading or legacy altitude conversion.
 */
export function resolveExclusionFreeSpace(
  kernel: ManifoldToplevel,
  input: {
    readonly envelope: ExclusionSolidMesh;
    readonly obstacles: readonly ExclusionSolidInput[];
    readonly seed: SurfaceVector3;
  },
  options: ExclusionSolidKernelOptions = {},
): ExclusionFreeSpaceResult {
  if (!finite(input.seed)) return failure("INVALID_SEED", "The free-space seed must be finite.");
  const envelope: ExclusionSolidInput = { id: "__exclusion_envelope__", mesh: input.envelope };
  const settings = validateInputs([envelope, ...input.obstacles], options);
  if (!settings.ok) return settings;
  const session = createSession(kernel, settings.origin, options);
  try {
    const outer = session.ingest(envelope);
    const obstacles = input.obstacles.map(session.ingest);
    const world = obstacles.length ? session.keep(kernel.Manifold.union(obstacles)) : null;
    const free = world ? session.keep(outer.subtract(world)) : outer;
    session.assertStatus(free);
    if (free.numTri() === 0) return failure("NO_FREE_SPACE", "The envelope contains no free space.");
    const components = free.decompose().map(session.keep);
    let selected: { solid: Manifold; mesh: ExclusionSolidMesh; sourceFaces: readonly ExclusionSourceFace[] } | null =
      null;
    const localSeed: [number, number, number] = [
      input.seed.x - settings.origin.x,
      input.seed.y - settings.origin.y,
      input.seed.z - settings.origin.z,
    ];
    for (const component of components) {
      const output = session.extract(component);
      const location = classifyExclusionSolidPoint(output.mesh, input.seed, settings.toleranceM);
      if (!location.ok) return failure("KERNEL_ERROR", location.diagnostic.message);
      if (location.location === "BOUNDARY")
        return failure("AMBIGUOUS_SEED", "Move the seed away from a volume boundary.");
      if (component.windingNumber([localSeed])[0] === 1) {
        if (selected) return failure("AMBIGUOUS_SEED", "The seed matches more than one free-space component.");
        selected = { solid: component, ...output };
      }
    }
    if (!selected) return failure("INVALID_SEED", "The seed is not inside the resolved free space.");
    return {
      ok: true,
      mesh: selected.mesh,
      sourceFaces: selected.sourceFaces,
      componentCount: components.length,
      volumeM3: selected.solid.volume(),
      toleranceM: settings.toleranceM,
    };
  } catch (error) {
    return caught(error);
  } finally {
    session.dispose();
  }
}

/** Collision includes numerical contact; this tolerance is not Flight clearance. */
export function checkExclusionSolidCollision(
  kernel: ManifoldToplevel,
  input: { readonly candidate: ExclusionSolidMesh; readonly obstacles: readonly ExclusionSolidInput[] },
  options: ExclusionSolidKernelOptions = {},
): ExclusionSolidCollisionResult {
  const candidate: ExclusionSolidInput = { id: "__exclusion_candidate__", mesh: input.candidate };
  const settings = validateInputs([candidate, ...input.obstacles], options);
  if (!settings.ok) return settings;
  const session = createSession(kernel, settings.origin, options);
  try {
    const solid = session.ingest(candidate);
    const collisions: ExclusionSolidCollision[] = [];
    for (const source of input.obstacles) {
      const obstacle = session.ingest(source);
      const overlap = session.keep(solid.intersect(obstacle));
      session.assertStatus(overlap);
      const intersectionVolumeM3 = overlap.volume();
      const gapM = solid.minGap(obstacle, settings.toleranceM * 4);
      if (!Number.isFinite(intersectionVolumeM3) || !Number.isFinite(gapM))
        return failure("KERNEL_ERROR", "The kernel returned a nonfinite collision measurement.");
      if (intersectionVolumeM3 > 0 || gapM <= settings.toleranceM)
        collisions.push({ sourceId: source.id, intersectionVolumeM3, gapM });
    }
    return { ok: true, blocked: collisions.length > 0, collisions, toleranceM: settings.toleranceM };
  } catch (error) {
    return caught(error);
  } finally {
    session.dispose();
  }
}
