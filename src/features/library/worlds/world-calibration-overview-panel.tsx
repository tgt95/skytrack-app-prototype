import { useMemo } from "react";
import {
  CloudCheckIcon,
  CloudSlashIcon,
  CopyIcon,
  FolderOpenIcon,
  GlobeHemisphereWestIcon,
  HardDrivesIcon,
  InfoIcon,
  LockIcon,
} from "@phosphor-icons/react";
import { Avatar, AvatarFallback, AvatarImage } from "skytrack-ui/avatar";
import { Alert, AlertDescription, AlertTitle } from "skytrack-ui/alert";
import { Badge } from "skytrack-ui/badge";
import { Button } from "skytrack-ui/button";
import { DataTable, type DataTableColumnDef } from "skytrack-ui/data-table";
import type { WorldSyncStatus } from "@/domain/world-management";
import type { WorldCalibrationInspectorProps, WorldMissionUse } from "./world-calibration-inspector-types";
import { InfoRow, InspectorGroup } from "./world-calibration-inspector-controls";
import { formatWorldBytes } from "@/shared/file-size";
import { getNameInitials } from "@/shared/name-initials";
import { SkyTooltip } from "@/ui/components/sky-tooltip";
import { WorldStatusBadge } from "./world-status-badge";
import { isWorldReconstructionLocked } from "./world-reconstruction-simulation";
import { DEFAULT_ACCOUNT_AVATAR, getAccountAttributionLabel, getAccountAvatarSrc } from "@/shared/account-identity";
import { resolvePublicAssetUrl } from "@/shared/public-asset-url";
import { WorldSyncIcon } from "./world-sync-icon";

const TOTAL_WEIGHT_BARS = 3;

const WEIGHT_CONFIG = {
  light: { label: "Light", bars: 1, barClass: "bg-info" },
  medium: { label: "Medium", bars: 2, barClass: "bg-warning" },
  heavy: { label: "Heavy", bars: 3, barClass: "bg-destructive" },
} as const;

function WorldWeightIndicator({ weight }: { weight: "light" | "medium" | "heavy" }) {
  const config = WEIGHT_CONFIG[weight];
  return (
    <span className="inline-flex items-center gap-2">
      <span className="inline-flex items-center gap-0.5" aria-hidden="true">
        {Array.from({ length: TOTAL_WEIGHT_BARS }, (_, index) => (
          <span key={index} className={`h-3 w-1 rounded-[1px] ${index < config.bars ? config.barClass : "bg-muted"}`} />
        ))}
      </span>
      <span>{config.label}</span>
    </span>
  );
}

function SourceSyncIcon({ syncStatus }: { syncStatus?: WorldSyncStatus }) {
  const meta =
    syncStatus === "synced"
      ? { Icon: CloudCheckIcon, tip: "Synced to SkyTrack Cloud", tone: "text-success" }
      : syncStatus === "syncing"
        ? { Icon: null, tip: "Syncing to SkyTrack Cloud", tone: "text-info" }
        : syncStatus === "failed"
          ? { Icon: CloudSlashIcon, tip: "Cloud sync failed", tone: "text-destructive" }
          : { Icon: HardDrivesIcon, tip: "Stored locally on this device", tone: "text-muted-foreground" };
  const { Icon, tip, tone } = meta;
  return (
    <SkyTooltip>
      <span
        className={`inline-flex shrink-0 items-center ${tone}`}
        title={tip}
        aria-label={tip}
        data-testid="world-source-sync-icon"
      >
        {Icon ? <Icon aria-hidden="true" className="size-4" /> : <WorldSyncIcon />}
      </span>
    </SkyTooltip>
  );
}

function formatCreated(value: string | number | undefined) {
  if (!value && value !== 0) return "—";
  const date = new Date(value as string | number);
  if (Number.isNaN(date.getTime())) return "—";
  const day = date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  const time = date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", hour12: false });
  return `${day} · ${time}`;
}

