import aiComputeCubeThumbnail from "@/assets/artworks/ai-compute-cube.svg?raw";
import droneThumbnail from "@/assets/artworks/fpv-drone-custom.svg?raw";
import projectsFolderThumbnail from "@/assets/artworks/sharp-folder.svg?raw";
import folderThumbnail from "@/assets/artworks/sharp-folder.svg?raw";
import starredFolderThumbnail from "@/assets/artworks/sharp-folder-starred.svg?raw";
import missionThumbnail from "@/assets/artworks/drone-orbit-rth.svg?raw";
import worldThumbnail from "@/assets/artworks/topo-diorama.svg?raw";
import robotThumbnail from "@/assets/artworks/companion-bot.svg?raw";
import { normalizeEmptyStateSvg } from "@/shared/normalize-empty-state-svg";

export const LIBRARY_THUMBNAIL_ARTWORKS = {
  "ai-model-card": aiComputeCubeThumbnail,
  "ai-model-empty-state": aiComputeCubeThumbnail,
  drone: droneThumbnail,
  folder: folderThumbnail,
  "projects-folder": projectsFolderThumbnail,
  mission: missionThumbnail,
  "starred-folder": starredFolderThumbnail,
  world: worldThumbnail,
  robot: robotThumbnail,
  "world-empty-state": worldThumbnail,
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
