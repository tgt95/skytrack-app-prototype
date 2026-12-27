import type { AvoidZone } from "@/domain/mission-model";
import type { ExclusionEditPlacementState } from "@/features/studio/exclusion-placement-state";
import { withEditedAvoidFloor } from "./exclusion-edit-ruler";

export function resolveEditedAvoidFloorChange(
  latestRef: { current: AvoidZone | null },
  placementRef: { current: ExclusionEditPlacementState | null },
  floorM: number,
  resolve: (zone: AvoidZone, mode: "surface" | "offset", minimumGapM: number, heightM: number) => void,
) {
  const latest = latestRef.current;
  const placement = placementRef.current;
  if (!latest || placement?.mode !== "offset") return;
  resolve(withEditedAvoidFloor(latest, floorM), "offset", placement.minimumGapM, latest.heightM ?? 15);
}

export function editedAvoidStatusMessage(placement: ExclusionEditPlacementState) {
  if (placement.status === "resolving") return "Resolving updated placement volume...";
  return (
    placement.diagnostic?.message ??
    (placement.mode === null ? "Legacy zone. Choose a placement mode to switch to 3D surface placement." : null)
  );
}
