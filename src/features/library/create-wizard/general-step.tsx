import { FieldControl, FieldLabel, FieldRoot } from "skytrack-ui/field";
import { AppSelect } from "@/ui/components/app-select";
import { TabsPanel } from "skytrack-ui/tabs";

type GeneralStepProps = {
  title: string;
  onTitleChange: (title: string) => void;
  onNext: () => void;
  projects: { id: string; name: string }[];
  projectId: string;
  onProjectChange: (projectId: string) => void;
};

export function GeneralStep({ title, onTitleChange, onNext, projects, projectId, onProjectChange }: GeneralStepProps) {
  return (
    <TabsPanel value="1" className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
      <div className="flex flex-col gap-3">
        <FieldRoot name="wizard-mission-name">
          <FieldLabel>Mission name</FieldLabel>
          <FieldControl
            value={title}
            onValueChange={(value) => onTitleChange(typeof value === "string" ? value : "")}
            placeholder="Enter mission name"
            maxLength={120}
            aria-label="Mission name"
            autoFocus
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                onNext();
              }
            }}
          />
        </FieldRoot>
        <FieldRoot name="wizard-project">
          <FieldLabel id="ms-wizard-project-label">Project</FieldLabel>
          <AppSelect
            items={projects.map((project) => ({ value: project.id, label: project.name }))}
            value={projectId}
            onValueChange={onProjectChange}
            ariaLabel="Project"
            placeholder="Select a project"
          />
        </FieldRoot>
      </div>
    </TabsPanel>
  );
}
