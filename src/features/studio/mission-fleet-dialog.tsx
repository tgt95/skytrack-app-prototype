import { CheckIcon, TrashIcon, XIcon } from "@phosphor-icons/react";
import { Button } from "skytrack-ui/button";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogFooter,
  DialogHeader,
  DialogPopup,
  DialogPortal,
  DialogTitle,
} from "skytrack-ui/dialog";
import { FieldDescription, FieldLabel, FieldRoot } from "skytrack-ui/field";
import {
  Select,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectIcon,
  SelectList,
  SelectPopup,
  SelectPortal,
  SelectPositioner,
  SelectTrigger,
  SelectValue,
} from "skytrack-ui/select";
import {
  MISSION_DRONE_COLOR_HEX,
  addMissionDroneProfile,
  promoteMissionDrone,
  removeMissionDrone,
  type MissionDroneEntry,
  type StudioMission,
} from "@/domain/mission-model";
import {
  DroneChoiceOptionContent,
  DroneChoiceThumbnail,
  formatDroneAccessoriesInfo,
  type DroneChoiceOption,
} from "./drone-choice-option";
import { SkyTooltip } from "@/ui/components/sky-tooltip";

export function MissionFleetDialog({
  mission,
  drones,
  droneChoices,
  open,
  onOpenChange,
  onUpdateMission,
}: {
  mission: StudioMission;
  drones: MissionDroneEntry[];
  droneChoices: DroneChoiceOption[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpdateMission: (next: StudioMission, label?: string) => void;
}) {
  const workspaceProfiles = droneChoices.filter((choice) => !choice.value.startsWith("legacy:"));
  const selectedProfileIds = workspaceProfiles
    .filter((choice) => drones.some((drone) => drone.profileId === choice.value))
    .map((choice) => choice.value);

  const handleFleetSelectionChange = (nextValues: string[]) => {
    const prevSet = new Set(selectedProfileIds);
    const nextSet = new Set(nextValues);
    const added = nextValues.filter((id) => !prevSet.has(id));
    const removed = selectedProfileIds.filter((id) => !nextSet.has(id));
    if (added.length === 0 && removed.length === 0) return;

    let nextMission = mission;
    const labels: string[] = [];
    for (const profileId of added) {
      const choice = workspaceProfiles.find((entry) => entry.value === profileId);
      if (!choice) continue;
      nextMission = addMissionDroneProfile(nextMission, {
        profileId: choice.value,
        name: choice.label,
        airframe: choice.airframe ?? choice.archetype ?? "Unknown airframe",
      });
      labels.push(`${choice.label} added`);
    }
    for (const profileId of removed) {
      const member = (nextMission.drones ?? []).find((drone) => drone.profileId === profileId);
      if (!member || (nextMission.drones?.length ?? 0) <= 1) continue;
      nextMission = removeMissionDrone(nextMission, member.id);
      labels.push(`${member.name} removed`);
    }
    if (nextMission !== mission) {
      onUpdateMission(nextMission, `${labels.join(", ")}.`);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPortal>
        <DialogBackdrop />
        <DialogPopup
          aria-label="Mission fleet"
          data-testid="ms-mission-fleet-dialog"
          className="max-h-[min(82dvh,44rem)] gap-0 overflow-hidden p-0"
        >
          <DialogHeader className="shrink-0 px-6 pt-5">
            <div className="flex items-center justify-between gap-3">
              <DialogTitle>Mission fleet</DialogTitle>
              <SkyTooltip>
                <DialogClose
                  size="icon-sm"
                  variant="ghost"
                  aria-label="Close mission fleet"
                  title="Close mission fleet"
                >
                  <XIcon aria-hidden="true" />
                </DialogClose>
              </SkyTooltip>
            </div>
          </DialogHeader>
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-6 py-4">
            <FieldRoot>
              <FieldLabel>Select drones</FieldLabel>
              {workspaceProfiles.length > 0 ? (
                <Select<string, true>
                  multiple
                  items={workspaceProfiles.map((choice) => ({ value: choice.value, label: choice.label }))}
                  value={selectedProfileIds}
                  onValueChange={(nextValues) => {
                    if (Array.isArray(nextValues)) handleFleetSelectionChange(nextValues);
                  }}
                >
                  <SelectTrigger aria-label="Select Workspace Drone profiles" data-testid="ms-fleet-add-select">
                    <SelectValue placeholder="Choose drone profiles">
                      {(values: string[]) =>
                        values.length === 0
                          ? "Choose drone profiles"
                          : `${values.length} ${values.length === 1 ? "drone" : "drones"} selected`
                      }
                    </SelectValue>
                    <SelectIcon />
                  </SelectTrigger>
                  <SelectPortal>
                    <SelectPositioner side="bottom" align="start" sideOffset={4}>
                      <SelectPopup className="flex flex-col overflow-hidden">
                        <SelectList className="min-h-0 max-h-72">
                          {workspaceProfiles.map((choice) => {
                            const isSelected = selectedProfileIds.includes(choice.value);
                            const isOnlyRemaining = isSelected && drones.length <= 1;
                            return (
                              <SelectItem
                                key={choice.value}
                                value={choice.value}
                                disabled={isOnlyRemaining}
                                className="py-2"
                              >
                                <SelectItemIndicator />
                                <SelectItemText>
                                  <DroneChoiceOptionContent choice={choice} isSelected={isSelected} />
                                </SelectItemText>
                              </SelectItem>
                            );
                          })}
                        </SelectList>
                      </SelectPopup>
                    </SelectPositioner>
                  </SelectPortal>
                </Select>
              ) : (
                <FieldDescription>No Workspace Drone profiles are available in this Workspace.</FieldDescription>
              )}
            </FieldRoot>
            <ol className="m-0 flex list-none flex-col gap-2 p-0" aria-label="Mission fleet members">
              {drones.map((drone, index) => {
                const matchedChoice: DroneChoiceOption = droneChoices.find(
                  (choice) => choice.value === drone.profileId,
                ) ?? {
                  value: drone.profileId ?? drone.id,
                  label: drone.name,
                  airframe: drone.airframe,
                };
                const accessoriesInfo = formatDroneAccessoriesInfo(matchedChoice);
                return (
                  <li
                    key={drone.id}
                    className="flex min-w-0 items-center gap-3.5 rounded-(--radius) border border-border p-1 pr-3"
                    data-testid={`ms-fleet-drone-${index + 1}`}
                  >
                    <span className="relative shrink-0">
                      <DroneChoiceThumbnail choice={matchedChoice} size="lg" />
                      <span
                        className="absolute -right-1 bottom-0 size-2 rounded-full ring-2 ring-background"
                        style={{ backgroundColor: MISSION_DRONE_COLOR_HEX[drone.colorToken] }}
                        title={`D${index + 1}`}
                        aria-hidden="true"
                      />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="truncate font-medium w-full" title={drone.name}>
                          {drone.name}
                        </span>
                        {index === 0 ? (
                          <span className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                            <CheckIcon aria-hidden="true" /> Primary
                          </span>
                        ) : null}
                      </span>
                      <span className="truncate text-xs text-muted-foreground" title={accessoriesInfo}>
                        {accessoriesInfo}
                      </span>
                    </span>
                    <span className="ml-auto flex shrink-0 items-center gap-2">
                      {index > 0 ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          data-testid={`ms-fleet-promote-${index + 1}`}
                          onClick={() =>
                            onUpdateMission(
                              promoteMissionDrone(mission, drone.id),
                              `${drone.name} is now the primary drone.`,
                            )
                          }
                        >
                          Make primary
                        </Button>
                      ) : null}
                      <SkyTooltip>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          data-testid={`ms-fleet-remove-${index + 1}`}
                          aria-label={`Remove ${drone.name} from mission`}
                          title={
                            drones.length <= 1
                              ? "A mission must keep at least one drone."
                              : `Remove ${drone.name} from mission`
                          }
                          disabled={drones.length <= 1}
                          onClick={() =>
                            onUpdateMission(
                              removeMissionDrone(mission, drone.id),
                              `${drone.name} removed. Its Route and Area assignments are Unassigned.`,
                            )
                          }
                        >
                          <TrashIcon aria-hidden="true" />
                        </Button>
                      </SkyTooltip>
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>
          <DialogFooter className="shrink-0 px-6 py-4">
            <DialogClose variant="outline">Done</DialogClose>
          </DialogFooter>
        </DialogPopup>
      </DialogPortal>
    </Dialog>
  );
}
