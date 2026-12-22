import { ArchiveIcon, PlusIcon } from "@phosphor-icons/react";
import { useMemo, useState } from "react";
import { Button } from "skytrack-ui/button";
import {
  ContentCardGrid,
  ContentEmptyState,
  ContentPageHeader,
  ContentPageLayout,
} from "@/ui/layout/content-page-layout";
import { LibraryResourceToolbar } from "@/features/library/cards/library-resource-toolbar";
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
import { DEFAULT_DRONE_GEOMETRY, getDronePayloads } from "@/domain/drone-geometry";
import type { WorkspaceDroneProfile } from "@/features/library/database/drone-store";
import skytrackLogo from "@/assets/skytrack-logo.svg";
import jensenHuynhAvatar from "@/assets/jensen-huynh-avatar.png";
import { DroneThumbnail } from "@/features/library/cards/drone-thumbnail";
import { AvatarLabel } from "@/ui/components/avatar-label";
import { SkyTooltip } from "@/ui/components/sky-tooltip";
import { canManageDroneProfile } from "@/features/library/workspace/use-drone-profile-access";
import { LibraryCardFrame } from "@/features/library/cards/library-presentation.tsx";
import { LibraryEmptyStateThumbnail } from "@/ui/components/library-empty-state-thumbnail";
import { DEV_SCENARIO_IDS, useDevRouteScenarioEnabled, useDevScenarioEnabled } from "@/shared/dev-scenario-state";
import { seedDroneProfiles } from "@/features/library/database/drone-store-fixtures";
import { getAccountAttributionLabel, getAccountAvatarSrc } from "@/shared/account-identity";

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

function DroneCardOwner({
  name,
  imageSrc: ownerAvatar,
  currentUserName,
}: {
  name: string;
  imageSrc?: string;
  currentUserName: string;
}) {
  const imageSrc =
    ownerAvatar ??
    (name === "SkyTrack" ? skytrackLogo : name === "Jensen Huynh" ? jensenHuynhAvatar : getAccountAvatarSrc(name));
  const ownerLabel = getAccountAttributionLabel(name, currentUserName);
  return (
    <SkyTooltip content={`Owner: ${ownerLabel}`}>
      <span className="inline-flex">
        <AvatarLabel label={ownerLabel} imageSrc={imageSrc} />
      </span>
    </SkyTooltip>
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
  return drone.ownerName || (isSkyTrackDroneProfile(drone) ? "SkyTrack" : "Workspace member");
}

function matchesOwnerFilter(drone: WorkspaceDroneProfile, ownerFilter: DroneSourceFilter, currentUserName: string) {
  const ownerName = droneOwnerName(drone);
  if (ownerFilter === "all") return true;
  if (ownerFilter === "skytrack") return ownerName === "SkyTrack";
  if (ownerFilter === "me") return ownerName === currentUserName;
  return ownerName !== "SkyTrack" && ownerName !== currentUserName;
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
      <SkyTooltip content={payload === "Not specified" ? "Payload mass not specified" : `Payload mass: ${payload}`}>
        <span
          className="inline-flex items-center gap-1"
          aria-label={payload === "Not specified" ? "Payload not specified" : `Payload mass: ${payload}`}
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
  const libraryEmptyStateEnabled = useDevScenarioEnabled(DEV_SCENARIO_IDS.libraryEmptyState);
  const routeNoSearchResultsScenario = useDevRouteScenarioEnabled(DEV_SCENARIO_IDS.dronesNoSearchResults);
  const noSearchResultsScenario = libraryEmptyStateEnabled && routeNoSearchResultsScenario;
  const [category, setCategory] = useState<DroneListCategory>("all");
  const [query, setQuery] = useState("");
  const [source, setSource] = useState<DroneSourceFilter>("all");
  const effectiveDrones = useMemo(() => {
    if (!noSearchResultsScenario || drones.length > 0) return drones;
    return EMPTY_SEARCH_SCENARIO_DRONES.map((drone) =>
      drone.ownerName === "Tuan Trinh" ? { ...drone, ownerName: currentUserName } : drone,
    );
  }, [currentUserName, drones, noSearchResultsScenario]);
  const effectiveQuery = noSearchResultsScenario ? EMPTY_SEARCH_SCENARIO_QUERY : query;
  const visibleDrones = useMemo(() => {
    const normalizedQuery = effectiveQuery.trim().toLocaleLowerCase();
    return effectiveDrones.filter((drone) => {
      const matchesQuery = drone.name.toLocaleLowerCase().includes(normalizedQuery);
      const matchesCategory =
        category === "all" ||
        (category === "me" && droneOwnerName(drone) === currentUserName) ||
        (category === "members" && matchesOwnerFilter(drone, "members", currentUserName));
      const matchesSource = matchesOwnerFilter(drone, source, currentUserName);
      return matchesQuery && matchesCategory && matchesSource;
    });
  }, [category, currentUserName, effectiveDrones, effectiveQuery, source]);
  const memberDroneCount = effectiveDrones.filter((drone) =>
    matchesOwnerFilter(drone, "members", currentUserName),
  ).length;
  const myDroneCount = effectiveDrones.filter((drone) => droneOwnerName(drone) === currentUserName).length;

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
      <ContentPageLayout
        titleId="ms-lib-drones-title"
        header={
          <ContentPageHeader
            variant="tabs"
            title="Drones"
            titleId="ms-lib-drones-title"
            actions={
              <div className="inline-flex shrink-0 items-center justify-end gap-2">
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
          </ContentPageHeader>
        }
      >
        <TabsPanel
          className="ms-ai-model-panel w-full border-0 bg-transparent p-0 text-inherit shadow-none"
          value={category}
        >
          <LibraryResourceToolbar
            className="mb-4 flex-col justify-between md:flex-row md:items-center"
            search={{
              value: effectiveQuery,
              onValueChange: setQuery,
              readOnly: noSearchResultsScenario,
              placeholder: "Search name",
              "aria-label": "Search drone name",
              className: "w-full min-w-0 md:max-w-70",
              "data-testid": "ms-drone-search",
            }}
            filters={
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
            }
          />
          {visibleDrones.length === 0 ? (
            <ContentEmptyState
              media={<LibraryEmptyStateThumbnail kind="drone" />}
              title={effectiveDrones.length === 0 ? "No drones yet" : "No matching drones"}
              description={
                effectiveDrones.length === 0 ? `Add a drone to ${workspaceName}.` : "Try another name or source filter."
              }
            />
          ) : (
            <ContentCardGrid ariaLabel={`${workspaceName} drones`} testId="ms-drone-card-grid">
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
                    thumbnail={<DroneThumbnail drone={drone} />}
                    title={<span className="truncate">{drone.name}</span>}
                    metadata={droneMeta(drone)}
                    footerClassName="ms-lib-card-footer mt-auto pt-1"
                    footer={
                      <DroneCardOwner name={ownerName} imageSrc={drone.ownerAvatar} currentUserName={currentUserName} />
                    }
                  />
                );
              })}
            </ContentCardGrid>
          )}
        </TabsPanel>
      </ContentPageLayout>
    </Tabs>
  );
}
