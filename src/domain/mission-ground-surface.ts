import { enuToLngLat, missionOrigin } from "./geo-math";
import { exclusionTerrainElevation, geodeticToSurfaceEnu } from "./exclusion-coordinate-frame";
import type {
  SurfaceMeshIdentity,
  SurfaceRay,
  SurfaceRayOptions,
  SurfaceRayResult,
  SurfaceVector3,
} from "./exclusion-surface-types";
import type { MissionTerrainLayer, StudioMission } from "./mission-types";

export interface MissionGroundSurface {
  readonly identity: SurfaceMeshIdentity;
  readonly ready: boolean;
  readonly error: string | null;
  queryRay(ray: SurfaceRay, options?: SurfaceRayOptions): SurfaceRayResult;
}

const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

function terrainIsValid(layer: MissionTerrainLayer): boolean {
  return (
    Number.isInteger(layer.gridSize) &&
    layer.gridSize >= 2 &&
    layer.elevationsM.length === layer.gridSize * layer.gridSize &&
    [layer.bbox[0], layer.bbox[1], layer.bbox[2], layer.bbox[3], layer.widthM, layer.baseElevationM].every(finite) &&
    layer.bbox[0] < layer.bbox[2] &&
    layer.bbox[1] < layer.bbox[3] &&
    layer.widthM > 0 &&
    layer.elevationsM.every(finite)
  );
}

function terrainRevision(layer: MissionTerrainLayer | undefined): string {
  if (!layer) return "ellipsoid-v1";
  let hashA = 0x811c9dc5;
  let hashB = 0x9e3779b9;
  const addText = (value: unknown) => {
    const text = String(value);
    for (let index = 0; index < text.length; index += 1) {
      const code = text.charCodeAt(index);
      hashA = Math.imul(hashA ^ code, 0x01000193) >>> 0;
      hashB = Math.imul(hashB ^ (code + index), 0x85ebca6b) >>> 0;
    }
    hashA = Math.imul(hashA ^ 0xff, 0x01000193) >>> 0;
    hashB = Math.imul(hashB ^ 0x7f, 0x85ebca6b) >>> 0;
  };
  const header = [
    layer.sourceFileName,
    layer.sourceName ?? "",
    layer.bbox.join(","),
    layer.widthM,
    layer.gridSize,
    layer.baseElevationM,
    layer.sourceResolutionM ?? "",
    layer.horizontalReference,
    layer.verticalReference,
  ];
  header.forEach(addText);
  const bytes = new ArrayBuffer(8);
  const view = new DataView(bytes);
  for (const elevation of layer.elevationsM) {
    view.setFloat64(0, elevation, true);
    const low = view.getUint32(0, true);
    const high = view.getUint32(4, true);
    hashA = Math.imul(hashA ^ low, 0x01000193) >>> 0;
    hashA = Math.imul(hashA ^ high, 0x01000193) >>> 0;
    hashB = Math.imul(hashB ^ high, 0x85ebca6b) >>> 0;
    hashB = Math.imul(hashB ^ low, 0x85ebca6b) >>> 0;
  }
  return `dtm-${hashA.toString(16).padStart(8, "0")}-${hashB.toString(16).padStart(8, "0")}`;
}

function triangleIndexAt(longitude: number, latitude: number, layer: MissionTerrainLayer | undefined): number {
  if (!layer) return 0;
  const [west, south, east, north] = layer.bbox;
  if (longitude < west || longitude > east || latitude < south || latitude > north) return 0;
  const last = layer.gridSize - 1;
  const column = ((longitude - west) / (east - west)) * last;
  const row = ((north - latitude) / (north - south)) * last;
  const columnIndex = Math.min(last - 1, Math.floor(column));
  const rowIndex = Math.min(last - 1, Math.floor(row));
  const columnFraction = column - columnIndex;
  const rowFraction = row - rowIndex;
  const triangleOffset = columnFraction + rowFraction >= 1 ? 0 : 1;
  return (rowIndex * last + columnIndex) * 2 + triangleOffset;
}

