import { useEffect, useState } from "react";
import { CaretDownIcon, DroneIcon, GlobeHemisphereWestIcon, PlusIcon } from "@phosphor-icons/react";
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
import type { StudioMission } from "@/domain/mission-model";
import { SkyTooltip } from "@/ui/components/sky-tooltip";
import { loadWorldGlbThumbnail } from "@/features/library/database/world-glb-asset-access";
import { DronePreview, DroneArchetypeContext } from "@/features/library/drone-profile/preview/drone-preview";
import { resolveQuadArchetypeShape } from "@/features/library/drone-profile/quad-drone-archetypes";
import { DEFAULT_DRONE_GEOMETRY } from "@/domain/drone-geometry";
import type { DroneGeometry } from "@/domain/drone-geometry";
import type { DroneSensorProfile } from "@/domain/drone-onboarding";

export interface DroneChoice {
  value: string;
  label: string;
  thumbnailDataUrl?: string;
  geometry?: DroneGeometry;
  sensors?: DroneSensorProfile[];
  archetype?: string;
}

interface MissionContextCardsProps {
  mission: StudioMission;
  droneChoices: DroneChoice[];
  selectedDroneValue: string;
  onSelectVehicle: (droneId: string, label: string) => void;
  onOpenWorldPicker: () => void;
  worldAssetId?: string;
}

export function MissionContextCards({
  mission,
  droneChoices,
  selectedDroneValue,
  onSelectVehicle,
  onOpenWorldPicker,
  worldAssetId,
}: MissionContextCardsProps) {
  const selectedDrone = droneChoices.find((choice) => choice.value === selectedDroneValue);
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
  return (
    <div
      className="absolute top-2 left-2 flex w-max max-w-[min(40rem,calc(100%-1.5rem))] items-stretch gap-2 pointer-events-none [@media_(max-width:_61.25rem)]:gap-1.5 [@media_(max-width:_61.25rem)]:max-w-[min(32.5rem,calc(100%-1rem))] [@media_(max-width:_61.25rem)]:flex-wrap"
      role="group"
      aria-label="Mission context"
    >
      <Select<string>
        items={droneChoices}
        value={selectedDroneValue}
        onValueChange={(value: unknown) => {
          const selected = droneChoices.find((choice) => choice.value === String(value));
          if (selected) onSelectVehicle(selected.value, selected.label.replace(/ \(legacy\)$/, ""));
        }}
      >
        <div
          className="flex items-center rounded-(--radius) border border-border bg-card p-0.5 pointer-events-auto"
          data-testid="ms-drone-card"
        >
          <SelectTrigger
            className="min-w-0 flex-1 justify-start gap-1.5 border-0 bg-transparent p-0.5 text-left shadow-none hover:not-data-disabled:bg-transparent hover:not-data-disabled:text-foreground active:not-data-disabled:bg-transparent active:not-data-disabled:text-foreground data-pressed:bg-transparent data-pressed:text-foreground"
            data-testid="ms-drone-select"
            aria-label={`Vehicle: ${mission.vehicle}`}
          >
            <span
              className="grid size-10 shrink-0 place-items-center rounded-(--radius) border border-border bg-background text-muted-foreground [@media_(max-width:_61.25rem)]:size-8 [@media_(max-width:_61.25rem)]:text-lg"
              aria-hidden="true"
            >
              {selectedDrone?.thumbnailDataUrl ? (
                <img
                  src={selectedDrone.thumbnailDataUrl}
                  alt=""
                  className="size-full rounded-(--radius) object-cover"
                />
              ) : selectedDrone?.geometry ? (
                <DroneArchetypeContext.Provider
                  value={resolveQuadArchetypeShape(selectedDrone.archetype) ?? "blank-legacy"}
                >
                  <DronePreview
                    profile={selectedDrone.geometry ?? DEFAULT_DRONE_GEOMETRY}
                    sensors={selectedDrone.sensors ?? []}
                    viewMode="isometric"
                    resetKey={0}
                    compact
                    interactive={false}
                  />
                </DroneArchetypeContext.Provider>
              ) : (
                <DroneIcon />
              )}
            </span>
            <span className="flex min-w-0 flex-1 flex-col justify-center gap-0.5">
              <span className="flex min-w-0 items-center gap-1.5">
                <span
                  className="min-w-0 max-w-55 flex-[0_1_auto] truncate text-sm font-medium [@media_(max-width:_61.25rem)]:max-w-24"
                  title={mission.vehicle}
                >
                  {mission.vehicle}
                </span>
                <CaretDownIcon aria-hidden="true" className="shrink-0 text-sm text-muted-foreground" />
              </span>
              <span className="text-sm text-muted-foreground">All routes</span>
            </span>
          </SelectTrigger>
          <span
            className="mx-2 my-1 w-px shrink-0 self-stretch bg-border [@media_(max-width:_61.25rem)]:mx-1.5"
            aria-hidden="true"
            data-testid="ms-drone-divider"
          />
          <SkyTooltip>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="text-muted-foreground"
              data-testid="ms-drone-add"
              disabled
              aria-label="Add drone"
              title="Add drone"
            >
              <PlusIcon aria-hidden="true" />
            </Button>
          </SkyTooltip>
        </div>
        <SelectPortal>
          <SelectPositioner side="bottom" align="start" sideOffset={4}>
            <SelectPopup>
              <SelectList>
                {droneChoices.map((drone) => (
                  <SelectItem key={drone.value} value={drone.value}>
                    <SelectItemIndicator />
                    <SelectItemText>{drone.label}</SelectItemText>
                  </SelectItem>
                ))}
              </SelectList>
            </SelectPopup>
          </SelectPositioner>
        </SelectPortal>
      </Select>
      <div
        className="flex items-center rounded-(--radius) border border-border bg-card p-0.5 pointer-events-auto"
        data-testid="ms-drone-card"
      >
        <Button
          type="button"
          variant="ghost"
          className="flex h-auto min-w-0 items-center justify-start gap-3 rounded-(--radius) p-0.5 text-left"
          data-testid="ms-world-select"
          aria-label={`Choose world and mission type; current world ${mission.world}, ${mission.worldType ?? "3D"}`}
          onClick={onOpenWorldPicker}
        >
          <span
            className="grid size-10 shrink-0 place-items-center rounded-(--radius) border border-border bg-background text-[1.375rem] text-muted-foreground [@media_(max-width:_61.25rem)]:size-8 [@media_(max-width:_61.25rem)]:text-lg"
            aria-hidden="true"
          >
            {worldThumbnailUrl ? (
              <img src={worldThumbnailUrl} alt="" className="size-full rounded-(--radius) object-cover" />
            ) : (
              <GlobeHemisphereWestIcon />
            )}
          </span>
          <span className="flex min-w-0 flex-1 flex-col justify-center gap-0.5">
            <span className="flex min-w-0 items-center gap-1.5">
              <span
                className="min-w-0 max-w-55 flex-[0_1_auto] truncate text-sm font-semibold [@media_(max-width:_61.25rem)]:max-w-35"
                title={mission.world}
              >
                {mission.world}
              </span>
              <CaretDownIcon aria-hidden="true" className="shrink-0 text-sm text-muted-foreground" />
            </span>
            <span className="text-xs text-muted-foreground">{mission.worldType ?? "3D"}</span>
          </span>
        </Button>
      </div>
    </div>
  );
}
