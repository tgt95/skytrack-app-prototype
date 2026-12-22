// Dormant: no importer as of 2026-12-12; kept for prototype parity. Reconnect or remove in T-633 Phase 3.
import { PlusIcon } from "@phosphor-icons/react";
import { Button } from "skytrack-ui/button";
import { FormSection } from "@/ui/components/form-section";
import type { DroneHardwareComponent, DroneHardwareSpecification } from "@/features/library/database/drone-store";
import { DroneComponentRow } from "./drone-component-row";

export function DroneHardwareSection({
  components,
  onAddComponent,
  onRemoveComponent,
  onPatchComponent,
  onAddSpecification,
  onPatchSpecification,
  onRemoveSpecification,
}: {
  components: DroneHardwareComponent[];
  onAddComponent: () => void;
  onRemoveComponent: (componentId: string) => void;
  onPatchComponent: (componentId: string, patch: Partial<DroneHardwareComponent>) => void;
  onAddSpecification: (componentId: string) => void;
  onPatchSpecification: (
    componentId: string,
    specificationId: string,
    patch: Partial<DroneHardwareSpecification>,
  ) => void;
  onRemoveSpecification: (componentId: string, specificationId: string) => void;
}) {
  return (
    <FormSection
      title="Hardware components"
      titleId="ms-drone-hardware-title"
      grid={false}
      headingTestId="ms-drone-components-heading"
      action={
        <Button size="sm" variant="outline" onClick={onAddComponent}>
          <PlusIcon aria-hidden="true" /> Add component
        </Button>
      }
    >
      {components.length === 0 ? (
        <p className="ms-drone-empty-components m-0 text-muted-foreground text-xs leading-[1.5]">
          No hardware components added.
        </p>
      ) : (
        <div className=" flex flex-col gap-2" data-testid="ms-drone-component-list">
          {components.map((component, index) => (
            <DroneComponentRow
              key={component.id}
              component={component}
              index={index}
              onPatch={(patch) => onPatchComponent(component.id, patch)}
              onRemove={() => onRemoveComponent(component.id)}
              onAddSpecification={() => onAddSpecification(component.id)}
              onPatchSpecification={(specificationId, patch) =>
                onPatchSpecification(component.id, specificationId, patch)
              }
              onRemoveSpecification={(specificationId) => onRemoveSpecification(component.id, specificationId)}
            />
          ))}
        </div>
      )}
    </FormSection>
  );
}
