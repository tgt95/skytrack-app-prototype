export type WorldLane = "glb" | "video" | "images" | "bundled";
export type WorldWeight = "light" | "medium" | "heavy";
export type WorldSyncStatus = "local" | "syncing" | "synced" | "failed";
export type WorldGeoOrigin = { lat: number; lon: number; altM: number; northDeg: number };
export type WorldVec3 = { x: number; y: number; z: number };
export type WorldGroundCandidate = {
  id: string;
  label: string;
  pointCount: number;
  quality: "clean" | "partial" | "ambiguous";
  normalYUp: WorldVec3;
  offsetZ: number;
};
export type WorldRevisionParams = {
  groundOffsetX?: number;
  groundOffsetY?: number;
  groundOffsetZ: number;
  groundRollDeg?: number;
  groundTiltDeg: number;
  groundYawDeg?: number;
  selectedCandidateId?: string;
  spawnM: WorldVec3;
  spawnHasCollision: boolean;
  scale: number;
  scalePointsM?: WorldVec3[];
  scaleRealDistanceM?: number;
  bboxM: WorldVec3;
  geo?: WorldGeoOrigin;
  flatGroundCollisionOnly: boolean;
};
export type WorldRevision = {
  revision: number;
  savedAt: string;
  savedBy: string;
  summary: string;
  params: WorldRevisionParams;
};
export function worldTransformFromRevision(
  params: Pick<WorldRevisionParams, "groundOffsetZ" | "groundTiltDeg" | "scale" | "geo"> &
    Partial<Pick<WorldRevisionParams, "groundOffsetX" | "groundOffsetY" | "groundRollDeg" | "groundYawDeg">>,
) {
  return {
    groundOffsetX: params.groundOffsetX ?? 0,
    groundOffsetY: params.groundOffsetY ?? 0,
    groundOffsetZ: params.groundOffsetZ,
    groundRollDeg: params.groundRollDeg ?? 0,
    groundTiltDeg: params.groundTiltDeg,
    groundYawDeg: params.groundYawDeg ?? 0,
    scale: params.scale,
    northDeg: params.geo?.northDeg ?? 0,
  };
}
export type WorldGlbMetrics = {
  fileSizeBytes: number;
  gltfVersion: number;
  generator: string;
  triangles: number;
  vertices: number;
  meshes: number;
  materials: number;
  textures: number;
  maxTextureWidth: number;
  maxTextureHeight: number;
  estimatedTextureMemoryMb: number;
  nodes: number;
  collisionTriangles: number;
  bboxM: WorldVec3;
  animationCount: number;
  cameraCount: number;
  lightCount: number;
  hasEmbeddedScripts: boolean;
  decoderExtensions: string[];
  emptyPrimitiveCount: number;
};
export type WorldChecklistStatus = "pass" | "low" | "medium" | "blocker";
export type WorldChecklistGroup = {
  id: string;
  label: string;
  status: WorldChecklistStatus;
  detail: string;
};
export type WorldUploadBlocker = "animations" | "cameras" | "lights" | "embedded-scripts";
export type WorldReconstructionStageStatus = "complete" | "running" | "pending" | "failed";
export type WorldReconstructionJob = {
  jobId: string;
  sourceType: "video" | "images";
  fileName: string;
  fileSizeBytes: number;
  durationLabel?: string;
  frameCount?: number;
  status: "running" | "failed" | "ready";
  overallProgress: number;
  stageLabel: string;
  etaLabel: string;
  stages: { id: string; label: string; progress: number; status: WorldReconstructionStageStatus }[];
  errorMessage?: string;
  retryCount?: number;
  endless?: boolean;
};
export type WorldReportUsage = { id: string; title: string; revision: number };

export function classifyWorldWeight(triangles: number, estimatedTextureMemoryMb: number): WorldWeight {
  if (triangles <= 500_000 && estimatedTextureMemoryMb <= 512) return "light";
  if (triangles <= 2_000_000 && estimatedTextureMemoryMb <= 2_048) return "medium";
  return "heavy";
}

