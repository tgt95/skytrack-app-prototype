import {
  createDefaultWorldRevision,
  generateGazeboSdfPackageFiles,
  type WorldGlbMetrics,
  type WorldLane,
} from "@/domain/world-management";
import type { WorkspaceWorldRecord } from "./workspace-resources-store";
import type {
  WorldRevision,
  WorldRevisionParams,
} from "@/domain/world-management";

const CLOUD_ALLOWANCE_BYTES = 10 * 1024 ** 3;
const BUNDLED_WORLD_TIMESTAMP = "2026-01-15T10:00:00.000Z";
const EPOCH_TIMESTAMP = new Date(0).toISOString();

function nonEpochTimestamp(value: string | undefined): string | undefined {
  return value && value !== EPOCH_TIMESTAMP ? value : undefined;
}

function codeFor(id: string): string {
  let hash = 2166136261;
  for (const character of id)
    hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  return `wld_${(hash >>> 0).toString(36).toUpperCase().padStart(6, "0").slice(-6)}`;
}

export function resolveWorldDetails(
  world: WorkspaceWorldRecord,
): WorkspaceWorldRecord {
  const createdAt =
    nonEpochTimestamp(world.createdAt) ??
    nonEpochTimestamp(world.updatedAt) ??
    BUNDLED_WORLD_TIMESTAMP;
  const updatedAt = nonEpochTimestamp(world.updatedAt) ?? createdAt;
  const metrics = world.metrics;
  const defaultRevision = createDefaultWorldRevision(metrics?.bboxM);
  const revisions = world.revisions?.length
    ? world.revisions.map((revision, index) =>
        index === 0 && revision.savedAt === EPOCH_TIMESTAMP
          ? { ...revision, savedAt: createdAt }
          : revision,
      )
    : [{ ...defaultRevision, savedAt: createdAt }];
  return {
    ...world,
    worldCode: world.worldCode || codeFor(world.id),
    lane: world.lane ?? (world.glbAssetId ? "glb" : "bundled"),
    weight: world.weight ?? "light",
    syncStatus:
      world.syncStatus ?? (world.sharedToWorkspace ? "synced" : "local"),
    revisions,
    activeRevision: world.activeRevision ?? 1,
    updatedAt,
    createdAt,
    ownerName: world.ownerName ?? "You",
  };
}

function sampleWorld(
  id: string,
  name: string,
  ownerName: string,
  size: number,
): WorkspaceWorldRecord {
  const metrics: WorldGlbMetrics = {
    fileSizeBytes: size,
    gltfVersion: 2,
    generator: "SkyTrack Reconstruction",
    triangles: 420000,
    vertices: 212000,
    meshes: 18,
    materials: 12,
    textures: 6,
    maxTextureWidth: 4096,
    maxTextureHeight: 4096,
    estimatedTextureMemoryMb: 256,
    nodes: 24,
    collisionTriangles: 0,
    bboxM: { x: 72, y: 48, z: 14 },
    animationCount: 0,
    cameraCount: 0,
    lightCount: 0,
    hasEmbeddedScripts: false,
    decoderExtensions: [],
    emptyPrimitiveCount: 0,
  };
  return resolveWorldDetails({
    id,
    workspaceId: "shared-worlds",
    name,
    location: "Shared Workspace",
    status: "Registered",
    sourceType: "none",
    sourceMissionId: "",
    sourceMissionLabel: "",
    sourceFlightReference: "",
    reconstructionReference: "Photogrammetry reconstruction",
    note: "Shared Workspace World",
    worldCode: id,
    lane: "bundled",
    weight: "light",
    syncStatus: "synced",
    sharedToWorkspace: true,
    ownerName,
    createdAt: "2026-01-15T00:00:00.000Z",
    updatedAt: "2026-11-30T00:00:00.000Z",
    metrics,
    revisions: [createDefaultWorldRevision(metrics.bboxM, ownerName)],
    activeRevision: 1,
  });
}

export const SHARED_WORKSPACE_WORLDS: WorkspaceWorldRecord[] = [
  sampleWorld("wld_7Q2M4K", "Warehouse Alpha", "Alex Morgan", 84_000_000),
  sampleWorld("wld_9M5V2X", "Rooftop Solar Array", "Sam Rivera", 61_000_000),
];

export function worldsForLibraryTab(
  ownedWorlds: WorkspaceWorldRecord[],
  tab: "mine" | "shared",
): WorkspaceWorldRecord[] {
  if (tab === "mine") return ownedWorlds.map(resolveWorldDetails);
  const sharedById = new Map<string, WorkspaceWorldRecord>();
  for (const world of [...SHARED_WORKSPACE_WORLDS, ...ownedWorlds]) {
    if (world.sharedToWorkspace || SHARED_WORKSPACE_WORLDS.includes(world)) {
      sharedById.set(world.id, resolveWorldDetails(world));
    }
  }
  return [...sharedById.values()];
}