export function WorldCalibrationOverviewPanel({
  world,
  currentUserName,
  readOnly = false,
  params,
  missions,
  onCopyPath,
  onOpenFolder,
  onOpenMission,
  onOpenProject,
}: WorldCalibrationInspectorProps) {
  const geo = params.geo ?? { lat: 0, lon: 0, altM: 0, northDeg: 0 };
  const scaled = {
    x: params.bboxM.x * params.scale,
    y: params.bboxM.y * params.scale,
    z: params.bboxM.z * params.scale,
  };
  const sourcePath = `~/SkyTrack/worlds/${world.worldCode ?? world.id}/original/${world.glbFileName ?? "world.glb"}`;
  const sourceName = world.glbFileName ?? world.reconstructionJob?.fileName ?? "World asset";
  const reconstructionLocked = isWorldReconstructionLocked(world);
  const sizeBytes = world.glbFileSize ?? world.metrics?.fileSizeBytes;
  const sourceLabel =
    world.reconstructionJob || world.lane === "video" || world.lane === "images" || world.reconstructionReference !== ""
      ? "Reconstruct"
      : world.sourceType === "none"
        ? "Import"
        : world.sourceType;
  const isLocal = world.syncStatus !== "synced";
  const isSelfOwner =
    !world.ownerName || world.ownerName === "You" || (Boolean(currentUserName) && world.ownerName === currentUserName);
  const resolvedOwnerName = world.ownerName && world.ownerName !== "You" ? world.ownerName : (currentUserName ?? "You");
  const ownerDisplay = isSelfOwner ? getAccountAttributionLabel(resolvedOwnerName, currentUserName) : resolvedOwnerName;
  const ownerAvatar = isSelfOwner ? DEFAULT_ACCOUNT_AVATAR : getAccountAvatarSrc(resolvedOwnerName);

  const missionColumns = useMemo<DataTableColumnDef<WorldMissionUse>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Mission",
        meta: { wrap: true },
        cell: ({ row }) =>
          onOpenMission && !readOnly ? (
            <button
              type="button"
              className="m-0 border-0 bg-transparent p-0 text-left font-medium text-foreground hover:text-primary hover:underline cursor-pointer"
              onClick={() => onOpenMission(row.original)}
            >
              {row.original.name}
            </button>
          ) : (
            row.original.name
          ),
      },
      { accessorKey: "project", header: "Project" },
      {
        id: "actions",
        header: () => <span className="sr-only">Open project</span>,
        enableSorting: false,
        meta: { align: "right", width: "3rem" },
        cell: ({ row }) => (
          <SkyTooltip>
            <Button
              type="button"
              size="icon-sm"
              variant="outline"
              aria-label={`Open project ${row.original.project}`}
              title={`Open project ${row.original.project}`}
              disabled={readOnly}
              onClick={() => onOpenProject?.(row.original.projectId)}
              data-testid={`world-mission-open-project-${row.original.id}`}
            >
              <FolderOpenIcon aria-hidden="true" />
            </Button>
          </SkyTooltip>
        ),
      },
    ],
    [onOpenMission, onOpenProject, readOnly],
  );

  return (
    <div className="flex flex-col gap-0">
      <InspectorGroup title="General">
        {readOnly ? (
          <Alert>
            <InfoIcon className="size-5 shrink-0" aria-hidden="true" />
            <div className="grid gap-1">
              <AlertTitle>Read-only in Shared</AlertTitle>
              <AlertDescription>You can view and export this World, but not edit it.</AlertDescription>
            </div>
          </Alert>
        ) : null}
        <dl className="m-0 grid min-w-0 grid-cols-2 gap-x-6 gap-y-4 text-sm">
          <InfoRow label="World name" value={world.name} className="col-span-2" />
          <InfoRow
            label="Source file"
            className="col-span-2"
            value={
              <span className="inline-flex min-w-0 items-center gap-2">
                <SourceSyncIcon syncStatus={world.syncStatus} />
                <span className="truncate">{sourceName}</span>
                {isLocal ? <span className="shrink-0 text-muted-foreground">(Local)</span> : null}
              </span>
            }
          />
          <InfoRow
            label="Size"
            value={sizeBytes != null ? formatWorldBytes(sizeBytes) : reconstructionLocked ? "—" : formatWorldBytes(0)}
          />
          <InfoRow label="Weight" value={<WorldWeightIndicator weight={world.weight ?? "light"} />} />
          <InfoRow label="Created" value={formatCreated(world.createdAt)} />
          <InfoRow
            label="Owner"
            value={
              <span className="inline-flex min-w-0 items-center gap-2">
                <Avatar size="xs" aria-hidden="true">
                  {ownerAvatar ? (
                    <AvatarImage src={resolvePublicAssetUrl(ownerAvatar, import.meta.env.BASE_URL)} alt="" />
                  ) : null}
                  <AvatarFallback>{getNameInitials(resolvedOwnerName)}</AvatarFallback>
                </Avatar>
                <span>{ownerDisplay}</span>
              </span>
            }
          />
          <InfoRow label="Source" value={sourceLabel} />
          <InfoRow
            label="Status"
            value={<WorldStatusBadge status={world.status} reconstructionJobStatus={world.reconstructionJob?.status} />}
          />
          {!reconstructionLocked ? (
            <>
              <InfoRow
                label="Shared status"
                className="col-span-2"
                value={
                  <span className="inline-flex min-w-0 items-center gap-2" data-testid="world-shared-status">
                    {world.sharedToWorkspace ? (
                      <>
                        <GlobeHemisphereWestIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                        <span>Shared to workspace</span>
                      </>
                    ) : (
                      <>
                        <LockIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                        <span>Not shared to workspace</span>
                      </>
                    )}
                  </span>
                }
              />
              <InfoRow
                label="Local path"
                className="col-span-2"
                value={
                  <span className="flex min-w-0 items-center gap-2">
                    <div className="min-w-0 flex-1 truncate">{sourcePath}</div>
                    <SkyTooltip>
                      <Button
                        size="icon-sm"
                        variant="outline"
                        onClick={onCopyPath}
                        aria-label="Copy local path"
                        title="Copy local path"
                        data-testid="world-copy-path"
                      >
                        <CopyIcon aria-hidden="true" />
                      </Button>
                    </SkyTooltip>
                    <SkyTooltip>
                      <Button
                        size="icon-sm"
                        variant="outline"
                        onClick={onOpenFolder}
                        aria-label="Show in Finder"
                        title="Show in Finder"
                        data-testid="world-open-folder"
                      >
                        <FolderOpenIcon aria-hidden="true" />
                      </Button>
                    </SkyTooltip>
                  </span>
                }
              />
            </>
          ) : null}
        </dl>
      </InspectorGroup>
      <InspectorGroup title="Location" action={<Badge count="ENU · Heading 0°" variant="outline" />}>
        <div className="grid min-w-0 grid-cols-2 gap-x-6 gap-y-3">
          <InfoRow
            label="Origin"
            value={
              reconstructionLocked || !params.geo
                ? "Not set"
                : `${geo.lat.toFixed(4)}, ${geo.lon.toFixed(4)} · ${geo.altM.toFixed(1)} m`
            }
          />
          <InfoRow label="North" value={reconstructionLocked ? "Not set" : `${geo.northDeg.toFixed(0)}°`} />
          <InfoRow
            label="Scale"
            value={
              reconstructionLocked
                ? "Not set"
                : `${params.scale.toFixed(2)}× (${scaled.x.toFixed(1)} × ${scaled.y.toFixed(1)} × ${scaled.z.toFixed(1)} m)`
            }
          />
          <InfoRow
            label="Take off"
            value={
              reconstructionLocked
                ? "Not set"
                : `(${params.spawnM.x.toFixed(1)}, ${params.spawnM.y.toFixed(1)}, ${params.spawnM.z.toFixed(1)}) m`
            }
          />
        </div>
      </InspectorGroup>
      <InspectorGroup title="Used in missions">
        <DataTable
          columns={missionColumns}
          data={missions}
          getRowId={(row) => row.id}
          size="sm"
          pageSize={Math.max(missions.length, 5)}
          renderSearch={() => null}
          renderColumnVisibility={() => null}
          renderPagination={() => null}
          showRowCount={false}
          showSelectedCountInFooter={false}
          emptyMessage="No missions use this World yet."
        />
      </InspectorGroup>
    </div>
  );
}