export function evaluateWorldChecklist(metrics: WorldGlbMetrics): {
  groups: WorldChecklistGroup[];
  blockers: WorldUploadBlocker[];
  passCount: number;
  totalCount: number;
} {
  const blockers: WorldUploadBlocker[] = [];
  if (metrics.animationCount > 0) blockers.push("animations");
  if (metrics.cameraCount > 0) blockers.push("cameras");
  if (metrics.lightCount > 0) blockers.push("lights");
  if (metrics.hasEmbeddedScripts) blockers.push("embedded-scripts");
  const groups: WorldChecklistGroup[] = [
    {
      id: "geometry",
      label: "Geometry",
      status: metrics.triangles > 0 ? "pass" : "blocker",
      detail: `${metrics.triangles.toLocaleString("en-US")} triangles`,
    },
    {
      id: "weight",
      label: "Model weight",
      status: classifyWorldWeight(metrics.triangles, metrics.estimatedTextureMemoryMb) === "heavy" ? "medium" : "pass",
      detail: `${metrics.estimatedTextureMemoryMb} MB estimated textures`,
    },
    {
      id: "primitives",
      label: "Primitives",
      status: metrics.emptyPrimitiveCount > 0 ? "low" : "pass",
      detail: `${metrics.emptyPrimitiveCount} empty primitives`,
    },
    ...blockers.map((id) => ({
      id,
      label: id === "embedded-scripts" ? "Embedded scripts" : id.charAt(0).toUpperCase() + id.slice(1),
      status: "blocker" as const,
      detail:
        id === "embedded-scripts"
          ? "Embedded script metadata detected"
          : `${metrics[id === "animations" ? "animationCount" : id === "cameras" ? "cameraCount" : "lightCount"]} detected`,
    })),
  ];
  return {
    groups,
    blockers,
    passCount: groups.filter((group) => group.status === "pass").length,
    totalCount: groups.length,
  };
}

