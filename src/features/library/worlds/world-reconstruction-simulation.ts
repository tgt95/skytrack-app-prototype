import { resolveWorldDetails } from "@/features/library/database/world-management-store";
import type { WorkspaceWorldRecord } from "@/features/library/database/workspace-resources-store";

export function isWorldReconstructionLocked(world: WorkspaceWorldRecord): boolean {
  const jobStatus = world.reconstructionJob?.status;
  return jobStatus === "running" || jobStatus === "failed";
}

export function advanceWorldReconstruction(world: WorkspaceWorldRecord, failScenario: boolean): WorkspaceWorldRecord {
  const job = world.reconstructionJob;
  if (!job || job.status !== "running") return world;

  const next = Math.min(100, (job.overallProgress ?? 0) + 10);
  const active = Math.min(4, Math.floor(next / 20));
  const failed = failScenario && next >= 60;
  const status = failed ? ("failed" as const) : next >= 100 ? ("ready" as const) : ("running" as const);
  const stages = job.stages.map((stage, index) => ({
    ...stage,
    progress: index < active ? 100 : index === active ? (next % 20) * 5 : 0,
    status:
      failed && index === active
        ? ("failed" as const)
        : index < active
          ? ("complete" as const)
          : index === active
            ? ("running" as const)
            : ("pending" as const),
  }));

  const updated = resolveWorldDetails({
    ...world,
    status: status === "ready" ? "Registered" : "Draft",
    syncStatus: status === "ready" ? "local" : world.syncStatus,
    worldCode: status === "ready" ? world.worldCode : undefined,
    metrics: status === "ready" ? world.metrics : undefined,
    revisions: status === "ready" ? world.revisions : undefined,
    activeRevision: status === "ready" ? 1 : undefined,
    reconstructionJob: {
      ...job,
      status,
      overallProgress: next,
      stageLabel: failed
        ? "Reconstruction failed"
        : next >= 100
          ? "World ready"
          : (job.stages[active]?.label ?? "Packaging World"),
      etaLabel: next >= 100 || failed ? "Complete" : "~2 min left",
      stages,
      errorMessage: failed ? "Could not align source captures. Check capture overlap and try again." : undefined,
    },
    updatedAt: new Date().toISOString(),
  });

  if (status === "ready") {
    updated.worldCode = world.worldCode || `wld_${world.id.slice(-6).toUpperCase()}`;
    updated.revisions = updated.revisions?.length
      ? updated.revisions
      : [
          {
            revision: 1,
            savedAt: new Date().toISOString(),
            savedBy: "You",
            summary: "Initial reconstruction",
            params: {
              groundOffsetZ: 0,
              groundTiltDeg: 0,
              spawnM: { x: 0, y: 0, z: 0 },
              spawnHasCollision: false,
              scale: 1,
              bboxM: { x: 1, y: 1, z: 1 },
              flatGroundCollisionOnly: false,
            },
          },
        ];
  }

  return updated;
}

export function retryWorldReconstruction(world: WorkspaceWorldRecord): WorkspaceWorldRecord {
  const job = world.reconstructionJob;
  if (!job) return world;

  return {
    ...world,
    status: "Draft",
    syncStatus: "syncing",
    reconstructionJob: {
      ...job,
      status: "running",
      overallProgress: 0,
      stageLabel: job.stages[0]?.label ?? "Preparing captures",
      etaLabel: "~8 min left",
      errorMessage: undefined,
      retryCount: (job.retryCount ?? 0) + 1,
      stages: job.stages.map((stage, index) => ({
        ...stage,
        progress: 0,
        status: index === 0 ? ("running" as const) : ("pending" as const),
      })),
    },
    updatedAt: new Date().toISOString(),
  };
}

export function cancelWorldReconstruction(world: WorkspaceWorldRecord): WorkspaceWorldRecord {
  const job = world.reconstructionJob;
  if (!job) return world;

  return {
    ...world,
    status: "Draft",
    reconstructionJob: {
      ...job,
      status: "failed",
      stageLabel: "Reconstruction cancelled",
      etaLabel: "Complete",
      errorMessage: "Reconstruction cancelled.",
    },
    updatedAt: new Date().toISOString(),
  };
}
