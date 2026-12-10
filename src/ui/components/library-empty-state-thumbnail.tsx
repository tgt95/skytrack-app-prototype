import {
  normalizeLibraryThumbnailArtwork,
  type LibraryThumbnailArtworkKind,
} from "./library-thumbnail-artwork";

export type LibraryEmptyStateThumbnailKind = Exclude<
  LibraryThumbnailArtworkKind,
  "ai-model-card"
>;

const EMPTY_STATE_ARTWORK_OCCUPANCY: Record<
  LibraryEmptyStateThumbnailKind,
  number
> = {
  "ai-model-empty-state": 0.85,
  drone: 0.85,
  robot: 0.85,
  folder: 0.85,
  "projects-folder": 0.85,
  mission: 0.85,
  "starred-folder": 0.85,
  world: 0.95,
  "world-empty-state": 0.95,
};

const EMPTY_STATE_ARTWORK = Object.fromEntries(
  Object.entries(EMPTY_STATE_ARTWORK_OCCUPANCY).map(([kind, occupancy]) => [
    kind,
    normalizeLibraryThumbnailArtwork(
      kind as LibraryEmptyStateThumbnailKind,
      occupancy,
    ),
  ]),
) as Record<LibraryEmptyStateThumbnailKind, string>;

export function LibraryEmptyStateThumbnail({
  kind,
  className,
}: {
  kind: LibraryEmptyStateThumbnailKind;
  className?: string;
}) {
  return (
    <span
      className={`block aspect-video w-full ${className ?? ""}`}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: EMPTY_STATE_ARTWORK[kind] }}
    />
  );
}
