/* modules/library/database/store.ts — local JSON-backed repository for the Mission Library.
   No backend in this prototype. How it works:
   - Seeds live in `src/features/library/database/seeds/*.json` — edit them directly to change the
     demo data. They are bundled at build time.
   - Every mutation is auto-persisted to `localStorage` (JSON, same shape),
     so edits/starred/created items survive reloads.
   - "Export JSON" downloads the current state; copy it back into the seed
     files to promote runtime edits into seeds.
   - Clear the `skytrack-library-db-v1` localStorage key (or wipe site data)
     to fall back to seeds. */

import { ensureSeededMission } from "./ensure-seeded-mission";
import { BITEXCO_SAMPLE_MISSION_ID, SATORINI_SAMPLE_MISSION_ID } from "./sample-mission-ids";
export { BITEXCO_SAMPLE_MISSION_ID, SATORINI_SAMPLE_MISSION_ID } from "./sample-mission-ids";
import {
  alignSatoriniSeedMission,
  ensureLeevilleMission,
  seedProjects,
} from "@/features/library/database/seeds/library-seeds";
import templatesSeed from "./seeds/templates.json";
import { getWorkspace } from "@/features/library/workspace/workspace-data.ts";
import { STORAGE_KEYS, STORAGE_VERSIONS } from "@/shared/storage-keys";
import type { MissionBasemapStyle } from "@/shared/map-tiles";
import type { GeoOrigin, MissionMapSceneLayer, MissionTerrainLayer } from "@/domain/mission-model";
import { isValidWorld2DOrigin } from "@/domain/world-2d-setup";
import { isMissionMapSceneLayer, isMissionTerrainLayer } from "./mission-layer-validation";

export interface LibMission {
  id: string;
  name: string;
  updatedAt: string | null;
  starred: boolean;
  shared: boolean;
  viewOnly: boolean;
  sharedWith?: string[];
  sharedRoles?: Record<string, SharedMissionRole>;
  world?: string;
  worldType?: "2D" | "3D";
  worldId?: string;
  /** New wizard missions with a selected 3D World need their first Home sync. */
  worldHomePending?: boolean;
  vehicle?: string;
  droneId?: string;
  /** Saved with the mission so reopening restores its map presentation. */
  basemapStyle?: MissionBasemapStyle;
  /** Canonical Studio mission snapshot saved locally by the Design Save action. */
  missionData?: string;
  /** Imported elevation grid used to shape the globe in its coverage area. */
  terrainLayer?: MissionTerrainLayer;
  /** Optional canonical World 2D origin used when restoring legacy snapshots. */
  origin?: GeoOrigin;
  coverageTerrainId?: string;
  mapSceneLayer?: MissionMapSceneLayer;
}

export type SharedMissionRole = "view-only" | "editor";

export interface LibProject {
  id: string;
  name: string;
  workspaceId?: string;
  starred?: boolean;
  missions: LibMission[];
}

export interface LibTemplate {
  id: string;
  title: string;
  desc: string;
  byline: string;
  thumbnail: string;
  details?: LibTemplateDetails;
}

export interface LibTemplateDetails {
  cloneCount: number;
  world: string;
  vehicle: string;
  payload: string;
  waypointCount: number;
  lastUpdated: string;
  author: string;
  versionUpdateSummary: string;
  highlights: string[];
  missionParameters: Array<{ label: string; value: string }>;
  criticalNotes: string[];
}

export const DB_KEY = STORAGE_KEYS.libraryDatabase;
export const DB_VERSION = STORAGE_VERSIONS.libraryDatabase;
const SAMPLE_SHARED_USERS = ["alex.chen@example.com", "sam.rivera@example.com"];

interface DatabaseShape {
  version: number;
  projects: LibProject[];
}

type LegacyLibMission = Omit<LibMission, "updatedAt"> & { editedAgo: string };
type LegacyLibProject = Omit<LibProject, "missions"> & {
  missions: LegacyLibMission[];
};

interface LegacyDatabaseShape {
  version: 1;
  projects: LegacyLibProject[];
}

