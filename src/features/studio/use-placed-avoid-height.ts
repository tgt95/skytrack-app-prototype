import { useCallback, useRef } from "react";
import {
  placementInputKey,
  findTakeoffExclusionConflict,
  sameSurfaceIdentity,
  validateExclusionPlacementRecord,
  type AvoidZone,
  type ExclusionPlacementRecord,
  type StudioMission,
} from "@/domain/mission-model";
import type { ExclusionPlacementResolverHandle } from "./use-exclusion-placement-resolver";
import type { StudioCommandsModel } from "./use-mission-commands";
import type { StudioUiState } from "./use-studio-ui-state";

type Resolver = Pick<
  ExclusionPlacementResolverHandle,
  "isWorldActive" | "workerStatus" | "worldIdentity" | "resolvePlacement"
>;

export async function commitPlacedAvoidHeight({
  mission,
  resolver,
  commands,
  ui,
  id,
  heightM,
  isCurrent = () => true,
  getLatestMission = () => mission,
}: {
  mission: StudioMission;
  resolver: Resolver;
  commands: Pick<StudioCommandsModel, "updateMissionFromPanel">;
  ui: Pick<StudioUiState, "say" | "setSelection">;
  id: string;
  heightM: number;
  isCurrent?: () => boolean;
  getLatestMission?: () => StudioMission;
}): Promise<boolean> {
  const zone = mission.avoids.find((item) => item.id === id);
  if (!zone?.placement) return false;
  const placement = zone.placement;
  const nextHeight = Math.round(Math.max(1, Number.isFinite(heightM) ? heightM : 15) * 10) / 10;
  if (
    !resolver.isWorldActive ||
    resolver.workerStatus !== "ready" ||
    !resolver.worldIdentity ||
    !sameSurfaceIdentity(placement.source, resolver.worldIdentity)
  ) {
    ui.say("World surface is unavailable or has changed. Reload the World before changing Exclusion height.");
    return false;
  }
  const requestKey = `${placementInputKey({ points: zone.points, heightM: nextHeight }, placement)}#height-edit`;
  const result = await resolver.resolvePlacement({
    mode: placement.mode,
    minimumGapM: placement.minimumGapM,
    heightM: nextHeight,
    anchors: placement.anchors,
    requestKey,
  });
  if (!isCurrent()) return false;
  if (!result.ok) {
    ui.say(result.diagnostic.message);
    return false;
  }
  const latestMission = getLatestMission();
  const latestZone = latestMission.avoids.find((item) => item.id === id);
  if (
    !latestZone ||
    latestZone.points !== zone.points ||
    !latestZone.placement ||
    !sameSurfaceIdentity(latestZone.placement.source, placement.source) ||
    !resolver.worldIdentity ||
    !sameSurfaceIdentity(result.source, resolver.worldIdentity)
  ) {
    ui.say("Exclusion zone changed during height update. Try the drag again.");
    return false;
  }
  const updatedZone: AvoidZone = { ...latestZone, heightM: nextHeight };
  const baseResolvedPlacement: ExclusionPlacementRecord = {
    ...placement,
    source: result.source,
    resolved: { key: requestKey, mesh: result.mesh, bottomZ: result.bottomZ, topZ: result.topZ },
  };
  const recipeKey = placementInputKey(updatedZone, baseResolvedPlacement);
  const resolvedPlacement: ExclusionPlacementRecord = {
    ...baseResolvedPlacement,
    resolved: { ...baseResolvedPlacement.resolved!, key: recipeKey },
  };
  const validation = validateExclusionPlacementRecord(resolvedPlacement, updatedZone);
  if (!validation.ok) {
    ui.say(validation.diagnostic.message);
    return false;
  }
  const committedZone = { ...updatedZone, placement: validation.placement };
  if (findTakeoffExclusionConflict(latestMission, [committedZone])) {
    ui.say("Exclusion change would block a drone Take-off. Move Take-off or resize the zone.");
    return false;
  }
  commands.updateMissionFromPanel(
    { ...latestMission, avoids: latestMission.avoids.map((item) => (item.id === id ? committedZone : item)) },
    `Exclusion height updated to ${nextHeight.toFixed(1)} m.`,
  );
  ui.setSelection({ kind: "avoid", id });
  return true;
}

