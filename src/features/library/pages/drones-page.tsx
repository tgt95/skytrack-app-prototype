import {
  ArchiveIcon,
  MagnifyingGlassIcon,
  PlusIcon,
} from "@phosphor-icons/react";
import { useMemo, useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "skytrack-ui/avatar";
import { Button } from "skytrack-ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyMedia,
  EmptyTitle,
} from "skytrack-ui/empty";
import { Input } from "skytrack-ui/input";
import { PageHeader } from "skytrack-ui/page-header";
import {
  Select,
  SelectIcon,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectList,
  SelectPopup,
  SelectPortal,
  SelectPositioner,
  SelectTrigger,
  SelectValue,
} from "skytrack-ui/select";
import { Tabs, TabsList, TabsPanel, TabsTab } from "skytrack-ui/tabs";
import {
  DEFAULT_DRONE_GEOMETRY,
  type DroneGeometry,
  getDronePayloads,
} from "@/domain/drone-geometry";
import type { WorkspaceDroneProfile } from "@/features/library/database/drone-store";
import skytrackLogo from "@/assets/skytrack-logo.svg";
import jensenHuynhAvatar from "@/assets/jensen-huynh-avatar.png";
import djiAir2sSeedThumbnail from "@/assets/drones/dji-air-2s-card.png";
import djiMatriceT300SeedThumbnail from "@/assets/drones/dji-matrice-t300-card.png";
import {
  DroneArchetypeContext,
  DronePreview,
} from "@/features/library/drone-profile/preview/drone-preview";
import { resolveQuadArchetypeShape } from "@/features/library/drone-profile/quad-drone-archetypes";
import { getNameInitials } from "@/shared/name-initials";
import { SkyTooltip } from "@/ui/components/sky-tooltip";
import { LibraryCardThumbnail } from "@/ui/components/library-card-thumbnail";
import { canManageDroneProfile } from "../workspace/use-drone-profile-access";
import {
  LibraryCardFrame,
  LibraryPageLayout,
} from "@/features/library/cards/library-presentation.tsx";
import { LibraryEmptyStateThumbnail } from "@/ui/components/library-empty-state-thumbnail";
import {
  DEV_SCENARIO_IDS,
  useDevRouteScenarioEnabled,
  useDevScenarioEnabled,
} from "@/shared/dev-scenario-state";
import { seedDroneProfiles } from "@/features/library/database/drone-store-fixtures";

type DroneListCategory = "all" | "members" | "me";
type DroneSourceFilter = "all" | "skytrack" | "members" | "me";

const SOURCE_ITEMS: { value: DroneSourceFilter; label: string }[] = [
  { value: "all", label: "All sources" },
  { value: "skytrack", label: "SkyTrack" },
  { value: "members", label: "Shared" },
  { value: "me", label: "My drones" },
];
const EMPTY_SEARCH_SCENARIO_DRONES = seedDroneProfiles();
const EMPTY_SEARCH_SCENARIO_QUERY = "No matching drones";

function DroneCardOwner({ name }: { name: string }) {
  const isSkyTrack = name === "SkyTrack";
  const avatar = isSkyTrack
    ? skytrackLogo
    : name === "Jensen Huynh"
      ? jensenHuynhAvatar
      : undefined;
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
      <Avatar aria-hidden="true" className="size-6">
        {avatar ? (
          <AvatarImage src={avatar} alt="" />
        ) : (
          <AvatarFallback className="text-[0.625rem] font-bold">
            {getNameInitials(name)}
          </AvatarFallback>
        )}
      </Avatar>
      <span className="truncate">{name}</span>
    </span>
  );
}

function isSkyTrackDroneProfile(drone: WorkspaceDroneProfile) {
  return (
    drone.id === "mini-pro-v6" ||
    drone.id === "matrice-4e" ||
    drone.id === "dji-matrice-t300" ||
    drone.name === "DJI Matrice 4 Series" ||
    drone.name === "DJI Matrice T300" ||
    drone.appearanceGlbFileName === "DJI_Matrice_4D_Series_with_discs.glb"
  );
}

function droneOwnerName(drone: WorkspaceDroneProfile) {
  return (
    drone.ownerName ||
    (isSkyTrackDroneProfile(drone) ? "SkyTrack" : "Workspace member")
  );
}

function matchesOwnerFilter(
  drone: WorkspaceDroneProfile,
  ownerFilter: DroneSourceFilter,
  currentUserName: string,
) {
  const ownerName = droneOwnerName(drone);
  if (ownerFilter === "all") return true;
  if (ownerFilter === "skytrack") return ownerName === "SkyTrack";
  if (ownerFilter === "me") return ownerName === currentUserName;
  return ownerName !== "SkyTrack" && ownerName !== currentUserName;
}

