import aiModelThumbnail from "@/assets/img-empty-thumbnail-4_3-aimodel.svg?raw";
import droneThumbnail from "@/assets/fpv-drone-custom.svg?raw";
import folderThumbnail from "@/assets/sharp-folder-project-thumbnail.svg?raw";
import starredFolderThumbnail from "@/assets/sharp-folder-starred-thumbnail.svg?raw";
import missionThumbnail from "@/assets/img-empty-thumbnail-4_3-mission.svg?raw";
import worldThumbnail from "@/assets/img-empty-thumbnail-4_3-world.svg?raw";
import { normalizeEmptyStateSvg } from "@/features/library/cards/normalize-empty-state-svg";

type LibraryEmptyThumbnailKind =
  | "ai-model"
  | "ai-model-card"
  | "drone"
  | "folder"
  | "mission"
  | "starred-folder"
  | "world";

const THUMBNAILS: Record<LibraryEmptyThumbnailKind, string> = {
  "ai-model": aiModelThumbnail,
  "ai-model-card": aiModelThumbnail,
  drone: droneThumbnail,
  folder: folderThumbnail,
  mission: missionThumbnail,
  "starred-folder": starredFolderThumbnail,
  world: worldThumbnail,
};

const DEFAULT_THUMBNAIL_ARTWORK_OCCUPANCY = 0.85;
const THUMBNAIL_ARTWORK_OCCUPANCY: Partial<
  Record<LibraryEmptyThumbnailKind, number>
> = {
  // Per-kind overrides for both route empty states and card thumbnails.
  "ai-model-card": 0.70,
  world: 0.95,
};

const NORMALIZED_THUMBNAILS = Object.fromEntries(
  Object.entries(THUMBNAILS).map(([kind, source]) => [
    kind,
    normalizeEmptyStateSvg(
      source,
      THUMBNAIL_ARTWORK_OCCUPANCY[kind as LibraryEmptyThumbnailKind] ??
        DEFAULT_THUMBNAIL_ARTWORK_OCCUPANCY,
    ),
  ]),
) as Record<LibraryEmptyThumbnailKind, ReturnType<typeof normalizeEmptyStateSvg>>;

const RESPONSIVE_VIEWBOX =
  'class="block size-full" preserveAspectRatio="xMidYMid meet"';

export function LibraryEmptyThumbnail({
  kind,
  className,
  transparentBackground = false,
}: {
  kind: LibraryEmptyThumbnailKind;
  className?: string;
  transparentBackground?: boolean;
}) {
  const thumbnail = NORMALIZED_THUMBNAILS[kind];
  const source = transparentBackground
    ? thumbnail.transparent
    : thumbnail.full;
  const svg = source.replace("<svg ", `<svg ${RESPONSIVE_VIEWBOX} `);

  return (
    <span
      className={`block aspect-video w-full ${className ?? ""}`}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
