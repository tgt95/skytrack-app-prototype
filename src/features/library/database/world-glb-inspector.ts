import type {
  WorldGlbMetrics,
  WorldGroundCandidate,
} from "@/domain/world-management";

type JsonRecord = Record<string, unknown>;
type ParsedGlbJson = JsonRecord & {
  asset?: JsonRecord;
  extensionsUsed?: string[];
  extensionsRequired?: string[];
  meshes?: JsonRecord[];
  nodes?: JsonRecord[];
  animations?: unknown[];
  cameras?: unknown[];
};

function inspectGlbJson(buffer: ArrayBuffer): ParsedGlbJson {
  const view = new DataView(buffer);
  if (view.byteLength < 20 || view.getUint32(0, true) !== 0x46546c67)
    throw new Error("Invalid binary glTF file.");
  if (view.getUint32(4, true) !== 2)
    throw new Error("Only binary glTF 2.0 files are supported.");
  let offset = 12;
  while (offset + 8 <= view.byteLength) {
    const length = view.getUint32(offset, true);
    const type = view.getUint32(offset + 4, true);
    offset += 8;
    if (offset + length > view.byteLength)
      throw new Error("Binary glTF chunk exceeds file bounds.");
    if (type === 0x4e4f534a) {
      const text = new TextDecoder()
        .decode(new Uint8Array(buffer, offset, length))
        .replace(/[\0\s]+$/g, "");
      const value: unknown = JSON.parse(text);
      if (!value || typeof value !== "object" || Array.isArray(value))
        throw new Error("Binary glTF JSON chunk is invalid.");
      return value as ParsedGlbJson;
    }
    offset += length;
  }
  throw new Error("Binary glTF JSON chunk is missing.");
}

function hasScriptMetadata(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  if (Array.isArray(value)) return value.some(hasScriptMetadata);
  return Object.entries(value).some(
    ([key, child]) =>
      /script|javascript|wasm/i.test(key) || hasScriptMetadata(child),
  );
}

function dispose(
  root: import("three").Object3D,
  textures: Set<import("three").Texture>,
) {
  root.traverse((object) => {
    const mesh = object as import("three").Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry?.dispose();
    for (const material of Array.isArray(mesh.material)
      ? mesh.material
      : [mesh.material]) {
      for (const value of Object.values(material)) {
        const texture = value as import("three").Texture;
        if (texture?.isTexture && !textures.has(texture)) {
          textures.add(texture);
          texture.dispose();
        }
      }
      material.dispose();
    }
  });
}

function groundCandidates(
  THREE: typeof import("three"),
  root: import("three").Object3D,
  bbox: import("three").Box3,
): WorldGroundCandidate[] {
  const bands = new Map<
    number,
    { count: number; normalSum: import("three").Vector3 }
  >();
  const span = Math.max(bbox.max.y - bbox.min.y, 0.001);
  root.updateMatrixWorld(true);
  root.traverse((object) => {
    const mesh = object as import("three").Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const geometry = mesh.geometry;
    const position = geometry.getAttribute("position");
    if (!position) return;
    const index = geometry.getIndex();
    const count = index ? index.count : position.count;
    for (let i = 0; i + 2 < count; i += 3) {
      const ids = [0, 1, 2].map((corner) =>
        index ? index.getX(i + corner) : i + corner,
      );
      const a = new THREE.Vector3()
        .fromBufferAttribute(position, ids[0])
        .applyMatrix4(mesh.matrixWorld);
      const b = new THREE.Vector3()
        .fromBufferAttribute(position, ids[1])
        .applyMatrix4(mesh.matrixWorld);
      const c = new THREE.Vector3()
        .fromBufferAttribute(position, ids[2])
        .applyMatrix4(mesh.matrixWorld);
      const weightedNormal = b.sub(a).cross(c.sub(a));
      const areaWeight = weightedNormal.length();
      if (!areaWeight) continue;
      const normal = weightedNormal.multiplyScalar(1 / areaWeight);
      if (normal.y < 0.85) continue;
      const y = (a.y + b.y + c.y) / 3;
      const band = Math.round(((y - bbox.min.y) / span) * 20);
      const candidate = bands.get(band) ?? {
        count: 0,
        normalSum: new THREE.Vector3(),
      };
      candidate.count += 1;
      candidate.normalSum.addScaledVector(normal, areaWeight);
      bands.set(band, candidate);
    }
  });
  const top = [...bands.entries()]
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 4);
  if (!top.length)
    return [
      {
        id: "ground-bounds-bottom",
        label: "Bounding box bottom",
        pointCount: 0,
        quality: "ambiguous",
        normalYUp: { x: 0, y: 1, z: 0 },
        offsetZ: Number.isFinite(bbox.min.y) ? bbox.min.y : 0,
      },
    ];
  return top.map(([band, data], index) => {
    const normalYUp =
      data.normalSum.lengthSq() > 1e-12
        ? data.normalSum.normalize()
        : new THREE.Vector3(0, 1, 0);
    const pointCount = data.count;
    return {
      id: `ground-candidate-${index + 1}`,
      label:
        index === 0
          ? "Largest upward-facing surface"
          : `Upward-facing surface ${index + 1}`,
      pointCount,
      quality:
        pointCount >= 100
          ? "clean"
          : pointCount >= 10
            ? "partial"
            : "ambiguous",
      normalYUp: { x: normalYUp.x, y: normalYUp.y, z: normalYUp.z },
      offsetZ: bbox.min.y + (band / 20) * span,
    };
  });
}