function DroneCardThumbnail({ drone }: { drone: WorkspaceDroneProfile }) {
  const thumbnailDataUrl =
    drone.appearanceGlbThumbnailDataUrl ?? drone.thumbnailDataUrl;
  const seedThumbnail =
    drone.id === "dji-matrice-t300" || drone.name === "DJI Matrice T300"
      ? djiMatriceT300SeedThumbnail
      : drone.id === "dji-air-2s" || drone.name === "DJI Air 2S"
        ? djiAir2sSeedThumbnail
        : null;
  const shape = resolveQuadArchetypeShape(drone.profileCode) ?? "blank-legacy";
  const geometry: DroneGeometry = drone.geometry ?? DEFAULT_DRONE_GEOMETRY;

  return (
    <LibraryCardThumbnail
      className="ms-lib-resource-icon w-full"
      fallbackArtworkKind="drone"
    >
      {thumbnailDataUrl || seedThumbnail ? (
        <img
          src={thumbnailDataUrl ?? seedThumbnail ?? undefined}
          alt={`${drone.name} thumbnail`}
          className={`absolute inset-0 size-full object-cover ${seedThumbnail && !thumbnailDataUrl ? "scale-105 object-top" : ""}`}
        />
      ) : (
        <DroneArchetypeContext.Provider value={shape}>
          <DronePreview
            profile={geometry}
            sensors={drone.onboarding?.sensors ?? []}
            viewMode="isometric"
            resetKey={0}
            compact
            interactive={false}
          />
        </DroneArchetypeContext.Provider>
      )}
    </LibraryCardThumbnail>
  );
}

function droneMeta(drone: WorkspaceDroneProfile) {
  const payloads = getDronePayloads(drone.geometry ?? DEFAULT_DRONE_GEOMETRY);
  const payloadMassKg = payloads.reduce((total, payload) => {
    return total + (Number.isFinite(payload.massKg) ? payload.massKg : 0);
  }, 0);
  const payload =
    payloads.length > 0
      ? `${new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(payloadMassKg)} kg`
      : "Not specified";

  return (
    <span
      className="flex items-center text-sm text-muted-foreground"
      data-testid={`ms-drone-card-summary-${drone.id}`}
      aria-label="Payload mass"
    >
      <SkyTooltip>
        <span
          className="inline-flex items-center gap-1"
          aria-label={
            payload === "Not specified"
              ? "Payload not specified"
              : `Payload mass: ${payload}`
          }
          title="Payload mass"
        >
          <ArchiveIcon aria-hidden="true" className="size-4" />
          {payload}
        </span>
      </SkyTooltip>
    </span>
  );
}

