import { CaretRightIcon } from "@phosphor-icons/react";
import { CompactTimestamp } from "./compact-timestamp.tsx";
import { MissionCardSummary } from "./mission-card-summary";
import MissionThumbnail from "./mission-thumbnail.tsx";
import MissionMapThumbnail from "./mission-map-thumbnail.tsx";
import type { LibMission } from "@/features/library/database/store";
import { isValidGeoOrigin, missionFromSnapshot, missionOrigin } from "@/domain/mission-model";
import type { MapTileOrigin } from "@/shared/map-tiles";
import { AvatarLabel } from "@/ui/components/avatar-label";
import { SkyTooltip } from "@/ui/components/sky-tooltip";
import { DEFAULT_ACCOUNT_NAME, getAccountAttributionLabel, getAccountAvatarSrc } from "@/shared/account-identity";
import { missionStudioRoutePath } from "@/features/library/router";
import { getWorkspace } from "@/features/library/workspace/workspace-data";

interface MissionThumbnailRecord {
  id: string;
  name: string;
  updatedAt: string | null;
  worldType?: "2D" | "3D";
  world?: string;
  worldId?: string;
  missionData?: string;
  origin?: MapTileOrigin;
}

function missionThumbnailOrigin(mission: MissionThumbnailRecord): MapTileOrigin {
  if (mission.missionData) {
    try {
      const snapshot = missionFromSnapshot(mission.missionData);
      if (isValidGeoOrigin(snapshot.origin)) return { lat: snapshot.origin.lat, lng: snapshot.origin.lng };
    } catch {
      // Legacy and shared mission cards can lack a saved design snapshot.
    }
  }
  return missionOrigin({ origin: mission.origin });
}

export function missionThumbnail(mission: MissionThumbnailRecord, worldAssetId?: string) {
  return mission.worldType === "2D" ? (
    <MissionMapThumbnail origin={missionThumbnailOrigin(mission)} missionName={mission.name} />
  ) : (
    <MissionThumbnail worldAssetId={worldAssetId} />
  );
}

export function missionFooter(
  username: string,
  updatedAt: string | null,
  ownerAvatar?: string,
  currentUserName = DEFAULT_ACCOUNT_NAME,
) {
  return (
    <>
      <SkyTooltip content={`Owner: ${getAccountAttributionLabel(username, currentUserName)}`}>
        <span className="inline-flex min-w-0">
          <AvatarLabel
            label={getAccountAttributionLabel(username, currentUserName)}
            imageSrc={ownerAvatar ?? getAccountAvatarSrc(username)}
            avatarTestId="ms-lib-card-owner"
          />
        </span>
      </SkyTooltip>
      <CompactTimestamp updatedAt={updatedAt} />
    </>
  );
}

export function missionMetadata(mission: LibMission) {
  return <MissionCardSummary mission={mission} />;
}

export function projectCrumb({
  projectName,
  workspaceName,
  onSelectWorkspace,
  projectHref,
  onOpenProject,
}: {
  projectName: string;
  workspaceName?: string;
  onSelectWorkspace?: () => void;
  projectHref: string;
  onOpenProject: () => void;
}) {
  return (
    <div className="inline-flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
      <span className="flex min-w-0 items-center gap-1">
        {workspaceName && onSelectWorkspace ? (
          <>
            <button
              type="button"
              className="max-w-40 truncate border-0 bg-transparent p-0 text-left text-inherit cursor-pointer hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-(--sidebar-ring) focus-visible:outline-offset-1"
              data-testid="ms-lib-card-workspace"
              aria-label={`Open workspace ${workspaceName}`}
              onClick={(event) => {
                event.stopPropagation();
                onSelectWorkspace();
              }}
            >
              {workspaceName}
            </button>
            <CaretRightIcon aria-hidden="true" className="size-3 shrink-0" />
          </>
        ) : null}
        <a
          href={projectHref}
          className="min-w-0 truncate text-inherit hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-(--sidebar-ring) focus-visible:outline-offset-1"
          data-testid="ms-lib-card-project"
          aria-label={`Open project ${projectName}`}
          onClick={(event) => {
            event.stopPropagation();
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
              return;
            }
            event.preventDefault();
            onOpenProject();
          }}
        >
          {projectName}
        </a>
      </span>
    </div>
  );
}

export function missionProjectCrumb(
  entry: {
    projectId: string;
    project: string;
    workspaceId?: string;
    workspaceName?: string;
  },
  onSwitchWorkspace: (workspaceId: string) => void,
  onOpenProject: () => void,
) {
  const projectHref = missionStudioRoutePath(
    {
      kind: "library",
      section: "projects",
      projectId: entry.projectId,
      ...(entry.workspaceId ? { workspaceSlug: getWorkspace(entry.workspaceId).slug } : {}),
    },
    import.meta.env.BASE_URL,
  );

  return projectCrumb({
    projectName: entry.project,
    workspaceName: entry.workspaceName,
    onSelectWorkspace: entry.workspaceId ? () => onSwitchWorkspace(entry.workspaceId!) : undefined,
    projectHref,
    onOpenProject,
  });
}
