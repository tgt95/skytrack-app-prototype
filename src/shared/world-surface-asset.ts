import { DoubleSide, Euler, LoadingManager, Matrix4, MeshBasicMaterial, Raycaster, Triangle, Vector3 } from "three";
import type { Material, Mesh, Object3D } from "three";
import type {
  SurfaceHit,
  SurfaceMeshIdentity,
  SurfaceMeshResult,
  SurfaceRay,
  SurfaceRayOptions,
  SurfaceRayResult,
} from "@/domain/mission-model";
import { extractWorldSurfaceMesh, type WorldSurfaceMeshOptions } from "./world-surface-mesh";
import { worldTransformToEnuEulerRad, type WorldModelTransform } from "./world-model-transform";
import { createWorldColumnSampler } from "./exclusion-placement-resolver";

type AssetErrorCode =
  | "INVALID_GLB"
  | "EXTERNAL_RESOURCE"
  | "UNSUPPORTED_ASSET"
  | "INVALID_IDENTITY"
  | "INVALID_TRANSFORM"
  | "CANCELLED"
  | "DECODE_FAILED";
export interface PlacementPoint2 {
  readonly x: number;
  readonly y: number;
}
export interface SurfaceColumnHit {
  readonly z: number;
  readonly nz: number;
}
export type SurfaceColumnSampleResult =
  | { readonly ok: true; readonly columns: readonly (readonly SurfaceColumnHit[])[] }
  | { readonly ok: false; readonly error: "INVALID_BOUNDS" | "INVALID_POINTS" | "INVALID_MESH" };
export interface WorldSurfaceAsset {
  readonly root: Object3D;
  readonly identity: SurfaceMeshIdentity;
  readonly triangleCount: number;
  readonly boundsXY: { readonly minX: number; readonly minY: number; readonly maxX: number; readonly maxY: number };
  queryRay(ray: SurfaceRay, options?: SurfaceRayOptions): SurfaceRayResult;
  sampleColumns(
    points: readonly PlacementPoint2[],
    boundsXY: { minX: number; minY: number; maxX: number; maxY: number },
  ): SurfaceColumnSampleResult;
  extractRegion(options?: WorldSurfaceMeshOptions): SurfaceMeshResult;
  dispose(): void;
}
export type WorldSurfaceAssetResult =
  { ok: true; asset: WorldSurfaceAsset } | { ok: false; error: { code: AssetErrorCode; message: string } };
type JsonObject = Record<string, unknown>;
const object = (value: unknown): JsonObject =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as JsonObject) : {};
const objects = (value: unknown): JsonObject[] => (Array.isArray(value) ? value.map(object) : []);

function alphaVisibility(material: JsonObject): { visible: boolean; alphaTexture: boolean } {
  const pbr = object(material.pbrMetallicRoughness);
  const specular = object(object(material.extensions).KHR_materials_pbrSpecularGlossiness);
  const factor = pbr.baseColorFactor ?? specular.diffuseFactor;
  const alpha = Array.isArray(factor) && typeof factor[3] === "number" ? factor[3] : 1;
  const mode = material.alphaMode;
  const cutoff = typeof material.alphaCutoff === "number" ? material.alphaCutoff : 0.5;
  const visible = !(mode === "BLEND" && alpha <= 0) && !(mode === "MASK" && alpha < cutoff);
  return {
    visible,
    alphaTexture:
      visible && (mode === "MASK" || mode === "BLEND") && !!(pbr.baseColorTexture ?? specular.diffuseTexture),
  };
}

function metadata(buffer: ArrayBuffer): JsonObject {
  const view = new DataView(buffer);
  if (
    view.byteLength < 20 ||
    view.getUint32(0, true) !== 0x46546c67 ||
    view.getUint32(4, true) !== 2 ||
    view.getUint32(8, true) !== view.byteLength
  )
    throw new Error("A complete binary glTF 2.0 file is required.");
  const length = view.getUint32(12, true);
  if (view.getUint32(16, true) !== 0x4e4f534a || 20 + length > view.byteLength)
    throw new Error("GLB JSON chunk is invalid.");
  const json = object(
    JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, length)).replace(/[\0\s]+$/g, "")),
  );
  if (object(json.asset).version !== "2.0") throw new Error("Only glTF 2.0 geometry is supported.");
  return json;
}