export function DronesPage({
  workspaceName,
  currentUserName,
  drones,
  onCreate,
  onEdit,
  onDelete,
}: {
  workspaceName: string;
  currentUserName: string;
  drones: WorkspaceDroneProfile[];
  onCreate: () => void;
  onEdit: (drone: WorkspaceDroneProfile) => void;
  onDelete: (droneId: string) => void;
}) {
  const libraryEmptyStateEnabled = useDevScenarioEnabled(
    DEV_SCENARIO_IDS.libraryEmptyState,
  );
  const routeNoSearchResultsScenario = useDevRouteScenarioEnabled(
    DEV_SCENARIO_IDS.dronesNoSearchResults,
  );
  const noSearchResultsScenario =
    libraryEmptyStateEnabled && routeNoSearchResultsScenario;
  const [category, setCategory] = useState<DroneListCategory>("all");
  const [query, setQuery] = useState("");
  const [source, setSource] = useState<DroneSourceFilter>("all");
  const effectiveDrones = useMemo(() => {
    if (!noSearchResultsScenario || drones.length > 0) return drones;
    return EMPTY_SEARCH_SCENARIO_DRONES.map((drone) =>
      drone.ownerName === "Tuan Trinh"
        ? { ...drone, ownerName: currentUserName }
        : drone,
    );
  }, [currentUserName, drones, noSearchResultsScenario]);
  const effectiveQuery = noSearchResultsScenario
    ? EMPTY_SEARCH_SCENARIO_QUERY
    : query;
  const visibleDrones = useMemo(() => {
    const normalizedQuery = effectiveQuery.trim().toLocaleLowerCase();
    return effectiveDrones.filter((drone) => {
      const matchesQuery = drone.name
        .toLocaleLowerCase()
        .includes(normalizedQuery);
      const matchesCategory =
        category === "all" ||
        (category === "me" && droneOwnerName(drone) === currentUserName) ||
        (category === "members" &&
          matchesOwnerFilter(drone, "members", currentUserName));
      const matchesSource = matchesOwnerFilter(drone, source, currentUserName);
      return matchesQuery && matchesCategory && matchesSource;
    });
  }, [category, currentUserName, effectiveDrones, effectiveQuery, source]);
  const memberDroneCount = effectiveDrones.filter((drone) =>
    matchesOwnerFilter(drone, "members", currentUserName),
  ).length;
  const myDroneCount = effectiveDrones.filter(
    (drone) => droneOwnerName(drone) === currentUserName,
  ).length;

  return (
    <Tabs
      className="w-full max-w-none gap-0"
      value={category}
      onValueChange={(value: unknown) => {
        if (value === "all" || value === "members" || value === "me") {
          setCategory(value);
        }
      }}
      data-testid="ms-drone-list-tabs"
    >
      <LibraryPageLayout
        titleId="ms-lib-drones-title"
        header={
          <PageHeader
            className="sticky top-0 z-20 ms-lib-page-header flex flex-col gap-2 px-6 pb-0 pt-5 has-tabs border-b"
            data-testid="ms-lib-page-header-row"
            title={
              <span
                id="ms-lib-drones-title"
                data-testid="ms-lib-page-header-copy"
              >
                Drones
              </span>
            }
            toolbar={
              <div
                className="inline-flex shrink-0 items-center justify-end gap-2"
                data-testid="ms-lib-page-header-actions"
              >
                <Button size="default" variant="default" onClick={onCreate}>
                  <PlusIcon aria-hidden="true" /> Drone
                </Button>
              </div>
            }
          >
            <TabsList aria-label="Drone ownership" className="border-b-0">
              <TabsTab value="all">All ({effectiveDrones.length})</TabsTab>
              <TabsTab value="members">Shared ({memberDroneCount})</TabsTab>
              <TabsTab value="me">My drones ({myDroneCount})</TabsTab>
            </TabsList>
          </PageHeader>
        }
      >
        <TabsPanel
          className="ms-ai-model-panel w-full border-0 bg-transparent p-0 text-inherit shadow-none"
          value={category}
        >
          <div className="mb-4 flex flex-col justify-between gap-3 md:flex-row md:items-center">
            <Input
              startAdornment={<MagnifyingGlassIcon aria-hidden="true" />}
              value={effectiveQuery}
              onChange={(event) => setQuery(event.currentTarget.value)}
              readOnly={noSearchResultsScenario}
              placeholder="Search name"
              aria-label="Search drone name"
              className="w-full min-w-0 md:max-w-70"
              data-testid="ms-drone-search"
            />
            <Select<DroneSourceFilter>
              items={SOURCE_ITEMS}
              value={source}
              onValueChange={(value: unknown) => {
                if (SOURCE_ITEMS.some((item) => item.value === value)) {
                  setSource(value as DroneSourceFilter);
                }
              }}
            >
              <SelectTrigger
                aria-label="Filter drones by source"
                className="w-full md:w-auto"
                data-testid="ms-drone-source-filter"
              >
                <SelectValue />
                <SelectIcon />
              </SelectTrigger>
              <SelectPortal>
                <SelectPositioner side="bottom" align="end" sideOffset={4}>
                  <SelectPopup>
                    <SelectList>
                      {SOURCE_ITEMS.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          <SelectItemIndicator />
                          <SelectItemText>{item.label}</SelectItemText>
                        </SelectItem>
                      ))}
                    </SelectList>
                  </SelectPopup>
                </SelectPositioner>
              </SelectPortal>
            </Select>
          </div>
          {visibleDrones.length === 0 ? (
            <Empty>
              <EmptyMedia className="w-full max-w-[600px] bg-transparent p-0">
                <LibraryEmptyStateThumbnail kind="drone" />
              </EmptyMedia>
              <EmptyTitle
                data-testid="ms-lib-empty-title"
                role="heading"
                aria-level={2}
              >
                {effectiveDrones.length === 0
                  ? "No drones yet"
                  : "No matching drones"}
              </EmptyTitle>
              <EmptyDescription>
                {effectiveDrones.length === 0
                  ? `Add a drone to ${workspaceName}.`
                  : "Try another name or source filter."}
              </EmptyDescription>
            </Empty>
          ) : (
            <div
              className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5"
              aria-label={`${workspaceName} drones`}
              data-testid="ms-drone-card-grid"
            >
              {visibleDrones.map((drone) => {
                const ownerName = droneOwnerName(drone);
                const canEdit = canManageDroneProfile(drone, currentUserName);
                return (
                  <LibraryCardFrame
                    key={drone.id}
                    label={drone.name}
                    className={`ms-lib-resource-card min-h-39 ${canEdit ? "" : "is-readonly"}`}
                    actions={
                      canEdit
                        ? [
                            {
                              id: "edit",
                              label: "Edit",
                              group: "primary",
                              onSelect: () => onEdit(drone),
                            },
                            {
                              id: "delete",
                              label: "Delete",
                              group: "destructive",
                              destructive: true,
                              onSelect: () => onDelete(drone.id),
                            },
                          ]
                        : []
                    }
                    onOpen={canEdit ? () => onEdit(drone) : undefined}
                    testId={`ms-lib-drone-profile-card-${drone.id}`}
                  >
                    <DroneCardThumbnail drone={drone} />
                    <span className="ms-lib-card-body flex min-w-0 flex-1 flex-col gap-1 p-3">
                      <span className="truncate text-sm font-medium">
                        {drone.name}
                      </span>
                      <span className="text-sm text-muted-foreground">
                        {droneMeta(drone)}
                      </span>
                      <span className="mt-auto pt-1">
                        <DroneCardOwner name={ownerName} />
                      </span>
                    </span>
                  </LibraryCardFrame>
                );
              })}
            </div>
          )}
        </TabsPanel>
      </LibraryPageLayout>
    </Tabs>
  );
}