export async function commitPlacedAvoidBase({
  mission,
  resolver,
  commands,
  ui,
  id,
  bottomZ,
  isCurrent = () => true,
  getLatestMission = () => mission,
}: {
  mission: StudioMission;
  resolver: Resolver;
  commands: Pick<StudioCommandsModel, "updateMissionFromPanel">;
  ui: Pick<StudioUiState, "say" | "setSelection">;
  id: string;
  bottomZ: number;
  isCurrent?: () => boolean;
  getLatestMission?: () => StudioMission;
}): Promise<boolean> {
  const zone = mission.avoids.find((item) => item.id === id);
  const placement = zone?.placement;
  if (!zone || placement?.mode !== "offset" || !placement.resolved) return false;
  const nextBottomZ = Math.min(
    Math.round(
      Math.min(placement.resolved.topZ - 1, Number.isFinite(bottomZ) ? bottomZ : placement.resolved.bottomZ) * 10,
    ) / 10,
    Math.floor((placement.resolved.topZ - 1) * 10) / 10,
  );
  const nextHeightM = Math.max(1, Math.round((placement.resolved.topZ - nextBottomZ) * 10) / 10);
  if (
    !resolver.isWorldActive ||
    resolver.workerStatus !== "ready" ||
    !resolver.worldIdentity ||
    !sameSurfaceIdentity(placement.source, resolver.worldIdentity)
  ) {
    ui.say("World surface is unavailable or has changed. Reload the World before changing Exclusion base.");
    return false;
  }
  const anchors = placement.anchors.map((anchor) => ({ ...anchor, position: { ...anchor.position, z: nextBottomZ } }));
  const requestKey = `${placementInputKey({ points: zone.points, heightM: nextHeightM }, { ...placement, anchors, minimumGapM: 0 })}#base-edit`;
  const result = await resolver.resolvePlacement({
    mode: "offset",
    minimumGapM: 0,
    heightM: nextHeightM,
    anchors,
    requestKey,
  });
  if (!isCurrent()) return false;
  if (!result.ok) {
    ui.say(result.diagnostic.message);
    return false;
  }
  const latestMission = getLatestMission();
  const latestZone = latestMission.avoids.find((item) => item.id === id);
  if (
    !latestZone?.placement ||
    latestZone.points !== zone.points ||
    latestZone.placement.mode !== "offset" ||
    latestZone.heightM !== zone.heightM ||
    placementInputKey(latestZone, latestZone.placement) !== placementInputKey(zone, placement) ||
    !sameSurfaceIdentity(latestZone.placement.source, placement.source) ||
    !sameSurfaceIdentity(result.source, resolver.worldIdentity)
  ) {
    ui.say("Exclusion zone changed during base update. Try the drag again.");
    return false;
  }
  const updatedZone: AvoidZone = { ...latestZone, heightM: nextHeightM, baseAltM: result.bottomZ };
  const record: ExclusionPlacementRecord = {
    ...placement,
    anchors,
    minimumGapM: 0,
    source: result.source,
    resolved: { key: requestKey, mesh: result.mesh, bottomZ: result.bottomZ, topZ: result.topZ },
  };
  const recipeKey = placementInputKey(updatedZone, record);
  const validation = validateExclusionPlacementRecord(
    { ...record, resolved: { ...record.resolved!, key: recipeKey } },
    updatedZone,
  );
  if (!validation.ok) {
    ui.say(validation.diagnostic.message);
    return false;
  }
  const committedZone = { ...updatedZone, placement: validation.placement };
  if (findTakeoffExclusionConflict(latestMission, [committedZone])) {
    ui.say("Exclusion change would block a drone Take-off. Move Take-off or resize the zone.");
    return false;
  }
  commands.updateMissionFromPanel(
    { ...latestMission, avoids: latestMission.avoids.map((item) => (item.id === id ? committedZone : item)) },
    `Exclusion base updated to ${(committedZone.baseAltM ?? 0).toFixed(1)} m.`,
  );
  ui.setSelection({ kind: "avoid", id });
  return true;
}

export function usePlacedAvoidHeight({
  mission,
  resolver,
  commands,
  ui,
}: {
  mission: StudioMission;
  resolver: Resolver;
  commands: StudioCommandsModel;
  ui: StudioUiState;
}) {
  const missionRef = useRef(mission);
  missionRef.current = mission;
  const sequenceRef = useRef(0);
  const base = usePlacedAvoidBase({ mission, resolver, commands, ui });
  const height = useCallback(
    async (id: string, heightM: number, options?: { signal?: AbortSignal }) => {
      if (options?.signal?.aborted) return false;
      const latest = missionRef.current;
      const zone = latest.avoids.find((item) => item.id === id);
      if (!zone) return false;
      if (!zone.placement) {
        commands.onAvoidHeightChange(id, heightM);
        return true;
      }
      const sequence = ++sequenceRef.current;
      return commitPlacedAvoidHeight({
        mission: latest,
        resolver,
        commands,
        ui,
        id,
        heightM,
        isCurrent: () => sequenceRef.current === sequence && !options?.signal?.aborted,
        getLatestMission: () => missionRef.current,
      });
    },
    [commands, resolver, ui],
  );
  return Object.assign(height, { base });
}

export function usePlacedAvoidBase({
  mission,
  resolver,
  commands,
  ui,
}: {
  mission: StudioMission;
  resolver: Resolver;
  commands: StudioCommandsModel;
  ui: StudioUiState;
}) {
  const missionRef = useRef(mission);
  missionRef.current = mission;
  const sequenceRef = useRef(0);
  return useCallback(
    async (id: string, bottomZ: number, options?: { signal?: AbortSignal }) => {
      if (options?.signal?.aborted) return false;
      const latest = missionRef.current;
      if (!latest.avoids.some((item) => item.id === id)) return false;
      const sequence = ++sequenceRef.current;
      return commitPlacedAvoidBase({
        mission: latest,
        resolver,
        commands,
        ui,
        id,
        bottomZ,
        isCurrent: () => sequenceRef.current === sequence && !options?.signal?.aborted,
        getLatestMission: () => missionRef.current,
      });
    },
    [commands, resolver, ui],
  );
}