function unsupported(json: JsonObject): string | null {
  if (objects(json.materials).some((material) => alphaVisibility(material).alphaTexture))
    return "Alpha-textured surfaces require a texture-aware collision mesh.";
  if (objects(json.skins).length || objects(json.animations).length)
    return "Animated and skinned Worlds need a static collision mesh.";
  for (const node of objects(json.nodes)) {
    if (object(node.extensions).EXT_mesh_gpu_instancing || node.weights)
      return "Instanced and morph Worlds need a static collision mesh.";
  }
  for (const mesh of objects(json.meshes)) {
    for (const primitive of objects(mesh.primitives)) {
      if (
        (primitive.mode !== undefined && primitive.mode !== 4) ||
        primitive.targets ||
        object(primitive.extensions).KHR_draco_mesh_compression
      )
        return "Only uncompressed static triangle geometry is supported.";
    }
  }
  if (objects(json.bufferViews).some((value) => object(value.extensions).EXT_meshopt_compression))
    return "Compressed geometry needs a configured decoder.";
  const required = Array.isArray(json.extensionsRequired) ? json.extensionsRequired : [];
  if (required.some((name) => typeof name !== "string" || !name.startsWith("KHR_materials_")))
    return "A required glTF extension is unsupported for surface queries.";
  return null;
}

function disposeRoots(roots: readonly Object3D[], extraMaterials: readonly Material[]) {
  const geometries = new Set<import("three").BufferGeometry>();
  const materials = new Set<Material>(extraMaterials);
  const textures = new Set<import("three").Texture>();
  for (const root of roots)
    root.traverse((value) => {
      const mesh = value as Mesh;
      if (!mesh.isMesh) return;
      geometries.add(mesh.geometry);
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) materials.add(material);
    });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) {
    for (const value of Object.values(material)) {
      const texture = value as import("three").Texture | null;
      if (texture?.isTexture) textures.add(texture);
    }
    material.dispose();
  }
  for (const texture of textures) texture.dispose();
}

function frame(calibration?: WorldModelTransform): Matrix4 {
  const matrix = new Matrix4();
  if (calibration) {
    const rotation = worldTransformToEnuEulerRad(calibration);
    matrix.makeRotationFromEuler(new Euler(rotation.x, rotation.y, rotation.z, rotation.order));
    matrix.scale(new Vector3().setScalar(Math.max(0.000001, calibration.scale)));
    matrix.setPosition(calibration.groundOffsetX, calibration.groundOffsetY, calibration.groundOffsetZ);
  }
  return matrix.multiply(new Matrix4().makeRotationX(Math.PI / 2));
}