export function duplicateSharedWorldRecord(
  sharedWorld: WorkspaceWorldRecord,
  workspaceId: string,
  ownerName: string,
  id: string,
): WorkspaceWorldRecord {
  const source = resolveWorldDetails(sharedWorld);
  const now = new Date().toISOString();
  return {
    ...source,
    id,
    workspaceId,
    name: `${source.name} copy`,
    worldCode: codeFor(id),
    sharedToWorkspace: false,
    ownerName,
    syncStatus: "local",
    createdAt: now,
    updatedAt: now,
    revisions: source.revisions?.map((revision) => ({
      ...revision,
      savedBy: ownerName,
    })),
  };
}

export function computeWorkspaceWorldStorage(worlds: WorkspaceWorldRecord[]) {
  const localBytes = worlds.reduce(
    (sum, world) =>
      sum + (world.glbFileSize ?? world.metrics?.fileSizeBytes ?? 0),
    0,
  );
  const cloudBytes = worlds.reduce(
    (sum, world) =>
      sum +
      (world.syncStatus === "synced"
        ? (world.glbFileSize ?? world.metrics?.fileSizeBytes ?? 0)
        : 0),
    0,
  );
  return {
    localBytes,
    cloudBytes,
    cloudAllowanceBytes: CLOUD_ALLOWANCE_BYTES,
    cloudPercent: Math.min(100, (cloudBytes / CLOUD_ALLOWANCE_BYTES) * 100),
  };
}

export function formatWorldBytes(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${(bytes / 1024).toFixed(0)} KB`;
}

export function createWorldIdentity(
  id: string,
  name: string,
  metrics: WorldGlbMetrics,
  lane: WorldLane = "glb",
) {
  const now = new Date().toISOString();
  return {
    worldCode: codeFor(id),
    lane,
    weight:
      metrics.triangles > 2_000_000 || metrics.estimatedTextureMemoryMb > 2048
        ? ("heavy" as const)
        : metrics.triangles > 500_000 || metrics.estimatedTextureMemoryMb > 512
          ? ("medium" as const)
          : ("light" as const),
    syncStatus: "local" as const,
    metrics,
    revisions: [createDefaultWorldRevision(metrics.bboxM)],
    activeRevision: 1,
    createdAt: now,
    updatedAt: now,
    ownerName: "You",
    name,
  };
}

export function worldRevisionFor(
  world: WorkspaceWorldRecord,
  revision = world.activeRevision,
): WorldRevision {
  const resolved = resolveWorldDetails(world);
  return (
    resolved.revisions?.find((item) => item.revision === revision) ??
    resolved.revisions![0]
  );
}

export function appendWorldRevision(
  world: WorkspaceWorldRecord,
  params: WorldRevisionParams,
  summary = "World parameters updated",
  savedBy = "You",
): WorkspaceWorldRecord {
  const current = resolveWorldDetails(world);
  const nextNumber =
    Math.max(0, ...(current.revisions ?? []).map((item) => item.revision)) + 1;
  const revision: WorldRevision = {
    revision: nextNumber,
    savedAt: new Date().toISOString(),
    savedBy,
    summary,
    params,
  };
  return {
    ...current,
    revisions: [revision, ...(current.revisions ?? [])],
    activeRevision: nextNumber,
    location: params.geo
      ? `${params.geo.lat.toFixed(5)}, ${params.geo.lon.toFixed(5)}`
      : current.location,
    updatedAt: revision.savedAt,
  };
}

export function updateWorldSyncStatus(
  world: WorkspaceWorldRecord,
  syncStatus: NonNullable<WorkspaceWorldRecord["syncStatus"]>,
): WorkspaceWorldRecord {
  return {
    ...resolveWorldDetails(world),
    syncStatus,
    updatedAt: new Date().toISOString(),
  };
}

export function buildWorldFallbackSdfDownload(world: WorkspaceWorldRecord): {
  filename: string;
  blob: Blob;
} {
  const revision =
    world.revisions?.[0] ?? createDefaultWorldRevision(world.metrics?.bboxM);
  const sdf = generateGazeboSdfPackageFiles({
    worldCode: world.worldCode ?? world.id,
    name: world.name,
    glbFileName: world.glbFileName ?? "world.glb",
    revision,
  });
  return {
    filename: `${world.worldCode ?? "world"}.sdf`,
    blob: new Blob([sdf.modelSdf], { type: "application/sdf+xml" }),
  };
}
