import {
  sameSurfaceIdentity,
  type AvoidZone,
  type ExclusionSolidMesh,
  type SurfaceMeshIdentity,
} from "@/domain/mission-model";
import { clampExclusionFloor } from "@/features/design/drawing/drawing-altitude-utils.ts";
import type { ExclusionEditPlacementState } from "@/features/studio/exclusion-placement-state";
import {
  exclusionPlacementStatusFromDiagnostic,
  initialEditPlacementState,
} from "@/features/studio/exclusion-placement-state";
import type { SurfaceRayResult } from "@/domain/exclusion-surface-types";
import type { ExclusionPlacementRequest, ExclusionPlacementResult } from "@/shared/exclusion-placement-resolver";
import { placementInputKey } from "@/domain/mission-model";

type ResolveInput =
  | { ok: true; source: SurfaceMeshIdentity; mesh: ExclusionSolidMesh; bottomZ: number; topZ: number }
  | { ok: false; diagnostic: { code: string; message: string } };
type ResolveMerge =
  | { ok: true; zone: AvoidZone; resolved: { key: string; mesh: ExclusionSolidMesh; bottomZ: number; topZ: number } }
  | {
      ok: false;
      status: ExclusionEditPlacementState["status"];
      diagnostic: { code: string; message: string };
      zone: AvoidZone;
    };

export interface EditedAvoidRuler {
  valueM: number;
  readonly min?: number;
  points: { x: number; y: number }[];
  onChange: (floorM: number) => void;
}

export function syncExternalAvoidDraft(
  committed: AvoidZone | undefined,
  lastPreviewed: AvoidZone | null,
  setDraft: (zone: AvoidZone) => void,
  setPlacement: (state: ExclusionEditPlacementState) => void,
): AvoidZone | null {
  if (!committed || committed === lastPreviewed) return lastPreviewed;
  setDraft(committed);
  setPlacement(initialEditPlacementState(committed));
  return committed;
}

export function syncExternalAvoidById(
  avoids: readonly AvoidZone[],
  id: string,
  lastPreviewed: { current: AvoidZone | null },
  setDraft: (zone: AvoidZone) => void,
  setPlacement: (state: ExclusionEditPlacementState) => void,
) {
  const committed = avoids.find((zone) => zone.id === id);
  lastPreviewed.current = syncExternalAvoidDraft(committed, lastPreviewed.current, setDraft, setPlacement);
}

export function resolvingEditedPlacementState(
  mode: "surface" | "offset",
  minimumGapM: number,
  resolved: ExclusionEditPlacementState["resolved"] | undefined,
): ExclusionEditPlacementState {
  return { mode, minimumGapM, status: "resolving", resolved: resolved ?? null, diagnostic: null };
}

export function mergedEditedPlacementState(
  mode: "surface" | "offset",
  minimumGapM: number,
  merged: ResolveMerge,
): ExclusionEditPlacementState {
  return merged.ok
    ? { mode, minimumGapM, status: "ready", resolved: merged.resolved, diagnostic: null }
    : { mode, minimumGapM, status: merged.status, resolved: null, diagnostic: merged.diagnostic };
}

export async function queryEditedAvoidSurfaceAnchors(
  points: readonly { x: number; y: number }[],
  queryRay: (ray: {
    origin: { x: number; y: number; z: number };
    direction: { x: number; y: number; z: number };
  }) => Promise<SurfaceRayResult>,
  shape: AvoidZone["shape"] = "polygon",
) {
  const results = await Promise.all(
    points.map((point) =>
      queryRay({
        origin: { x: point.x, y: point.y, z: 5000 },
        direction: { x: 0, y: 0, z: -1 },
      }),
    ),
  );
  const validHits = results.flatMap((result) => (result.ok && result.hit ? [result.hit] : []));
  if (shape !== "cylinder") {
    const anchors = results.flatMap((result, index) =>
      result.ok && result.hit
        ? [{ ...result.hit, position: { x: points[index]!.x, y: points[index]!.y, z: result.hit.position.z } }]
        : [],
    );
    return anchors.length === points.length ? anchors : null;
  }
  let fallbackHit = validHits[0];
  if (validHits.length < points.length && points.length > 0) {
    const center = points.reduce(
      (sum, point) => ({ x: sum.x + point.x / points.length, y: sum.y + point.y / points.length }),
      { x: 0, y: 0 },
    );
    const centerResult = await queryRay({
      origin: { x: center.x, y: center.y, z: 5000 },
      direction: { x: 0, y: 0, z: -1 },
    });
    if (centerResult.ok && centerResult.hit) fallbackHit = centerResult.hit;
  }
  if (!fallbackHit) return null;
  return results.map((result, index) => {
    const hit = result.ok && result.hit ? result.hit : fallbackHit;
    return { ...hit, position: { x: points[index]!.x, y: points[index]!.y, z: hit.position.z } };
  });
}

