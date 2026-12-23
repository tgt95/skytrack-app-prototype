import { useEffect, useState } from "react";
import { Badge } from "skytrack-ui/badge";
import { Button } from "skytrack-ui/button";
import { SkyTooltip } from "@/ui/components/sky-tooltip";
import type { WorldStatusPresentation } from "@/features/library/worlds/world-status-badge";
import { LibraryCardThumbnail, LibraryCardThumbnailArtwork } from "@/ui/components/library-card-thumbnail";

export function WorldThumbnail({
  assetId,
  worldName,
  status,
  onPreview,
}: {
  assetId?: string;
  worldName: string;
  status?: WorldStatusPresentation;
  onPreview: () => void;
}) {
  return (
    <LibraryCardThumbnail
      fallbackArtworkKind="world"
      className="ms-world-thumb h-auto min-h-0 w-full rounded-none border-0 border-b border-b-border bg-muted [&_img]:block [&_img]:size-full [&_img]:object-contain"
    >
      <WorldThumbnailImage assetId={assetId} />
      {status ? (
        <SkyTooltip content={status.tip}>
          <Badge
            className="absolute top-2 left-2 z-10 rounded-(--radius)"
            count={status.label}
            status={status.severity}
            variant="subtle"
            aria-label={status.tip}
            title={status.tip}
            data-testid="ms-lib-world-status"
          />
        </SkyTooltip>
      ) : null}
      <Button
        size="sm"
        variant="outline"
        aria-label={`Open 3D preview of ${worldName}`}
        data-testid={`ms-lib-world-thumbnail-${assetId ?? worldName}`}
        className="ms-world-thumb-action absolute right-2 bottom-2 z-10 bg-background opacity-0 [transition:opacity_120ms_ease] [@media(hover:none)]:opacity-100 [.ms-world-thumb:hover_&]:opacity-100 [.ms-world-thumb:focus-within_&]:opacity-100"
        onClick={(event) => {
          event.stopPropagation();
          onPreview();
        }}
      >
        Open 3D preview
      </Button>
    </LibraryCardThumbnail>
  );
}

/** Lightweight shared image/fallback; no interactive preview button. */
export function WorldThumbnailImage({ assetId }: { assetId?: string }) {
  const [preview, setPreview] = useState<{
    assetId: string;
    url: string;
  } | null>(null);

  useEffect(() => {
    if (!assetId) {
      setPreview(null);
      return;
    }

    let cancelled = false;
    let objectUrl: string | null = null;
    void import("@/features/library/database/world-glb-asset-access")
      .then(({ loadWorldGlbThumbnail }) => loadWorldGlbThumbnail(assetId))
      .then((thumbnail) => {
        if (cancelled || !thumbnail) return;
        objectUrl = URL.createObjectURL(thumbnail);
        setPreview({ assetId, url: objectUrl });
      })
      .catch(() => {
        if (!cancelled) {
          setPreview((current) => (current?.assetId === assetId ? null : current));
        }
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [assetId]);

  const previewUrl = preview && preview.assetId === assetId ? preview.url : null;
  return (
    <>
      {previewUrl ? (
        <img src={previewUrl} alt="" aria-hidden="true" />
      ) : (
        <LibraryCardThumbnailArtwork kind="world" className="h-full aspect-auto" />
      )}
    </>
  );
}