function isMissionFields(value: unknown): value is Record<string, unknown> {
  if (!isRecord(value)) return false;
  const m = value;
  return (
    typeof m.id === "string" &&
    typeof m.name === "string" &&
    typeof m.starred === "boolean" &&
    typeof m.shared === "boolean" &&
    typeof m.viewOnly === "boolean" &&
    (m.sharedWith === undefined ||
      (Array.isArray(m.sharedWith) && m.sharedWith.every((email) => typeof email === "string"))) &&
    (m.sharedRoles === undefined ||
      (isRecord(m.sharedRoles) &&
        Object.values(m.sharedRoles).every((role) => role === "view-only" || role === "editor"))) &&
    (m.world === undefined || typeof m.world === "string") &&
    (m.worldType === undefined || m.worldType === "2D" || m.worldType === "3D") &&
    (m.worldHomePending === undefined || typeof m.worldHomePending === "boolean") &&
    (m.vehicle === undefined || typeof m.vehicle === "string") &&
    (m.droneId === undefined || (typeof m.droneId === "string" && m.droneId.length <= 128)) &&
    (m.worldId === undefined || (typeof m.worldId === "string" && m.worldId.length <= 128)) &&
    (m.basemapStyle === undefined ||
      (typeof m.basemapStyle === "string" &&
        ["satellite", "openstreetmap", "basic", "light", "dark", "daybreak", "overcast"].includes(m.basemapStyle))) &&
    (m.missionData === undefined || typeof m.missionData === "string") &&
    (m.coverageTerrainId === undefined ||
      (typeof m.coverageTerrainId === "string" && m.coverageTerrainId.startsWith("gedtm30-"))) &&
    (m.terrainLayer === undefined || isMissionTerrainLayer(m.terrainLayer)) &&
    (m.mapSceneLayer === undefined || isMissionMapSceneLayer(m.mapSceneLayer))
  );
}

