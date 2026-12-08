import aiModelThumbnail from "@/assets/img-empty-thumbnail-4_3-aimodel.svg?raw";
import folderThumbnail from "@/assets/sharp-folder-project-thumbnail.svg?raw";
import missionThumbnail from "@/assets/img-empty-thumbnail-4_3-mission.svg?raw";
import worldThumbnail from "@/assets/img-empty-thumbnail-4_3-world.svg?raw";

type LibraryEmptyThumbnailKind = "ai-model" | "folder" | "mission" | "world";

const THUMBNAILS: Record<LibraryEmptyThumbnailKind, string> = {
  "ai-model": aiModelThumbnail,
  folder: folderThumbnail,
  mission: missionThumbnail,
  world: worldThumbnail,
};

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
  const source = transparentBackground
    ? THUMBNAILS[kind].replace(
        '<rect width="278" height="156.38" fill="var(--muted)"/>',
        "",
      )
    : THUMBNAILS[kind];
  const svg = source.replace("<svg ", `<svg ${RESPONSIVE_VIEWBOX} `);

  return (
    <span
      className={`block aspect-video w-full ${className ?? ""}`}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