export async function resolveEditedAvoidRequest(input: {
  zone: AvoidZone;
  mode: "surface" | "offset";
  minimumGapM: number;
  heightM: number;
  expectedSeq: number;
  getSeq: () => number;
  getLatest: () => AvoidZone | null;
  queryRay: (ray: {
    origin: { x: number; y: number; z: number };
    direction: { x: number; y: number; z: number };
  }) => Promise<SurfaceRayResult>;
  resolvePlacement: (request: ExclusionPlacementRequest) => Promise<ExclusionPlacementResult>;
  forceResnapSurface?: boolean;
  onFail: () => void;
  onResolved: (merged: ResolveMerge) => void;
}) {
  const { zone, mode, minimumGapM, heightM, expectedSeq, getSeq, getLatest } = input;
  let anchors = zone.placement!.anchors;
  if (
    mode === "surface" &&
    (input.forceResnapSurface === true ||
      zone.placement!.mode !== "surface" ||
      anchors.some((a) => a.primitiveId === "offset-ruler-floor"))
  ) {
    const snapped = await queryEditedAvoidSurfaceAnchors(zone.points, input.queryRay, zone.shape);
    if (getSeq() !== expectedSeq || getLatest()?.id !== zone.id) return;
    if (!snapped) return input.onFail();
    anchors = snapped;
  }
  if (getSeq() !== expectedSeq) return;
  const key = placementInputKey(
    { points: zone.points, heightM },
    { mode, minimumGapM, source: zone.placement!.source, anchors },
  );
  const requestKey = `${key}#${expectedSeq}`;
  const result = await input.resolvePlacement({ mode, minimumGapM, heightM, anchors, requestKey });
  const current = getLatest();
  if (getSeq() !== expectedSeq || result.requestKey !== requestKey || current?.id !== zone.id) return;
  input.onResolved(
    applyResolvedAvoidPlacement(current, zone.placement!.source, mode, minimumGapM, heightM, result, key, anchors),
  );
}

export function withEditedAvoidRuler<T extends object>(value: T, onChange: (ruler: EditedAvoidRuler | null) => void) {
  return { ...value, onEditedAvoidRulerChange: onChange };
}

export function editedAvoidRulerValue(zone: AvoidZone, resolvingOffset = false): number {
  return clampExclusionFloor(
    resolvingOffset
      ? (zone.baseAltM ?? zone.placement?.anchors[0]?.position.z ?? 0)
      : (zone.placement?.resolved?.bottomZ ?? zone.baseAltM ?? zone.placement?.anchors[0]?.position.z ?? 0),
  );
}

export function withEditedAvoidFloor(zone: AvoidZone, floorM: number): AvoidZone {
  const nextFloorM = clampExclusionFloor(floorM);
  return {
    ...zone,
    baseAltM: nextFloorM,
    placement: zone.placement
      ? {
          ...zone.placement,
          anchors: zone.placement.anchors.map((anchor) => ({
            ...anchor,
            position: { ...anchor.position, z: nextFloorM },
          })),
        }
      : undefined,
  };
}

export function clearAvoidPlacementResolved(zone: AvoidZone): AvoidZone {
  if (!zone.placement?.resolved) return zone;
  const { resolved: _resolved, ...recipe } = zone.placement;
  return { ...zone, placement: recipe };
}

export function beginEditedAvoidResolve(
  zone: AvoidZone,
  mode: "surface" | "offset",
  minimumGapM: number,
  heightM: number,
): { zone: AvoidZone; resolved: NonNullable<AvoidZone["placement"]>["resolved"] | null } {
  const retain = zone.placement?.mode === mode ? (zone.placement.resolved ?? null) : null;
  const next = {
    ...zone,
    heightM,
    placement: zone.placement ? { ...zone.placement, mode, minimumGapM, resolved: retain ?? undefined } : undefined,
  };
  return { zone: retain ? next : clearAvoidPlacementResolved(next), resolved: retain };
}

export function applyResolvedAvoidPlacement(
  currentDraft: AvoidZone,
  expectedSource: SurfaceMeshIdentity,
  mode: "surface" | "offset",
  minimumGapM: number,
  heightM: number,
  result: ResolveInput,
  resolvedKey: string,
  resolvedAnchors?: NonNullable<AvoidZone["placement"]>["anchors"],
): ResolveMerge {
  if (!result.ok) {
    return {
      ok: false,
      status: exclusionPlacementStatusFromDiagnostic(result.diagnostic.code),
      diagnostic: result.diagnostic,
      zone: clearAvoidPlacementResolved(currentDraft),
    };
  }
  if (!sameSurfaceIdentity(result.source, expectedSource)) {
    return {
      ok: false,
      status: "stale",
      diagnostic: { code: "STALE_WORLD", message: "Resolved geometry belongs to a different World revision." },
      zone: clearAvoidPlacementResolved(currentDraft),
    };
  }
  if (!currentDraft.placement) {
    return {
      ok: false,
      status: "error",
      diagnostic: { code: "UNSUPPORTED_PLACEMENT", message: "Placement recipe is no longer present." },
      zone: currentDraft,
    };
  }
  const resolved = { key: resolvedKey, mesh: result.mesh, bottomZ: result.bottomZ, topZ: result.topZ };
  return {
    ok: true,
    resolved,
    zone: {
      ...currentDraft,
      heightM,
      baseAltM: result.bottomZ,
      placement: {
        version: 1,
        mode,
        minimumGapM,
        source: expectedSource,
        anchors: resolvedAnchors ?? currentDraft.placement.anchors,
        resolved,
      },
    },
  };
}
