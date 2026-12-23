import { RadioGroup, RadioRoot } from "skytrack-ui/radio";
import { FieldLabel, FieldRoot } from "skytrack-ui/field";
import { TabsPanel } from "skytrack-ui/tabs";
import type { WorkspaceDroneProfile } from "@/features/library/database/drone-store";
import { DroneThumbnail } from "@/features/library/cards/drone-thumbnail";
import { DroneLibraryMetadata } from "@/features/library/cards/drone-library-metadata";

type DroneStepProps = {
  drones: WorkspaceDroneProfile[];
  droneId: string;
  onDroneSelect: (droneId: string) => void;
};

export function DroneStep({ drones, droneId, onDroneSelect }: DroneStepProps) {
  return (
    <TabsPanel value="3" className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
      <div className="flex flex-col gap-3">
        <FieldRoot name="wizard-drone">
          <FieldLabel id="ms-wizard-drone-label">Drone list</FieldLabel>
          <RadioGroup
            value={droneId}
            onValueChange={(value: unknown) => onDroneSelect(String(value))}
            aria-labelledby="ms-wizard-drone-label"
            className="w-full"
          >
            {drones.map((drone) => (
              <label
                key={drone.id}
                className="ms-wizard-radio-row flex items-center gap-2.5 w-full box-border py-2.5 px-3 border border-border rounded-(--radius) bg-card cursor-pointer text-sm hover:border-primary"
              >
                <DroneThumbnail drone={drone} compact />
                <span className="ms-wizard-row-text flex-[1_1_auto] min-w-0 font-medium">
                  {drone.name}
                  <span className="mt-1 block">
                    <DroneLibraryMetadata drone={drone} />
                  </span>
                </span>
                <RadioRoot value={drone.id} aria-label={drone.name} />
              </label>
            ))}
            {drones.length === 0 ? (
              <p className="ms-drone-empty-components m-0 text-muted-foreground text-xs leading-[1.5]">
                Add a Drone profile to this Workspace before creating a mission.
              </p>
            ) : null}
          </RadioGroup>
        </FieldRoot>
      </div>
    </TabsPanel>
  );
}