function isValidTimestamp(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

function isMission(value: unknown): value is LibMission {
  return isMissionFields(value) && (value.updatedAt === null || isValidTimestamp(value.updatedAt));
}

function isLegacyMission(value: unknown): value is LegacyLibMission {
  return isMissionFields(value) && typeof value.editedAgo === "string";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isProject(value: unknown): value is LibProject {
  const p = value as Partial<LibProject>;
  return (
    typeof p === "object" &&
    p !== null &&
    typeof p.id === "string" &&
    typeof p.name === "string" &&
    (p.workspaceId === undefined || typeof p.workspaceId === "string") &&
    (p.starred === undefined || typeof p.starred === "boolean") &&
    Array.isArray(p.missions) &&
    p.missions.every(isMission)
  );
}

function isDatabase(value: unknown): value is DatabaseShape {
  return (
    isRecord(value) && value.version === DB_VERSION && Array.isArray(value.projects) && value.projects.every(isProject)
  );
}

function isLegacyProject(value: unknown): value is LegacyLibProject {
  const project = value as Partial<LegacyLibProject>;
  return (
    typeof project === "object" &&
    project !== null &&
    typeof project.id === "string" &&
    typeof project.name === "string" &&
    (project.workspaceId === undefined || typeof project.workspaceId === "string") &&
    Array.isArray(project.missions) &&
    project.missions.every(isLegacyMission)
  );
}

function isLegacyDatabase(value: unknown): value is LegacyDatabaseShape {
  return (
    isRecord(value) && value.version === 1 && Array.isArray(value.projects) && value.projects.every(isLegacyProject)
  );
}

function migrateLegacyProjects(projects: LegacyLibProject[]): LibProject[] {
  return projects.map((project) => ({
    ...project,
    missions: project.missions.map((legacyMission) => {
      const { editedAgo, ...mission } = legacyMission;
      void editedAgo;
      return { ...mission, updatedAt: null };
    }),
  }));
}

function parseSnapshotMetadata(raw: string | undefined): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw) as unknown;
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function normalizeProjects(projects: LibProject[]): LibProject[] {
  const seededMissionById = new Map(
    seedProjects(isProject).flatMap((project) => project.missions.map((mission) => [mission.id, mission] as const)),
  );
  return projects.map((project) => ({
    ...project,
    workspaceId: getWorkspace(project.workspaceId).id,
    missions: project.missions.map((mission) => {
      const seeded = seededMissionById.get(mission.id);
      const snapshot = parseSnapshotMetadata(mission.missionData);
      const snapshotWorldType =
        snapshot?.worldType === "2D" || snapshot?.worldType === "3D" ? snapshot.worldType : undefined;
      const snapshotWorld = typeof snapshot?.world === "string" ? snapshot.world : undefined;
      const snapshotWorldId = typeof snapshot?.worldId === "string" ? snapshot.worldId : undefined;
      const snapshotVehicle = typeof snapshot?.vehicle === "string" ? snapshot.vehicle : undefined;
      const snapshotDroneId = typeof snapshot?.droneId === "string" ? snapshot.droneId : undefined;
      const snapshotFleet = Array.isArray(snapshot?.drones) ? snapshot.drones : null;
      const snapshotPrimary = snapshotFleet?.[0];
      const primaryName =
        snapshotPrimary &&
        typeof snapshotPrimary === "object" &&
        typeof (snapshotPrimary as Record<string, unknown>).name === "string"
          ? ((snapshotPrimary as Record<string, unknown>).name as string)
          : undefined;
      const primaryProfileId =
        snapshotPrimary &&
        typeof snapshotPrimary === "object" &&
        typeof (snapshotPrimary as Record<string, unknown>).profileId === "string"
          ? ((snapshotPrimary as Record<string, unknown>).profileId as string)
          : undefined;
      const sharedWith = (mission.sharedWith ?? (seeded ? SAMPLE_SHARED_USERS : [])).reduce<string[]>(
        (emails, email) => {
          const normalized = email.trim().toLocaleLowerCase();
          if (normalized && !emails.some((current) => current.toLocaleLowerCase() === normalized))
            emails.push(email.trim());
          return emails;
        },
        [],
      );
      const sharedRoles = sharedWith.reduce<Record<string, SharedMissionRole>>((roles, email) => {
        const normalizedEmail = email.toLocaleLowerCase();
        roles[normalizedEmail] = mission.sharedRoles?.[normalizedEmail] === "editor" ? "editor" : "view-only";
        return roles;
      }, {});
      const cleanMission = { ...mission } as LibMission & {
        editedAgo?: string;
      };
      delete cleanMission.editedAgo;
      if (cleanMission.origin !== undefined && !isValidWorld2DOrigin(cleanMission.origin)) delete cleanMission.origin;
      return {
        ...cleanMission,
        updatedAt: isValidTimestamp(mission.updatedAt) ? mission.updatedAt : null,
        shared: mission.sharedWith === undefined ? mission.shared || sharedWith.length > 0 : sharedWith.length > 0,
        sharedWith,
        sharedRoles,
        worldType: mission.worldType ?? snapshotWorldType ?? seeded?.worldType,
        world: mission.world ?? snapshotWorld ?? seeded?.world,
        worldId: mission.worldId ?? snapshotWorldId,
        vehicle: primaryName ?? mission.vehicle ?? snapshotVehicle ?? seeded?.vehicle,
        droneId: snapshotFleet ? primaryProfileId : (mission.droneId ?? snapshotDroneId),
      };
    }),
  }));
}

export function seedTemplates(): LibTemplate[] {
  return Array.isArray(templatesSeed) ? (templatesSeed as LibTemplate[]) : [];
}

/** Load persisted state, falling back to the JSON seeds. Never throws. */
export function loadProjects(): LibProject[] {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw) as unknown;
      if (isDatabase(parsed) || isLegacyDatabase(parsed)) {
        const migrated = isLegacyDatabase(parsed);
        const sourceProjects = migrated ? migrateLegacyProjects(parsed.projects) : parsed.projects;
        const hydratedProjects = alignSatoriniSeedMission(
          ensureLeevilleMission(
            ensureSeededMission(
              ensureSeededMission(
                ensureSeededMission(normalizeProjects(sourceProjects), seedProjects(isProject), "m-local-mww4lv4v-101"),
                seedProjects(isProject),
                SATORINI_SAMPLE_MISSION_ID,
              ),
              seedProjects(isProject),
              BITEXCO_SAMPLE_MISSION_ID,
            ),
            isProject,
          ),
          findMissionRecord,
          isRecord,
        );
        if (migrated) saveProjects(hydratedProjects);
        return hydratedProjects;
      }
    }
  } catch {
    /* storage unavailable or corrupt: fall through to seeds */
  }
  return normalizeProjects(seedProjects(isProject));
}

