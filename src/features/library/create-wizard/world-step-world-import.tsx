import { Button } from "skytrack-ui/button";
import {
  Dialog,
  DialogBackdrop,
  DialogFooter,
  DialogHeader,
  DialogPopup,
  DialogPortal,
  DialogTitle,
} from "skytrack-ui/dialog";
import { Dropzone } from "skytrack-ui/dropzone";
import { FieldControl, FieldDescription, FieldError, FieldLabel, FieldRoot } from "skytrack-ui/field";
import { RequiredMarker } from "@/ui/components/required-marker";

type WorldImportDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  submitting: boolean;
  worldName: string;
  onWorldNameChange: (value: string) => void;
  nameError: string;
  fileError: string;
  importError: string;
  worldFile: File | null;
  onSelectWorldFile: (files: File[]) => void;
  onRemoveWorldFile: () => void;
  onSubmit: () => void;
};

export function WorldImportDialog({
  open,
  onOpenChange,
  submitting,
  worldName,
  onWorldNameChange,
  nameError,
  fileError,
  importError,
  worldFile,
  onSelectWorldFile,
  onRemoveWorldFile,
  onSubmit,
}: WorldImportDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && submitting) return;
        onOpenChange(nextOpen);
      }}
    >
      <DialogPortal>
        <DialogBackdrop />
        <DialogPopup aria-label="Import World" data-testid="ms-wizard-import-world-dialog">
          <DialogHeader>
            <div className="flex items-center gap-3">
              {/* <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={submitting}
                aria-label="Back to World list"
                onClick={() => onOpenChange(false)}
              >
                <ArrowLeftIcon aria-hidden="true" />
              </Button> */}
              <DialogTitle className="heading">Import World</DialogTitle>
            </div>
          </DialogHeader>
          <div className="ms-lib-form flex flex-col gap-3 py-1 px-0">
            <FieldRoot name="world-name" invalid={Boolean(nameError)}>
              <FieldLabel>
                World name <RequiredMarker />
              </FieldLabel>
              <FieldControl
                autoFocus
                required
                value={worldName}
                onValueChange={(value: unknown) => onWorldNameChange(String(value))}
                placeholder="Enter a World name"
                aria-label="World name"
                data-testid="ms-wizard-world-name"
              />
              {nameError ? <FieldError match={true}>{nameError}</FieldError> : null}
            </FieldRoot>
            <FieldRoot invalid={Boolean(fileError || importError)} data-testid="ms-wizard-world-file-field">
              <FieldLabel id="ms-wizard-world-file-label">
                World file <RequiredMarker />
              </FieldLabel>
              <Dropzone
                className="w-full"
                accept=".glb,model/gltf-binary"
                multiple={false}
                disabled={submitting}
                aria-labelledby="ms-wizard-world-file-label"
                data-testid="ms-wizard-world-file-dropzone"
                buttonLabel={worldFile ? "Choose another GLB" : "Choose GLB file"}
                hint="Choose a .glb model or drop it here."
                onFilesSelected={onSelectWorldFile}
              />
              {worldFile ? (
                <FieldDescription>
                  Selected: {worldFile.name}
                  <Button type="button" size="sm" variant="outline" disabled={submitting} onClick={onRemoveWorldFile}>
                    Remove file
                  </Button>
                </FieldDescription>
              ) : null}
              {fileError || importError ? <FieldError match={true}>{fileError || importError}</FieldError> : null}
            </FieldRoot>
          </div>
          <DialogFooter className="flex-row flex-wrap items-center justify-end">
            <Button
              type="button"
              variant="secondary"
              disabled={submitting}
              onClick={() => onOpenChange(false)}
              size="default"
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="default"
              disabled={submitting}
              onClick={onSubmit}
              data-testid="ms-wizard-import-world-submit"
              size="default"
            >
              {submitting ? "Importing…" : "Import world"}
            </Button>
          </DialogFooter>
        </DialogPopup>
      </DialogPortal>
    </Dialog>
  );
}