function makeHandle(
  root: Object3D,
  roots: Object3D[],
  identity: SurfaceMeshIdentity,
  calibration: WorldModelTransform | undefined,
  materials: Material[],
): WorldSurfaceAsset {
  const calibrationSnapshot = calibration ? { ...calibration } : undefined;
  const transform = frame(calibrationSnapshot);
  const inverse = transform.clone().invert();
  const source = Object.freeze({ ...identity });
  const paths = new Map<Object3D, { id: string; order: number }>();
  let triangleCount = 0;
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  const visit = (node: Object3D, id: string) => {
    paths.set(node, { id, order: paths.size });
    const mesh = node as Mesh;
    if (mesh.isMesh) {
      if (
        (mesh as Mesh & { isSkinnedMesh?: boolean; isInstancedMesh?: boolean }).isSkinnedMesh ||
        (mesh as Mesh & { isInstancedMesh?: boolean }).isInstancedMesh ||
        Object.keys(mesh.geometry.morphAttributes).length
      )
        throw new Error("World contains unsupported deformed geometry.");
      const positions = mesh.geometry.getAttribute("position");
      const meshMatrix = new Matrix4().multiplyMatrices(transform, mesh.matrixWorld);
      const index = mesh.geometry.getIndex();
      if (!positions || positions.itemSize < 3 || (index?.count ?? positions.count) % 3 !== 0)
        throw new Error("World triangle buffers are invalid.");
      for (let i = 0; i < positions.count; i++) {
        const x = positions.getX(i);
        const y = positions.getY(i);
        const z = positions.getZ(i);
        if (![x, y, z].every(Number.isFinite)) throw new Error("World positions must be finite.");
        const vertex = new Vector3(x, y, z).applyMatrix4(meshMatrix);
        minX = Math.min(minX, vertex.x);
        minY = Math.min(minY, vertex.y);
        maxX = Math.max(maxX, vertex.x);
        maxY = Math.max(maxY, vertex.y);
      }
      if (index)
        for (let i = 0; i < index.count; i++) {
          const value = index.getX(i);
          if (!Number.isInteger(value) || value < 0 || value >= positions.count)
            throw new Error("World triangle indices are invalid.");
        }
      triangleCount += (index?.count ?? positions.count) / 3;
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) material.side = DoubleSide;
    }
    node.children.forEach((child, i) => visit(child, `${id}/${i}`));
  };
  root.updateMatrixWorld(true);
  visit(root, "root");
  if (!triangleCount) throw new Error("World has no static triangles.");
  let disposed = false;
  const raycaster = new Raycaster();
  const vector = (v: { x: number; y: number; z: number }) => new Vector3(v.x, v.y, v.z);
  return {
    root,
    identity: source,
    triangleCount,
    boundsXY: Object.freeze({ minX, minY, maxX, maxY }),
    extractRegion(options) {
      return disposed
        ? { ok: false, error: { code: "INVALID_GEOMETRY", message: "World surface asset has been disposed." } }
        : extractWorldSurfaceMesh(root, source, calibrationSnapshot, { maxTriangles: 50_000, ...options });
    },
    queryRay(ray, options = {}) {
      if (disposed) return { ok: false, error: "INVALID_MESH" };
      const min = options.minDistanceM ?? 1e-8;
      const max = options.maxDistanceM ?? Number.POSITIVE_INFINITY;
      const side = options.side ?? "both";
      if (
        !Number.isFinite(min) ||
        min < 0 ||
        Number.isNaN(max) ||
        max <= min ||
        !["both", "front", "back"].includes(side)
      )
        return { ok: false, error: "INVALID_OPTIONS" };
      if (
        ![ray.origin.x, ray.origin.y, ray.origin.z, ray.direction.x, ray.direction.y, ray.direction.z].every(
          Number.isFinite,
        )
      )
        return { ok: false, error: "INVALID_RAY" };
      const origin = vector(ray.origin);
      const direction = vector(ray.direction);
      const rayLength = Math.hypot(direction.x, direction.y, direction.z);
      if (rayLength === 0 || !Number.isFinite(rayLength)) return { ok: false, error: "INVALID_RAY" };
      direction.divideScalar(rayLength);
      raycaster.set(origin.clone().applyMatrix4(inverse), direction.clone().transformDirection(inverse));
      let nearest: SurfaceHit | null = null;
      let nearestOrder = Number.POSITIVE_INFINITY;
      for (const hit of raycaster.intersectObject(root, true)) {
        const mesh = hit.object as Mesh;
        const provenance = paths.get(mesh);
        if (!provenance || !hit.face || hit.faceIndex == null) continue;
        let visible = true;
        for (let node: Object3D | null = mesh; node; node = node.parent) if (!node.visible) visible = false;
        const material = Array.isArray(mesh.material) ? mesh.material[hit.face.materialIndex] : mesh.material;
        if (!visible || !material?.visible) continue;
        const positions = mesh.geometry.getAttribute("position");
        const matrix = transform.clone().multiply(mesh.matrixWorld);
        const a = new Vector3().fromBufferAttribute(positions, hit.face.a).applyMatrix4(matrix);
        const b = new Vector3().fromBufferAttribute(positions, hit.face.b).applyMatrix4(matrix);
        const c = new Vector3().fromBufferAttribute(positions, hit.face.c).applyMatrix4(matrix);
        const normal = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
        if (normal.lengthSq() === 0) continue;
        const faceSide = normal.dot(direction) < 0 ? "front" : "back";
        if (side !== "both" && side !== faceSide) continue;
        const position = hit.point.clone().applyMatrix4(transform);
        const distanceM = position.distanceTo(origin);
        if (distanceM <= min || distanceM > max) continue;
        if (
          nearest &&
          (distanceM > nearest.distanceM + 1e-9 ||
            (Math.abs(distanceM - nearest.distanceM) <= 1e-9 && provenance.order >= nearestOrder))
        )
          continue;
        const barycentric = Triangle.getBarycoord(position, a, b, c, new Vector3());
        if (!barycentric) continue;
        nearestOrder = provenance.order;
        nearest = {
          frame: "MISSION_ENU_METERS",
          identity: source,
          primitiveId: provenance.id,
          triangleIndex: hit.faceIndex,
          position: { x: position.x, y: position.y, z: position.z },
          normal: { x: normal.x, y: normal.y, z: normal.z },
          barycentric: [barycentric.x, barycentric.y, barycentric.z],
          distanceM,
          side: faceSide,
        };
      }
      return { ok: true, hit: nearest };
    },
    sampleColumns: createWorldColumnSampler(transform, paths.keys(), triangleCount, () => disposed),
    dispose() {
      if (!disposed) {
        disposed = true;
        disposeRoots(roots, materials);
      }
    },
  };
}