/** Find the owning project and mission for a stable Library mission ID. */
export function findMissionRecord(
  projects: LibProject[],
  missionId: string,
): { project: LibProject; mission: LibMission } | null {
  for (const project of projects) {
    const mission = project.missions.find((item) => item.id === missionId);
    if (mission) return { project, mission };
  }
  return null;
}

/** Persist the current state. Returns false if browser storage is unavailable. */
export function saveProjects(projects: LibProject[]): boolean {
  try {
    const shape: DatabaseShape = {
      version: DB_VERSION,
      projects: normalizeProjects(projects),
    };
    localStorage.setItem(DB_KEY, JSON.stringify(shape));
    return true;
  } catch {
    return false;
  }
}

/** Save a complete Studio snapshot into the matching local Library record. */
export function saveMissionSnapshot(
  missionId: string,
  missionData: string,
  metadata: Pick<LibMission, "name" | "world" | "worldType" | "worldId" | "vehicle" | "droneId" | "basemapStyle"> & {
    /** When provided, updates persisted 2D world layers (use undefined values to explicitly clear). */
    world2DLayers?: {
      coverageTerrainId?: string;
      terrainLayer?: MissionTerrainLayer;
      mapSceneLayer?: MissionMapSceneLayer;
    };
  },
): boolean {
  const { world2DLayers, ...baseMetadata } = metadata;
  const projects = loadProjects();
  let found = false;
  const next = projects.map((project) => ({
    ...project,
    missions: project.missions.map((mission) => {
      if (mission.id !== missionId) return mission;
      found = true;
      const snapshot = parseSnapshotMetadata(missionData);
      const savedOrigin =
        snapshot?.worldType === "2D" && isValidWorld2DOrigin(snapshot.origin) ? snapshot.origin : null;
      return {
        ...mission,
        ...baseMetadata,
        ...(world2DLayers
          ? {
              ...(world2DLayers.coverageTerrainId !== undefined
                ? { coverageTerrainId: world2DLayers.coverageTerrainId }
                : { coverageTerrainId: undefined }),
              ...(world2DLayers.terrainLayer
                ? { terrainLayer: world2DLayers.terrainLayer }
                : { terrainLayer: undefined }),
              ...(world2DLayers.mapSceneLayer
                ? { mapSceneLayer: world2DLayers.mapSceneLayer }
                : { mapSceneLayer: undefined }),
            }
          : {}),
        ...(savedOrigin ? { origin: savedOrigin } : {}),
        worldHomePending: undefined,
        missionData,
        updatedAt: new Date().toISOString(),
      };
    }),
  }));
  return found && saveProjects(next);
}

/** Keep a cloned snapshot's internal identity aligned with its new Library ID. */
export function cloneMissionSnapshotIdentity(
  missionData: string | undefined,
  missionId: string,
  name: string,
): string | undefined {
  if (!missionData) return undefined;
  try {
    const parsed: unknown = JSON.parse(missionData) as unknown;
    if (!isRecord(parsed)) return undefined;
    const mission = parsed;
    return JSON.stringify({ ...mission, id: missionId, name });
  } catch {
    return undefined;
  }
}

/** Forget persisted state so seeds load again. Never throws. */
export function clearProjects(): void {
  try {
    localStorage.removeItem(DB_KEY);
  } catch {
    /* ignore */
  }
}

/** Download the current state as JSON (promote into seeds by hand). */
export function exportProjects(projects: LibProject[]): void {
  const shape: DatabaseShape & { exportedAt: string } = {
    version: DB_VERSION,
    projects,
    exportedAt: new Date().toISOString(),
  };
  const blob = new Blob([JSON.stringify(shape, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "skytrack-library.json";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