function finite(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function normalizeVec3(value: WorldVec3 | undefined, fallback: WorldVec3): WorldVec3 {
  return {
    x: finite(value?.x ?? NaN, fallback.x),
    y: finite(value?.y ?? NaN, fallback.y),
    z: finite(value?.z ?? NaN, fallback.z),
  };
}

export function normalizeWorldRevisionParams(
  params: Partial<WorldRevisionParams> | undefined,
  bboxM: WorldVec3 = { x: 1, y: 1, z: 1 },
): WorldRevisionParams {
  const base = { x: 0, y: 0, z: 0 };
  const normalized: WorldRevisionParams = {
    groundOffsetX: finite(params?.groundOffsetX ?? NaN, 0),
    groundOffsetY: finite(params?.groundOffsetY ?? NaN, 0),
    groundOffsetZ: finite(params?.groundOffsetZ ?? NaN, 0),
    groundRollDeg: finite(params?.groundRollDeg ?? NaN, 0),
    groundTiltDeg: finite(params?.groundTiltDeg ?? NaN, 0),
    groundYawDeg: finite(params?.groundYawDeg ?? NaN, 0),
    spawnM: normalizeVec3(params?.spawnM, base),
    spawnHasCollision: params?.spawnHasCollision === true,
    scale: Math.max(0.000001, finite(params?.scale ?? NaN, 1)),
    scalePointsM: Array.isArray(params?.scalePointsM)
      ? params.scalePointsM.slice(0, 2).map((point) => normalizeVec3(point, base))
      : undefined,
    scaleRealDistanceM: finite(params?.scaleRealDistanceM ?? NaN, 15.2),
    bboxM: normalizeVec3(params?.bboxM, bboxM),
    flatGroundCollisionOnly: params?.flatGroundCollisionOnly === true,
  };
  if (typeof params?.selectedCandidateId === "string") normalized.selectedCandidateId = params.selectedCandidateId;
  if (params?.geo && [params.geo.lat, params.geo.lon, params.geo.altM, params.geo.northDeg].every(Number.isFinite))
    normalized.geo = { ...params.geo };
  return normalized;
}

export function createDefaultWorldRevision(
  bboxM: WorldVec3 = { x: 1, y: 1, z: 1 },
  savedBy = "Local user",
): WorldRevision {
  return {
    revision: 1,
    savedAt: new Date(0).toISOString(),
    savedBy,
    summary: "Initial revision",
    params: normalizeWorldRevisionParams({ bboxM }, bboxM),
  };
}

export function computeScaleFromTwoPoints(
  pointA: WorldVec3,
  pointB: WorldVec3,
  realDistanceM: number,
): { measuredM: number; factor: number } {
  const measuredM = Math.hypot(pointB.x - pointA.x, pointB.y - pointA.y, pointB.z - pointA.z);
  return {
    measuredM,
    factor: measuredM > 0 && Number.isFinite(realDistanceM) && realDistanceM > 0 ? realDistanceM / measuredM : 1,
  };
}

export function applyUniformScaleToBbox(bboxM: WorldVec3, factor: number): WorldVec3 {
  const safeFactor = Number.isFinite(factor) && factor >= 0 ? factor : 1;
  return { x: bboxM.x * safeFactor, y: bboxM.y * safeFactor, z: bboxM.z * safeFactor };
}

export type WorldEditorHistoryState<T = WorldRevisionParams> = { past: T[]; present: T; future: T[] };
export function createWorldEditorHistory<T>(initial: T): WorldEditorHistoryState<T> {
  return { past: [], present: initial, future: [] };
}
export function applyWorldEditorEdit<T>(state: WorldEditorHistoryState<T>, next: T): WorldEditorHistoryState<T> {
  if (JSON.stringify(state.present) === JSON.stringify(next)) return state;
  return { past: [...state.past, state.present], present: next, future: [] };
}
export function undoWorldEditorEdit<T>(state: WorldEditorHistoryState<T>): WorldEditorHistoryState<T> {
  if (!state.past.length) return state;
  const present = state.past.slice(-1).reduce((_, value) => value, state.present);
  return {
    past: state.past.slice(0, -1),
    present,
    future: [state.present, ...state.future],
  };
}
export function redoWorldEditorEdit<T>(state: WorldEditorHistoryState<T>): WorldEditorHistoryState<T> {
  if (!state.future.length) return state;
  const present = state.future.slice(0, 1).reduce((_, value) => value, state.present);
  return { past: [...state.past, state.present], present, future: state.future.slice(1) };
}
export function canUndoWorldEditor(state: WorldEditorHistoryState): boolean {
  return state.past.length > 0;
}
export function canRedoWorldEditor(state: WorldEditorHistoryState): boolean {
  return state.future.length > 0;
}

function xmlEscape(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[character]!,
  );
}
export function generateGazeboSdfPackageFiles(options: {
  worldCode: string;
  name: string;
  glbFileName: string;
  revision: WorldRevision;
}): { modelConfig: string; modelSdf: string } {
  const name = xmlEscape(options.name);
  const modelUri = `model://${xmlEscape(options.worldCode)}/${xmlEscape(options.glbFileName)}`;
  const { bboxM, spawnM, scale } = options.revision.params;
  const modelSdf = `<?xml version="1.0"?>\n<sdf version="1.9">\n  <model name="${name}">\n    <static>true</static>\n    <pose>${spawnM.x} ${spawnM.y} ${spawnM.z} 0 0 0</pose>\n    <link name="world">\n      <visual name="visual">\n        <geometry><mesh><uri>${modelUri}</uri><scale>${scale} ${scale} ${scale}</scale></mesh></geometry>\n      </visual>\n      <collision name="collision">\n        <geometry><box><size>${bboxM.x * scale} ${bboxM.y * scale} ${bboxM.z * scale}</size></box></geometry>\n      </collision>\n    </link>\n  </model>\n</sdf>\n`;
  const modelConfig = `<?xml version="1.0"?>\n<model>\n  <name>${name}</name>\n  <version>1.0</version>\n  <sdf version="1.9">model.sdf</sdf>\n  <author><name>${xmlEscape(options.revision.savedBy)}</name><email></email></author>\n  <description>${xmlEscape(options.revision.summary)}</description>\n</model>\n`;
  return { modelConfig, modelSdf };
}
