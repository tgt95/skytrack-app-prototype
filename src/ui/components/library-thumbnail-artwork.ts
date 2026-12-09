import aiModelThumbnail from "@/assets/img-empty-thumbnail-4_3-aimodel.svg?raw";
import aiComputeCubeThumbnail from "@/assets/ai-compute-cube.svg?raw";
import droneThumbnail from "@/assets/fpv-drone-custom.svg?raw";
import projectsFolderThumbnail from "@/assets/sharp-folder.svg?raw";
import folderThumbnail from "@/assets/sharp-folder-project-thumbnail.svg?raw";
import starredFolderThumbnail from "@/assets/sharp-folder-starred-thumbnail.svg?raw";
import missionThumbnail from "@/assets/img-empty-thumbnail-4_3-mission.svg?raw";
import worldThumbnail from "@/assets/img-empty-thumbnail-4_3-world.svg?raw";
import worldEmptyStateThumbnail from "@/assets/topo-diorama.svg?raw";
import { normalizeEmptyStateSvg } from "@/shared/normalize-empty-state-svg";

export const LIBRARY_THUMBNAIL_ARTWORKS = {
  "ai-model-card": aiModelThumbnail,
  "ai-model-empty-state": aiComputeCubeThumbnail,
  drone: droneThumbnail,
  folder: folderThumbnail,
  "projects-folder": projectsFolderThumbnail,
  mission: missionThumbnail,
  "starred-folder": starredFolderThumbnail,
  world: worldThumbnail,
  "world-empty-state": worldEmptyStateThumbnail,
} as const;

export type LibraryThumbnailArtworkKind =
  keyof typeof LIBRARY_THUMBNAIL_ARTWORKS;

export function normalizeLibraryThumbnailArtwork(
  kind: LibraryThumbnailArtworkKind,
  occupancy: number,
) {
  return normalizeEmptyStateSvg(
    LIBRARY_THUMBNAIL_ARTWORKS[kind],
    occupancy,
  ).transparent.replace(
    "<svg ",
    '<svg class="block size-full" preserveAspectRatio="xMidYMid meet" ',
  );
}
