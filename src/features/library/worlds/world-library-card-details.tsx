import { CloudIcon, CloudSlashIcon, HardDrivesIcon } from "@phosphor-icons/react";
import { Avatar, AvatarFallback, AvatarImage } from "skytrack-ui/avatar";
import type { WorkspaceWorldRecord } from "@/features/library/database/workspace-resources-store";
import { formatWorldBytes } from "@/shared/file-size";
import { getNameInitials } from "@/shared/name-initials";
import { DEFAULT_ACCOUNT_AVATAR, getAccountAttributionLabel, getAccountAvatarSrc } from "@/shared/account-identity";
import { resolvePublicAssetUrl } from "@/shared/public-asset-url";
import { SkyTooltip } from "@/ui/components/sky-tooltip";
import { WorldSyncIcon } from "./world-sync-icon";

const WEIGHT_CONFIG = {
  light: { label: "Light", bars: 1, barClass: "bg-info" },
  medium: { label: "Medium", bars: 2, barClass: "bg-warning" },
  heavy: { label: "Heavy", bars: 3, barClass: "bg-destructive" },
} as const;

function WorldWeightIndicator({ weight }: { weight: NonNullable<WorkspaceWorldRecord["weight"]> }) {
  const config = WEIGHT_CONFIG[weight];
  return (
    <SkyTooltip content={`Model weight: ${config.label}`}>
      <span className="inline-flex shrink-0 items-center gap-1.5">
        <span className="inline-flex items-center gap-0.5" aria-hidden="true">
          {Array.from({ length: 3 }, (_, index) => (
            <span key={index} className={`h-3 w-1 ${index < config.bars ? config.barClass : "bg-muted"}`} />
          ))}
        </span>
        <span>{config.label}</span>
      </span>
    </SkyTooltip>
  );
}

export function WorldLibraryCardDetails({
  world,
  currentUserName,
}: {
  world: WorkspaceWorldRecord;
  currentUserName: string;
}) {
  const isCloud = world.syncStatus === "synced";
  const SourceIcon = isCloud ? CloudIcon : world.syncStatus === "failed" ? CloudSlashIcon : HardDrivesIcon;
  const sourceLabel = isCloud ? "Cloud" : "Local";
  const sourceDescription =
    world.syncStatus === "synced"
      ? "Synced to SkyTrack Cloud"
      : world.syncStatus === "syncing"
        ? "Syncing to SkyTrack Cloud"
        : world.syncStatus === "failed"
          ? "Cloud sync failed"
          : "Stored locally on this device";
  const ownerName = world.ownerName && world.ownerName !== "You" ? world.ownerName : currentUserName || "You";
  const isSelfOwner = !world.ownerName || world.ownerName === "You" || world.ownerName === currentUserName;
  const ownerAvatar = isSelfOwner ? DEFAULT_ACCOUNT_AVATAR : getAccountAvatarSrc(ownerName);
  const ownerDisplay = isSelfOwner ? getAccountAttributionLabel(ownerName, currentUserName) : ownerName;
  const fileSize = world.glbFileSize ?? world.metrics?.fileSizeBytes ?? 0;

  return (
    <div className="flex flex-col gap-3 text-muted-foreground">
      <div className="flex min-w-0 items-center justify-between gap-2">
        <span className="inline-flex shrink-0 items-center gap-1.5">
          <SkyTooltip content={sourceDescription}>
            <span
              className={`inline-flex shrink-0 items-center ${world.syncStatus === "failed" ? "text-destructive" : ""}`}
              role="img"
              aria-label={sourceDescription}
            >
              {world.syncStatus === "syncing" ? (
                <WorldSyncIcon />
              ) : (
                <SourceIcon className="size-4" aria-hidden="true" />
              )}
            </span>
          </SkyTooltip>
          <span>{sourceLabel}</span>
        </span>
        <span className="inline-flex min-w-0 items-center justify-end gap-1.5 whitespace-nowrap">
          <WorldWeightIndicator weight={world.weight ?? "light"} />
          <SkyTooltip content={`File size: ${formatWorldBytes(fileSize)}`}>
            <span>({formatWorldBytes(fileSize)})</span>
          </SkyTooltip>
        </span>
      </div>
      <SkyTooltip content={`Owner: ${ownerDisplay}`}>
        <span className="inline-flex min-w-0 items-center gap-2">
          <Avatar size="xs" aria-hidden="true">
            {ownerAvatar ? (
              <AvatarImage src={resolvePublicAssetUrl(ownerAvatar, import.meta.env.BASE_URL)} alt="" />
            ) : null}
            <AvatarFallback>{getNameInitials(ownerName)}</AvatarFallback>
          </Avatar>
          <span className="truncate">{ownerDisplay}</span>
        </span>
      </SkyTooltip>
    </div>
  );
}
