import { useEffect, useState } from "react";
import { CaretDownIcon, GlobeHemisphereWestIcon, PlusIcon } from "@phosphor-icons/react";
import { Button } from "skytrack-ui/button";
import {
  Select,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectList,
  SelectPopup,
  SelectPortal,
  SelectPositioner,
  SelectTrigger,
} from "skytrack-ui/select";
import { MISSION_DRONE_COLOR_HEX, type MissionDroneEntry, type StudioMission } from "@/domain/mission-model";
import { MissionFleetDialog } from "./mission-fleet-dialog";
import { SkyTooltip } from "@/ui/components/sky-tooltip";
import { loadWorldGlbThumbnail } from "@/features/library/database/world-glb-asset-access";
import { DroneThumbnailImage } from "@/features/library/drone-profile/preview/drone-thumbnail-cache";
import { DroneChoiceOptionContent, type DroneChoiceOption } from "./drone-choice-option";

export type DroneChoice = DroneChoiceOption;

interface MissionContextCardsProps {
  mission: StudioMission;
  droneChoices: DroneChoice[];
  selectedDroneValue: string;
  onSelectVehicle: (droneId: string, label: string, airframe?: string) => void;
  onUpdateMission: (next: StudioMission, label?: string) => void;
  onOpenWorldPicker: () => void;
  worldAssetId?: string;
}

