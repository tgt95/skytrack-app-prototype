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
import { MISSION_DRONE_COLOR_HEX, type MissionDroneEntry } from "@/domain/mission-model";
import { InspectorField } from "@/features/design/controls/inspector-field";

const UNASSIGNED_VALUE = "unassigned";

export function AssignedDroneSelect({
  blockLabel,
  blockId,
  assignedDroneId,
  drones,
  onChange,
  fullWidth = false,
}: {
  blockLabel: string;
  blockId: string;
  assignedDroneId?: string | null;
  drones: MissionDroneEntry[];
  onChange: (droneId: string | null) => void;
  fullWidth?: boolean;
}) {
  const selectedIndex = drones.findIndex((drone) => drone.id === assignedDroneId);
  const selectedValue = selectedIndex >= 0 ? `member-${selectedIndex}` : UNASSIGNED_VALUE;
  const items = [
    { value: UNASSIGNED_VALUE, label: "Unassigned" },
    ...drones.map((drone, index) => ({ value: `member-${index}`, label: drone.name })),
  ];

  const selectedDrone = selectedIndex >= 0 ? drones[selectedIndex] : undefined;
  const dotFor = (drone: MissionDroneEntry | undefined) =>
    drone ? (
      <span
        className="size-2.5 shrink-0 rounded-full"
        style={{ backgroundColor: MISSION_DRONE_COLOR_HEX[drone.colorToken] }}
        aria-hidden="true"
      />
    ) : (
      <span className="size-2.5 shrink-0 rounded-full border border-dashed border-warning" aria-hidden="true" />
    );

  return (
    <InspectorField label="Assigned drone" className={fullWidth ? "w-full" : ""}>
      <Select<string>
        items={items}
        value={selectedValue}
        onValueChange={(value: unknown) => {
          const selected = String(value);
          if (selected === UNASSIGNED_VALUE) {
            onChange(null);
            return;
          }
          const index = Number(selected.slice("member-".length));
          onChange(Number.isInteger(index) ? (drones[index]?.id ?? null) : null);
        }}
      >
        <SelectTrigger
          size="sm"
          className={fullWidth ? "w-full max-w-full" : "w-36 max-w-full"}
          aria-label={`Assigned drone for ${blockLabel}`}
          data-testid={`ms-assigned-drone-${blockId.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
        >
          <SelectValue>
            <span className="flex min-w-0 items-center gap-2">
              {dotFor(selectedDrone)}
              <span className="truncate">{selectedDrone ? selectedDrone.name : "Unassigned"}</span>
            </span>
          </SelectValue>
          <SelectIcon />
        </SelectTrigger>
        <SelectPortal>
          <SelectPositioner side="bottom" align="end" sideOffset={4}>
            <SelectPopup>
              <SelectList>
                <SelectItem value={UNASSIGNED_VALUE}>
                  <SelectItemIndicator />
                  <SelectItemText>
                    <span className="flex min-w-0 items-center gap-2">
                      {dotFor(undefined)}
                      <span className="truncate">Unassigned</span>
                    </span>
                  </SelectItemText>
                </SelectItem>
                {drones.map((drone, index) => (
                  <SelectItem key={drone.id} value={`member-${index}`}>
                    <SelectItemIndicator />
                    <SelectItemText>
                      <span className="flex min-w-0 items-center gap-2">
                        {dotFor(drone)}
                        <span className="truncate">{drone.name}</span>
                      </span>
                    </SelectItemText>
                  </SelectItem>
                ))}
              </SelectList>
            </SelectPopup>
          </SelectPositioner>
        </SelectPortal>
      </Select>
    </InspectorField>
  );
}
