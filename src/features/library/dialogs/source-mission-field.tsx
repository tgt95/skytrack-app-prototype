import { FieldLabel, FieldRoot } from "skytrack-ui/field";
import { AppSelect } from "@/ui/components/app-select";

export interface SourceMissionOption {
  id: string;
  projectName: string;
  missionName: string;
}

export function SourceMissionField({
  missions,
  value,
  onChange,
}: {
  missions: SourceMissionOption[];
  value: string;
  onChange: (id: string, label: string) => void;
}) {
  return (
    <FieldRoot className="ms-field flex flex-col gap-1 ms-drone-form-wide col-span-full [@media_(max-width:_45rem)]:col-auto">
      <FieldLabel>Source 2D mission</FieldLabel>
      <AppSelect<string>
        items={missions.map((mission) => ({
          value: mission.id,
          label: `${mission.projectName} · ${mission.missionName}`,
        }))}
        value={value}
        onValueChange={(id) => {
          const selected = missions.find((mission) => mission.id === id);
          onChange(id, selected ? `${selected.projectName} · ${selected.missionName}` : "");
        }}
        ariaLabel="Source 2D mission"
        placeholder={missions.length ? "Select a saved 2D mission" : "No saved 2D missions in this Workspace"}
      />
    </FieldRoot>
  );
}
