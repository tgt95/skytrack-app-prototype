import type { ReactNode } from "react";
import { Badge } from "skytrack-ui/badge";
import cocoCommonObjectsImage from "@/assets/ai-models/coco-common-objects.jpg";
import fireExplosionImage from "@/assets/ai-models/fire-explosion-detection.jpg";
import skytrackLogo from "@/assets/skytrack-logo.svg";
import visdroneObjectsImage from "@/assets/ai-models/visdrone-objects.jpg";
import { getNameInitials } from "@/shared/name-initials";
import { formatMegabytes } from "@/shared/file-size";
import { AvatarLabel } from "@/ui/components/avatar-label";
import { LibraryCardThumbnail, LibraryCardThumbnailArtwork } from "@/ui/components/library-card-thumbnail";
import {
  DEFAULT_ACCOUNT_AVATAR,
  DEFAULT_ACCOUNT_NAME,
  getAccountAttributionLabel,
  getAccountAvatarSrc,
} from "@/shared/account-identity";
import { SkyTooltip } from "@/ui/components/sky-tooltip";

const sampleModelImages: Record<string, string> = {
  "Common Objects Detection": cocoCommonObjectsImage,
  "Fire and Explosion Detection": fireExplosionImage,
  "Objects Detection by Drones": visdroneObjectsImage,
};

export interface AIModelCardModel {
  id: string;
  name: string;
  origin?: "skytrack" | "workspace" | "user-upload";
  uploadedBy?: string;
  isReadOnly?: boolean;
  description?: string;
  version: string;
  task: string;
  inputModality: string;
  compatibility: string;
  status: string;
  assetReference: string;
  packageFileName?: string;
  packageFileSize?: number;
  thumbnailDataUrl?: string;
}

export function getAIModelPath(model: AIModelCardModel): string {
  return model.assetReference || model.packageFileName || `models/${model.id}`;
}

function getAIModelCardParts(model: AIModelCardModel) {
  const isUploadedByMe = model.origin === "user-upload";
  const attribution =
    model.origin === "skytrack"
      ? "SkyTrack"
      : isUploadedByMe
        ? getAccountAttributionLabel(DEFAULT_ACCOUNT_NAME)
        : model.uploadedBy || "Workspace member";
  const initials = getNameInitials(attribution, 1);
  const isSkyTrack = attribution === "SkyTrack";
  const attributionAvatar = isSkyTrack
    ? skytrackLogo
    : isUploadedByMe
      ? DEFAULT_ACCOUNT_AVATAR
      : getAccountAvatarSrc(attribution);
  const thumbnail = model.thumbnailDataUrl || sampleModelImages[model.name];
  const description = model.description ?? (isUploadedByMe ? model.task : "");
  const thumbnailContent = thumbnail ? (
    <img src={thumbnail} alt="" className="size-full object-cover" />
  ) : (
    <LibraryCardThumbnailArtwork kind="ai-model-card" className="h-full aspect-auto" />
  );
  const attributionContent = <AvatarLabel label={attribution} initials={initials} imageSrc={attributionAvatar} />;
  const hasMetadata = Boolean(description) || (isUploadedByMe && model.status !== "Sample");
  const metadata = hasMetadata ? (
    <>
      {description ? <span className="text-sm text-muted-foreground">{description}</span> : null}
      {isUploadedByMe && model.status !== "Sample" ? (
        <span className="text-sm text-muted-foreground">
          {model.packageFileSize === undefined
            ? model.status
            : `${formatMegabytes(model.packageFileSize)} · ${model.status}`}
        </span>
      ) : null}
    </>
  ) : null;

  return {
    attribution,
    attributionContent,
    description,
    metadata,
    thumbnailContent,
  };
}

export function getAIModelLibraryCardContent(model: AIModelCardModel) {
  const { attribution, attributionContent, description, thumbnailContent } = getAIModelCardParts(model);
  const uploadedByMe = model.origin === "user-upload";
  const showPackageStatus = uploadedByMe && model.status !== "Sample";
  const packageStatus =
    model.packageFileSize === undefined ? model.status : `${formatMegabytes(model.packageFileSize)} · ${model.status}`;
  const titleAfter = description || null;
  const metadata = showPackageStatus ? (
    <SkyTooltip content={`Package size and status: ${packageStatus}`}>
      <span className="text-sm text-muted-foreground">{packageStatus}</span>
    </SkyTooltip>
  ) : null;

  return {
    thumbnail: (
      <LibraryCardThumbnail className="ms-lib-resource-icon aspect-video w-full" fallbackArtworkKind="ai-model-card">
        {thumbnailContent}
      </LibraryCardThumbnail>
    ),
    title: model.name,
    titleAfter,
    metadata,
    footer: (
      <SkyTooltip content={`Attribution: ${attribution}`}>
        <span className="inline-flex">{attributionContent}</span>
      </SkyTooltip>
    ),
  };
}

export function AIModelCardContent({
  model,
  showThumbnail = true,
  titleTrailing,
  layout = "stacked",
}: {
  model: AIModelCardModel;
  showThumbnail?: boolean;
  titleTrailing?: ReactNode;
  layout?: "stacked" | "picker";
}) {
  const { attributionContent, description, metadata, thumbnailContent } = getAIModelCardParts(model);

  if (layout === "picker") {
    return (
      <div className="flex min-w-0 flex-col">
        <div className="flex min-w-0 items-center gap-3 p-3">
          {showThumbnail ? (
            <LibraryCardThumbnail
              className="h-11.5 aspect-video flex-none rounded-(--radius) [border:0]"
              fallbackArtworkKind="ai-model-card"
            >
              {thumbnailContent}
            </LibraryCardThumbnail>
          ) : null}
          <span className="flex min-w-0 flex-1 flex-col justify-center gap-0.5">
            <span className="flex min-w-0 items-center gap-1">
              <span
                className={`min-w-0 flex-1 truncate text-sm font-medium ${model.isReadOnly ? "text-muted-foreground" : "text-foreground"}`}
              >
                {model.name}
              </span>
              {titleTrailing}
            </span>
            {description ? <span className="truncate text-sm text-muted-foreground">{description}</span> : null}
          </span>
        </div>
        <div className="flex min-w-0 items-center justify-between gap-3 border-t border-border px-3 py-2">
          {attributionContent}
          {model.isReadOnly ? <Badge size="sm" count="View only" variant="outline" /> : null}
        </div>
      </div>
    );
  }

  return (
    <>
      {showThumbnail ? (
        <LibraryCardThumbnail className="ms-lib-resource-icon aspect-video w-full" fallbackArtworkKind="ai-model-card">
          {thumbnailContent}
        </LibraryCardThumbnail>
      ) : null}
      <span className="ms-lib-card-body flex flex-col gap-1 p-3 min-w-0 flex-1">
        <span className="flex min-w-0 items-center gap-2">
          <span className="min-w-0 flex-1 truncate text-sm font-medium">{model.name}</span>
          {titleTrailing}
        </span>
        {metadata}
        <span className="mt-auto pt-1">{attributionContent}</span>
      </span>
    </>
  );
}
