import { CloudIcon, CloudSlashIcon, HardDrivesIcon } from "@phosphor-icons/react";
import { Avatar, AvatarFallback, AvatarImage } from "skytrack-ui/avatar";
import type { WorkspaceWorldRecord } from "@/features/library/database/workspace-resources-store";
import { formatWorldBytes } from "@/shared/file-size";
import { getNameInitials } from "@/shared/name-initials";
import { DEFAULT_ACCOUNT_AVATAR, getAccountAttributionLabel, getAccountAvatarSrc } from "@/shared/account-identity";
import { SkyTooltip } from "@/ui/components/sky-tooltip";

const WEIGHT_CONFIG = {
  light: { label: "Light", bars: 1, barClass: "bg-info" },
  medium: { label: "Medium", bars: 2, barClass: "bg-warning" },
  heavy: { label: "Heavy", bars: 3, barClass: "bg-destructive" },
} as const;

// Exact regular-weight Phosphor CloudArrowUp geometry, split at its existing subpath boundary.
const CLOUD_ARROW_UP_ARROW_PATH =
  "M178.34,165.66,160,147.31V208a8,8,0,0,1-16,0V147.31l-18.34,18.35a8,8,0,0,1-11.32-11.32l32-32a8,8,0,0,1,11.32,0l32,32a8,8,0,0,1-11.32,11.32Z";
const CLOUD_ARROW_UP_CLOUD_PATH =
  "M160,40A88.08,88.08,0,0,0,81.29,88.68,64,64,0,1,0,72,216h40a8,8,0,0,0,0-16H72a48,48,0,0,1,0-96c1.1,0,2.2,0,3.29.12A88,88,0,0,0,72,128a8,8,0,0,0,16,0,72,72,0,1,1,100.8,66,8,8,0,0,0,3.2,15.34,7.9,7.9,0,0,0,3.2-.68A88,88,0,0,0,160,40Z";

function WorldSyncIcon() {
  return (
    <svg className="size-4 text-info" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true">
      <path className="animate-ms-world-sync-arrow motion-reduce:animate-none" d={CLOUD_ARROW_UP_ARROW_PATH} />
      <path d={CLOUD_ARROW_UP_CLOUD_PATH} />
    </svg>
  );
}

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
            {ownerAvatar ? <AvatarImage src={ownerAvatar} alt="" /> : null}
            <AvatarFallback>{getNameInitials(ownerName)}</AvatarFallback>
          </Avatar>
          <span className="truncate">{ownerDisplay}</span>
        </span>
      </SkyTooltip>
    </div>
  );
}
