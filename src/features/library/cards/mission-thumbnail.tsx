import { useEffect, useState } from "react";
import {
  LibraryCardThumbnailArtwork,
  type LibraryCardThumbnailArtworkKind,
} from "@/ui/components/library-card-thumbnail";

export default function MissionThumbnail({
  worldAssetId,
  kind = "mission",
}: {
  worldAssetId?: string;
  kind?: LibraryCardThumbnailArtworkKind;
}) {
  const [preview, setPreview] = useState<{
    assetId: string;
    url: string;
  } | null>(null);

  useEffect(() => {
    if (!worldAssetId) {
      setPreview(null);
      return;
    }

    let cancelled = false;
    let objectUrl: string | null = null;
    void import("@/features/library/database/world-glb-asset-access")
      .then(({ loadWorldGlbThumbnail }) => loadWorldGlbThumbnail(worldAssetId))
      .then((thumbnail) => {
        if (cancelled || !thumbnail) return;
        objectUrl = URL.createObjectURL(thumbnail);
        setPreview({ assetId: worldAssetId, url: objectUrl });
      })
      .catch(() => {
        if (!cancelled) {
          setPreview((current) =>
            current?.assetId === worldAssetId ? null : current,
          );
        }
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [worldAssetId]);

  const previewUrl =
    preview && preview.assetId === worldAssetId ? preview.url : null;
  if (previewUrl) {
    return (
      <span className="absolute inset-0 block overflow-hidden rounded-(--radius)">
        <img
          src={previewUrl}
          alt=""
          aria-hidden="true"
          className="block size-full object-cover"
          data-testid="ms-lib-glb-thumbnail"
        />
      </span>
    );
  }

  return (
    <LibraryCardThumbnailArtwork kind={kind} className="h-full aspect-auto" />
  );
}
