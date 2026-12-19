import { missionOrigin, type StudioMission } from "@/domain/mission-model";
import { worldTransformFromRevision } from "@/domain/world-management";
import type { WorkspaceWorldRecord } from "@/features/library/database/workspace-resources-store";
import { worldRevisionFor } from "@/features/library/database/world-management-store";
import { worldSpawnToMissionHome } from "@/shared/world-model-transform";

/** Return a mission whose Home is aligned with one saved World revision. */
export async function missionWithWorldHome(
  mission: StudioMission,
  world: WorkspaceWorldRecord,
  revisionNumber = world.activeRevision,
): Promise<StudioMission> {
  const revision = worldRevisionFor(world, revisionNumber);
  const Cesium = await import("cesium");
  const home = worldSpawnToMissionHome(
    Cesium,
    missionOrigin(mission),
    worldTransformFromRevision(revision.params),
    revision.params.spawnM,
  );
  return {
    ...mission,
    spawn: home.spawn,
    worldHome: {
      worldId: world.id,
      revision: revision.revision,
      groundElevationM: home.groundElevationM,
    },
  };
}
