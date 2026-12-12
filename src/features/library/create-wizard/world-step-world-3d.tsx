import { GlobeHemisphereWestIcon } from "@phosphor-icons/react";
import { Button } from "skytrack-ui/button";
import {
  Attachment,
  AttachmentContent,
  AttachmentDescription,
  AttachmentMedia,
  AttachmentTitle,
} from "skytrack-ui/attachment";
import { RadioGroup, RadioRoot } from "skytrack-ui/radio";
import { FieldDescription, FieldLabel, FieldRoot } from "skytrack-ui/field";
import type { WorkspaceWorldRecord } from "@/features/library/database/workspace-resources-store";

type World3DSelectionProps = {
  worlds: WorkspaceWorldRecord[];
  worldId: string;
  onWorldSelect: (worldId: string) => void;
  importingWorld: boolean;
  worldImportMessage: string | null;
  openImport: () => void;
};

export function World3DSelection({
  worlds,
  worldId,
  onWorldSelect,
  importingWorld,
  worldImportMessage,
  openImport,
}: World3DSelectionProps) {
  return (
    <>
      <FieldRoot>
        <div className="flex w-full flex-row items-center justify-between gap-3">
          <FieldLabel id="ms-wizard-world-label">World list</FieldLabel>
          <Button
            type="button"
            size="sm"
            variant="link"
            disabled={importingWorld}
            onClick={openImport}
            data-testid="ms-wizard-import-world"
          >
            Import world
          </Button>
        </div>
        <RadioGroup
          value={worldId}
          onValueChange={(value: unknown) => onWorldSelect(String(value))}
          aria-labelledby="ms-wizard-world-label"
          className="w-full"
        >
          {worlds.map((world) => (
            <label key={world.id} className="block w-full cursor-pointer">
              <Attachment
                data-selected={world.id === worldId}
                className="w-full gap-2.5 px-3 py-2.5 transition-colors hover:border-primary/60 data-[selected=true]:border-primary has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring"
              >
                <AttachmentMedia>
                  <GlobeHemisphereWestIcon aria-hidden="true" className="size-5 text-muted-foreground" />
                </AttachmentMedia>
                <AttachmentContent className="gap-1">
                  <AttachmentTitle>{world.name}</AttachmentTitle>
                  <AttachmentDescription className="w-fit rounded-(--radius) bg-muted px-2 py-0.5 font-semibold">
                    {world.status}
                  </AttachmentDescription>
                </AttachmentContent>
                <RadioRoot value={world.id} aria-label={`${world.name} · ${world.status}`} />
              </Attachment>
            </label>
          ))}
        </RadioGroup>
        {worlds.length === 0 ? (
          <FieldDescription>
            Import a .glb file to add a 3D World. Imported files stay in this browser.
          </FieldDescription>
        ) : (
          <FieldDescription>
            Select a World or import a .glb file. Imported models will replace the 3D World in the mission.
          </FieldDescription>
        )}
        {importingWorld ? (
          <FieldDescription role="status">Importing the GLB and creating its local preview…</FieldDescription>
        ) : null}
        {worldImportMessage ? <FieldDescription role="status">{worldImportMessage}</FieldDescription> : null}
      </FieldRoot>
    </>
  );
}