/** Decode a private geometry-only GLB. No texture loading, external URLs, global cache or scene wiring. */
export async function decodeWorldSurfaceAsset(
  input: ArrayBuffer | Blob,
  identity: SurfaceMeshIdentity,
  calibration?: WorldModelTransform,
  options: { signal?: AbortSignal } = {},
): Promise<WorldSurfaceAssetResult> {
  if (
    ![identity.worldId, identity.revisionId, identity.assetId, identity.transformKey].every(
      (v) => typeof v === "string" && v.length > 0,
    )
  )
    return { ok: false, error: { code: "INVALID_IDENTITY", message: "World identity is incomplete." } };
  if (
    calibration &&
    ![
      calibration.groundOffsetX,
      calibration.groundOffsetY,
      calibration.groundOffsetZ,
      calibration.groundRollDeg,
      calibration.groundTiltDeg,
      calibration.groundYawDeg,
      calibration.scale,
      calibration.northDeg,
    ].every(Number.isFinite)
  )
    return { ok: false, error: { code: "INVALID_TRANSFORM", message: "World calibration must be finite." } };
  const cancelled = (): WorldSurfaceAssetResult => ({
    ok: false,
    error: { code: "CANCELLED", message: "World surface loading was cancelled." },
  });
  if (options.signal?.aborted) return cancelled();
  let buffer: ArrayBuffer;
  let json: JsonObject;
  try {
    buffer = input instanceof Blob ? await input.arrayBuffer() : input;
    json = metadata(buffer);
  } catch {
    return { ok: false, error: { code: "INVALID_GLB", message: "A complete binary glTF 2.0 file is required." } };
  }
  if (objects(json.buffers).some((value, i) => value.uri !== undefined || i > 0))
    return {
      ok: false,
      error: {
        code: "EXTERNAL_RESOURCE",
        message: "Surface queries require embedded GLB buffers; external buffer URLs are not loaded.",
      },
    };
  const reason = unsupported(json);
  if (reason) return { ok: false, error: { code: "UNSUPPORTED_ASSET", message: reason } };
  let roots: Object3D[] = [];
  const materials: Material[] = [];
  try {
    const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
    if (options.signal?.aborted) return cancelled();
    const manager = new LoadingManager();
    manager.setURLModifier(() => {
      throw new Error("External resources are disabled for World surface queries.");
    });
    const loader = new GLTFLoader(manager);
    loader.register(() => ({
      name: "SKYTRACK_geometry_only",
      loadMaterial: (index: number) => {
        const material = new MeshBasicMaterial({ side: DoubleSide });
        material.visible = alphaVisibility(objects(json.materials)[index] ?? {}).visible;
        materials.push(material);
        return Promise.resolve(material);
      },
    }));
    const gltf = await loader.parseAsync(buffer, "");
    roots = gltf.scenes;
    if (options.signal?.aborted) {
      disposeRoots(roots, materials);
      return cancelled();
    }
    return { ok: true, asset: makeHandle(gltf.scene, roots, identity, calibration, materials) };
  } catch {
    disposeRoots(roots, materials);
    return {
      ok: false,
      error: { code: "DECODE_FAILED", message: "World static geometry could not be decoded for surface queries." },
    };
  }
}