export function MissionContextCards({
  mission,
  droneChoices,
  selectedDroneValue,
  onSelectVehicle,
  onUpdateMission,
  onOpenWorldPicker,
  worldAssetId,
}: MissionContextCardsProps) {
  const selectedDrone = droneChoices.find((choice) => choice.value === selectedDroneValue);
  const drones: MissionDroneEntry[] = mission.drones?.length
    ? mission.drones
    : [
        {
          id: `legacy-${mission.id}`,
          ...(mission.droneId ? { profileId: mission.droneId } : {}),
          name: mission.vehicle || "Drone",
          airframe: "Unknown airframe",
          colorToken: "blue" as const,
        },
      ];
  const [fleetOpen, setFleetOpen] = useState(false);
  const unassignedBlockExists =
    (mission.routes ?? []).some(
      (route) => !route.assignedDroneId || !drones.some((drone) => drone.id === route.assignedDroneId),
    ) ||
    mission.areas.some((area) => !area.assignedDroneId || !drones.some((drone) => drone.id === area.assignedDroneId));
  const [worldThumbnailUrl, setWorldThumbnailUrl] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    setWorldThumbnailUrl(null);
    if (worldAssetId) {
      void loadWorldGlbThumbnail(worldAssetId).then((blob) => {
        if (!active || !blob) return;
        objectUrl = URL.createObjectURL(blob);
        setWorldThumbnailUrl(objectUrl);
      });
    }
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [worldAssetId]);
  const isMultiDrone = drones.length > 1;
  const visibleDots = drones.slice(0, 4);
  const overflowCount = Math.max(0, drones.length - visibleDots.length);
  const showLegendStrip = isMultiDrone || unassignedBlockExists;
  return (
    <div
      className="absolute top-2 left-2 flex max-w-[calc(100%-1.5rem)] flex-col items-start gap-1.5 pointer-events-none [@media_(max-width:_61.25rem)]:max-w-[calc(100%-1rem)]"
      role="group"
      aria-label="Mission context"
    >
      <div className="flex flex-wrap items-start gap-2 [@media_(max-width:_61.25rem)]:gap-1.5">
        {isMultiDrone ? (
          <div
            className="flex h-12 items-center rounded-(--radius) border border-border bg-card pointer-events-auto [@media_(max-width:_61.25rem)]:h-10"
            data-testid="ms-drone-card"
          >
            <Button
              type="button"
              variant="ghost"
              className="flex h-full min-w-0 items-center justify-start gap-2.5 rounded-none rounded-l-[calc(var(--radius)-1px)] p-[3px] pr-2.5 text-left"
              data-testid="ms-drone-select"
              aria-label={`Manage fleet: ${drones.length} drones, primary ${mission.vehicle}`}
              onClick={() => setFleetOpen(true)}
            >
              <span
                className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-(--radius) border border-border bg-muted text-muted-foreground [@media_(max-width:_61.25rem)]:size-8 [@media_(max-width:_61.25rem)]:text-lg"
                aria-hidden="true"
              >
                <DroneThumbnailImage
                  thumbnailDataUrl={selectedDrone?.thumbnailDataUrl}
                  geometry={selectedDrone?.geometry}
                  sensors={selectedDrone?.sensors}
                  archetype={selectedDrone?.archetype}
                  className="size-full object-contain p-0.5"
                />
              </span>
              <span className="flex min-w-0 flex-col justify-center gap-0.5">
                <span className="flex items-center gap-1 whitespace-nowrap">
                  <span className="text-sm font-semibold">{drones.length} drones</span>
                  <CaretDownIcon aria-hidden="true" className="shrink-0 text-xs text-muted-foreground" />
                </span>
                <span
                  className="max-w-36 truncate whitespace-nowrap text-xs text-muted-foreground"
                  title={`Primary: ${mission.vehicle}`}
                >
                  Primary: {mission.vehicle}
                </span>
              </span>
              <span className="ml-1 flex shrink-0 items-center -space-x-1.5" aria-hidden="true">
                {visibleDots.map((drone) => (
                  <span
                    key={drone.id}
                    className="size-3.5 rounded-full ring-2 ring-card"
                    style={{ backgroundColor: MISSION_DRONE_COLOR_HEX[drone.colorToken] }}
                  />
                ))}
                {overflowCount > 0 ? (
                  <span className="grid size-4 place-items-center rounded-full bg-muted text-[0.5625rem] font-semibold text-foreground ring-2 ring-card">
                    +{overflowCount}
                  </span>
                ) : null}
              </span>
            </Button>
            <span
              className="my-2 w-px shrink-0 self-stretch bg-border"
              aria-hidden="true"
              data-testid="ms-drone-divider"
            />
            <SkyTooltip>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-full w-11 rounded-none rounded-r-[calc(var(--radius)-1px)] text-muted-foreground"
                aria-label="Manage mission fleet"
                title="Manage mission fleet"
                data-testid="ms-drone-add"
                onClick={() => setFleetOpen(true)}
              >
                <PlusIcon aria-hidden="true" />
              </Button>
            </SkyTooltip>
          </div>
        ) : (
          <Select<string>
            items={droneChoices}
            value={selectedDroneValue}
            onValueChange={(value: unknown) => {
              const selected = droneChoices.find((choice) => choice.value === String(value));
              if (selected)
                onSelectVehicle(
                  selected.value,
                  selected.label.replace(/ \(legacy\)$/, ""),
                  selected.airframe ?? selected.archetype,
                );
            }}
          >
            <div
              className="flex h-12 items-center rounded-(--radius) border border-border bg-card pointer-events-auto [@media_(max-width:_61.25rem)]:h-10"
              data-testid="ms-drone-card"
            >
              <SelectTrigger
                className="h-full min-w-0 flex-1 justify-start gap-2.5 rounded-none rounded-l-[calc(var(--radius)-1px)] border-0 bg-transparent p-[3px] pr-2.5 text-left shadow-none hover:not-data-disabled:bg-transparent hover:not-data-disabled:text-foreground active:not-data-disabled:bg-transparent active:not-data-disabled:text-foreground data-pressed:bg-transparent data-pressed:text-foreground"
                data-testid="ms-drone-select"
                aria-label={`Primary drone: ${mission.vehicle}`}
              >
                <span
                  className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-(--radius) border border-border bg-muted text-muted-foreground [@media_(max-width:_61.25rem)]:size-8 [@media_(max-width:_61.25rem)]:text-lg"
                  aria-hidden="true"
                >
                  <DroneThumbnailImage
                    thumbnailDataUrl={selectedDrone?.thumbnailDataUrl}
                    geometry={selectedDrone?.geometry}
                    sensors={selectedDrone?.sensors}
                    archetype={selectedDrone?.archetype}
                    className="size-full object-contain p-0.5"
                  />
                </span>
                <span className="flex min-w-0 flex-1 flex-col justify-center gap-0.5">
                  <span className="flex min-w-0 items-center gap-1.5 whitespace-nowrap">
                    <span
                      className="min-w-0 max-w-48 flex-[0_1_auto] truncate text-sm font-semibold [@media_(max-width:_61.25rem)]:max-w-24"
                      title={mission.vehicle}
                    >
                      {mission.vehicle}
                    </span>
                    <CaretDownIcon aria-hidden="true" className="shrink-0 text-xs text-muted-foreground" />
                  </span>
                  <span className="whitespace-nowrap text-xs text-muted-foreground">Primary</span>
                </span>
              </SelectTrigger>
              <span
                className="my-2 w-px shrink-0 self-stretch bg-border"
                aria-hidden="true"
                data-testid="ms-drone-divider"
              />
              <SkyTooltip>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-full w-11 rounded-none rounded-r-[calc(var(--radius)-1px)] text-muted-foreground"
                  aria-label="Manage mission fleet"
                  title="Manage mission fleet"
                  data-testid="ms-drone-add"
                  onClick={() => setFleetOpen(true)}
                >
                  <PlusIcon aria-hidden="true" />
                </Button>
              </SkyTooltip>
            </div>
            <SelectPortal>
              <SelectPositioner side="bottom" align="start" sideOffset={4}>
                <SelectPopup className="flex flex-col overflow-hidden">
                  <SelectList className="min-h-0 max-h-72">
                    {droneChoices.map((drone) => (
                      <SelectItem key={drone.value} value={drone.value} className="py-2">
                        <SelectItemIndicator />
                        <SelectItemText>
                          <DroneChoiceOptionContent choice={drone} isSelected={drone.value === selectedDroneValue} />
                        </SelectItemText>
                      </SelectItem>
                    ))}
                  </SelectList>
                </SelectPopup>
              </SelectPositioner>
            </SelectPortal>
          </Select>
        )}
        <MissionFleetDialog
          mission={mission}
          drones={drones}
          droneChoices={droneChoices}
          open={fleetOpen}
          onOpenChange={setFleetOpen}
          onUpdateMission={onUpdateMission}
        />
        <div
          className="flex h-12 items-center rounded-(--radius) border border-border bg-card pointer-events-auto [@media_(max-width:_61.25rem)]:h-10"
          data-testid="ms-world-card"
        >
          <Button
            type="button"
            variant="ghost"
            className="flex h-full min-w-0 items-center justify-start gap-2.5 rounded-[calc(var(--radius)-1px)] p-[3px] pr-3 text-left"
            data-testid="ms-world-select"
            aria-label={`Choose world and mission type; current world ${mission.world}, ${mission.worldType ?? "3D"}`}
            onClick={onOpenWorldPicker}
          >
            <span
              className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-(--radius) border border-border bg-background text-[1.375rem] text-muted-foreground [@media_(max-width:_61.25rem)]:size-8 [@media_(max-width:_61.25rem)]:text-lg"
              aria-hidden="true"
            >
              {worldThumbnailUrl ? (
                <img src={worldThumbnailUrl} alt="" className="size-full object-cover" />
              ) : (
                <GlobeHemisphereWestIcon />
              )}
            </span>
            <span className="flex min-w-0 flex-1 flex-col justify-center gap-0.5">
              <span className="flex min-w-0 items-center gap-1.5 whitespace-nowrap">
                <span
                  className="min-w-0 max-w-52 flex-[0_1_auto] truncate text-sm font-semibold [@media_(max-width:_61.25rem)]:max-w-35"
                  title={mission.world}
                >
                  {mission.world}
                </span>
                <CaretDownIcon aria-hidden="true" className="shrink-0 text-xs text-muted-foreground" />
              </span>
              <span className="whitespace-nowrap text-xs text-muted-foreground">{mission.worldType ?? "3D"}</span>
            </span>
          </Button>
        </div>
      </div>
      {showLegendStrip ? (
        <ul
          className="m-0 flex max-w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-(--radius) border border-border bg-card/90 px-2.5 py-1 backdrop-blur-sm pointer-events-auto"
          aria-label="Drone map legend"
          data-testid="ms-drone-map-legend"
        >
          {drones.map((drone) => (
            <li
              key={drone.id}
              className="inline-flex min-w-0 items-center gap-1.5 whitespace-nowrap text-xs text-foreground"
            >
              <span
                className="size-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: MISSION_DRONE_COLOR_HEX[drone.colorToken] }}
                aria-hidden="true"
              />
              <span className="max-w-40 truncate" title={drone.name}>
                {drone.name}
              </span>
            </li>
          ))}
          {unassignedBlockExists ? (
            <li className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs text-warning">
              <span className="size-2.5 shrink-0 rounded-full border border-dashed border-warning" aria-hidden="true" />
              Unassigned
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}