/** Build a stable single-sheet surface for 2D DTM ground or the default ellipsoid. */
export function createMissionGroundSurface(
  mission: Pick<StudioMission, "origin" | "terrainLayer">,
): MissionGroundSurface {
  const origin = missionOrigin(mission);
  const layer = mission.terrainLayer;
  const ready = !layer || terrainIsValid(layer);
  const identity: SurfaceMeshIdentity = {
    worldId: "mission-2d-ground",
    revisionId: terrainRevision(layer),
    assetId: layer ? `dtm:${layer.sourceFileName}` : "ellipsoid-ground",
    transformKey: `enu:${origin.lat}:${origin.lng}`,
  };
  const groundAt = (x: number, y: number) => {
    const geo = enuToLngLat(x, y, origin);
    const elevation = layer ? exclusionTerrainElevation(layer, geo.lng, geo.lat) : 0;
    return finite(elevation) ? geodeticToSurfaceEnu(geo.lng, geo.lat, elevation, origin) : null;
  };

  return {
    identity,
    ready,
    error: ready ? null : "2D terrain data is invalid or incomplete.",
    queryRay(ray, options = {}) {
      const minDistance = options.minDistanceM ?? 1e-8;
      const maxDistance = options.maxDistanceM ?? Number.POSITIVE_INFINITY;
      const side = options.side ?? "both";
      if (
        !Number.isFinite(minDistance) ||
        minDistance < 0 ||
        Number.isNaN(maxDistance) ||
        maxDistance <= minDistance ||
        !["both", "front", "back"].includes(side)
      )
        return { ok: false, error: "INVALID_OPTIONS" };
      if (!ready) return { ok: false, error: "INVALID_MESH" };
      if (![ray.origin.x, ray.origin.y, ray.origin.z, ray.direction.x, ray.direction.y, ray.direction.z].every(finite))
        return { ok: false, error: "INVALID_RAY" };
      const length = Math.hypot(ray.direction.x, ray.direction.y, ray.direction.z);
      if (!Number.isFinite(length) || length === 0) return { ok: false, error: "INVALID_RAY" };
      const direction = {
        x: ray.direction.x / length,
        y: ray.direction.y / length,
        z: ray.direction.z / length,
      };
      if (Math.abs(direction.z) < 1e-8) return { ok: true, hit: null };

      const signedHeight = (distance: number) => {
        const x = ray.origin.x + direction.x * distance;
        const y = ray.origin.y + direction.y * distance;
        const ground = groundAt(x, y);
        if (!ground) return null;
        return { value: ray.origin.z + direction.z * distance - ground.z, ground };
      };
      const start = signedHeight(minDistance);
      if (!start) return { ok: false, error: "INVALID_MESH" };
      let distance: number | null = null;
      let ground: SurfaceVector3 | null = null;
      if (Math.hypot(direction.x, direction.y) < 1e-8) {
        const exact = minDistance + start.value / -direction.z;
        if (exact > minDistance && exact <= maxDistance) {
          const sample = signedHeight(exact);
          if (!sample) return { ok: false, error: "INVALID_MESH" };
          if (Math.abs(sample.value) <= 0.05) {
            distance = exact;
            ground = sample.ground;
          }
        }
      } else {
        const gridStep = layer ? Math.max(1, layer.widthM / (layer.gridSize - 1)) : 100;
        const step = Math.max(0.5, Math.min(50, (gridStep * 0.5) / Math.hypot(direction.x, direction.y)));
        const searchEnd = Math.min(maxDistance, Number.isFinite(maxDistance) ? maxDistance : minDistance + 50_000);
        let leftT = minDistance;
        let left = start;
        const maxSteps = Math.min(8192, Math.ceil((searchEnd - minDistance) / step));
        for (let index = 1; index <= maxSteps; index += 1) {
          const rightT = Math.min(searchEnd, minDistance + step * index);
          const right = signedHeight(rightT);
          if (!right) return { ok: false, error: "INVALID_MESH" };
          if (left.value === 0 || right.value === 0 || Math.sign(left.value) !== Math.sign(right.value)) {
            let low = leftT;
            let high = rightT;
            let lowValue = left.value;
            for (let iteration = 0; iteration < 48 && high - low > 1e-4; iteration += 1) {
              const middle = (low + high) / 2;
              const mid = signedHeight(middle);
              if (!mid) return { ok: false, error: "INVALID_MESH" };
              if (Math.sign(mid.value) === Math.sign(lowValue)) {
                low = middle;
                lowValue = mid.value;
              } else high = middle;
            }
            distance = (low + high) / 2;
            const hit = signedHeight(distance);
            if (!hit) return { ok: false, error: "INVALID_MESH" };
            ground = hit.ground;
            break;
          }
          leftT = rightT;
          left = right;
        }
      }
      if (distance === null || !ground) return { ok: true, hit: null };
      const x = ray.origin.x + direction.x * distance;
      const y = ray.origin.y + direction.y * distance;
      const residual = Math.abs(ray.origin.z + direction.z * distance - ground.z);
      if (residual > 0.05) return { ok: true, hit: null };

      const geo = enuToLngLat(x, y, origin);
      const spacing = layer ? Math.max(1, layer.widthM / (layer.gridSize - 1)) : 10;
      const probe = Math.min(5, spacing * 0.25);
      const east = groundAt(x + probe, y);
      const west = groundAt(x - probe, y);
      const north = groundAt(x, y + probe);
      const south = groundAt(x, y - probe);
      if (!east || !west || !north || !south) return { ok: false, error: "INVALID_MESH" };
      const gradientX = (east.z - west.z) / (probe * 2);
      const gradientY = (north.z - south.z) / (probe * 2);
      const normalLength = Math.hypot(gradientX, gradientY, 1);
      const normal = { x: -gradientX / normalLength, y: -gradientY / normalLength, z: 1 / normalLength };
      const raySide = normal.x * direction.x + normal.y * direction.y + normal.z * direction.z < 0 ? "front" : "back";
      if (side !== "both" && side !== raySide) return { ok: true, hit: null };
      const hitDistance = Math.hypot(ground.x - ray.origin.x, ground.y - ray.origin.y, ground.z - ray.origin.z);
      if (hitDistance <= minDistance || hitDistance > maxDistance) return { ok: true, hit: null };

      return {
        ok: true,
        hit: {
          frame: "MISSION_ENU_METERS",
          identity,
          primitiveId: layer ? "mission-dtm-ground" : "mission-ellipsoid-ground",
          triangleIndex: triangleIndexAt(geo.lng, geo.lat, layer),
          position: ground,
          normal,
          barycentric: [1, 0, 0],
          distanceM: hitDistance,
          side: raySide,
        },
      };
    },
  };
}
