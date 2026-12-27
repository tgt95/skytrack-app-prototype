import { DEFAULT_DRONE_GEOMETRY, type DroneGeometry } from "@/domain/drone-geometry";
import type { WorkspaceDroneProfile } from "@/features/library/database/drone-store";
import djiAir2sSeedThumbnail from "@/assets/drones/dji-air-2s-thumb-isolated.png";
import djiMatriceT300SeedThumbnail from "@/assets/drones/dji-matrice-t300-thumb-isolated.png";
import { DroneArchetypeContext, DronePreview } from "@/features/library/drone-profile/preview/drone-preview";
import { resolveQuadArchetypeShape } from "@/features/library/drone-profile/quad-drone-archetypes";
import { LibraryCardThumbnail } from "@/ui/components/library-card-thumbnail";

export function DroneThumbnail({ drone, compact = false }: { drone: WorkspaceDroneProfile; compact?: boolean }) {
  const isGeneratedMode = drone.appearanceMode === "generated-8-bit";
  const thumbnailDataUrl = isGeneratedMode
    ? drone.thumbnailDataUrl
    : (drone.appearanceGlbThumbnailDataUrl ?? drone.thumbnailDataUrl);
  const seedThumbnail = isGeneratedMode
    ? null
    : drone.id === "dji-matrice-t300" || drone.name === "DJI Matrice T300"
      ? djiMatriceT300SeedThumbnail
      : drone.id === "dji-air-2s" || drone.name === "DJI Air 2S"
        ? djiAir2sSeedThumbnail
        : null;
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
      {thumbnailDataUrl || seedThumbnail ? (
        <img
          src={thumbnailDataUrl ?? seedThumbnail ?? undefined}
          alt={`${drone.name} thumbnail`}
          className="absolute inset-0 size-full object-contain"
        />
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
