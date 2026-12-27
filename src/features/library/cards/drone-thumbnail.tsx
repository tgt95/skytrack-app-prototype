import { DEFAULT_DRONE_GEOMETRY, type DroneGeometry } from "@/domain/drone-geometry";
import { resolveDroneProfileThumbnail } from "@/features/library/database/bundled-drone-assets";
import type { WorkspaceDroneProfile } from "@/features/library/database/drone-store";
import { DroneArchetypeContext, DronePreview } from "@/features/library/drone-profile/preview/drone-preview";
import { resolveQuadArchetypeShape } from "@/features/library/drone-profile/quad-drone-archetypes";
import { LibraryCardThumbnail } from "@/ui/components/library-card-thumbnail";

export function DroneThumbnail({ drone, compact = false }: { drone: WorkspaceDroneProfile; compact?: boolean }) {
  const thumbnailUrl = resolveDroneProfileThumbnail(drone);
  const shape = resolveQuadArchetypeShape(drone.profileCode) ?? "blank-legacy";
  const geometry: DroneGeometry = drone.geometry ?? DEFAULT_DRONE_GEOMETRY;
  return (
    <LibraryCardThumbnail
      className={
        compact
          ? "size-12 aspect-square shrink-0 rounded-(--radius) border-0 bg-muted"
          : "ms-lib-resource-icon w-full bg-muted"
      }
      fallbackArtworkKind="drone"
    >
      {thumbnailUrl ? (
        <img src={thumbnailUrl} alt={`${drone.name} thumbnail`} className="absolute inset-0 size-full object-contain" />
      ) : (
        <DroneArchetypeContext.Provider value={shape}>
          <DronePreview
            profile={geometry}
            sensors={drone.onboarding?.sensors ?? []}
            viewMode="isometric"
            resetKey={0}
            compact
            interactive={false}
          />
        </DroneArchetypeContext.Provider>
      )}
    </LibraryCardThumbnail>
  );
}