export async function inspectWorldGlbBuffer(
  buffer: ArrayBuffer,
  fileSizeBytes: number,
): Promise<{
  metrics: WorldGlbMetrics;
  groundCandidates: WorldGroundCandidate[];
}> {
  const json = inspectGlbJson(buffer);
  const [THREE, { GLTFLoader }] = await Promise.all([
    import("three"),
    import("three/addons/loaders/GLTFLoader.js"),
  ]);
  const gltf = await new GLTFLoader().parseAsync(buffer.slice(0), "");
  const root = gltf.scene ?? gltf.scenes[0];
  if (!root) throw new Error("This GLB has no scene to inspect.");
  const textures = new Set<import("three").Texture>();
  try {
    root.updateMatrixWorld(true);
    const bbox = new THREE.Box3().setFromObject(root);
    const size = bbox.isEmpty()
      ? new THREE.Vector3()
      : bbox.getSize(new THREE.Vector3());
    let triangles = 0,
      vertices = 0,
      meshCount = 0,
      collisionTriangles = 0,
      emptyPrimitiveCount = 0;
    const materials = new Set<import("three").Material>();
    const textureSet = new Set<import("three").Texture>();
    let maxTextureWidth = 0,
      maxTextureHeight = 0;
    root.traverse((object) => {
      const mesh = object as import("three").Mesh;
      if (!mesh.isMesh || !mesh.geometry) return;
      meshCount += 1;
      const geometry = mesh.geometry;
      const position = geometry.getAttribute("position");
      const vertexCount = position?.count ?? 0;
      const triangleCount = geometry.getIndex()
        ? Math.floor(geometry.getIndex()!.count / 3)
        : Math.floor(vertexCount / 3);
      if (!vertexCount || !triangleCount) emptyPrimitiveCount += 1;
      vertices += vertexCount;
      triangles += triangleCount;
      if (/collision/i.test(mesh.name)) collisionTriangles += triangleCount;
      for (const material of Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material]) {
        materials.add(material);
        for (const value of Object.values(material)) {
          const texture = value as import("three").Texture;
          if (!texture?.isTexture) continue;
          textureSet.add(texture);
          const image = texture.image as
            { width?: number; height?: number } | undefined;
          maxTextureWidth = Math.max(maxTextureWidth, image?.width ?? 0);
          maxTextureHeight = Math.max(maxTextureHeight, image?.height ?? 0);
        }
      }
    });
    const pixels = [...textureSet].reduce((sum, texture) => {
      const image = texture.image as
        { width?: number; height?: number } | undefined;
      return sum + (image?.width ?? 0) * (image?.height ?? 0) * 4;
    }, 0);
    const extensionNames = [
      ...(json.extensionsUsed ?? []),
      ...(json.extensionsRequired ?? []),
    ];
    const decoderExtensions = [
      ...new Set(
        extensionNames.filter((name) =>
          /draco|meshopt|basisu|ktx2/i.test(name),
        ),
      ),
    ].sort();
    const metrics: WorldGlbMetrics = {
      fileSizeBytes,
      gltfVersion: Number(json.asset?.version ?? 2),
      generator: String(json.asset?.generator ?? ""),
      triangles,
      vertices,
      meshes: meshCount,
      materials: materials.size,
      textures: textureSet.size,
      maxTextureWidth,
      maxTextureHeight,
      estimatedTextureMemoryMb: Math.round((pixels / 1024 / 1024) * 100) / 100,
      nodes: json.nodes?.length ?? 0,
      collisionTriangles,
      bboxM: { x: size.x, y: size.y, z: size.z },
      animationCount: json.animations?.length ?? gltf.animations.length,
      cameraCount: json.cameras?.length ?? 0,
      lightCount: (() => {
        const extensions = json.extensions;
        const punctual =
          extensions && typeof extensions === "object"
            ? (extensions as JsonRecord).KHR_lights_punctual
            : undefined;
        return punctual &&
          typeof punctual === "object" &&
          Array.isArray((punctual as JsonRecord).lights)
          ? ((punctual as JsonRecord).lights as unknown[]).length
          : 0;
      })(),
      hasEmbeddedScripts: hasScriptMetadata(json),
      decoderExtensions,
      emptyPrimitiveCount,
    };
    return { metrics, groundCandidates: groundCandidates(THREE, root, bbox) };
  } finally {
    for (const scene of gltf.scenes) dispose(scene, textures);
  }
}
