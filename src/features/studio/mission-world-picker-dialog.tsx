import { useEffect, useState } from "react";
import { Button } from "skytrack-ui/button";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPopup,
  DialogPortal,
  DialogTitle,
} from "skytrack-ui/dialog";
import { FieldDescription, FieldItem, FieldLabel, FieldRoot } from "skytrack-ui/field";
import { Dropzone } from "skytrack-ui/dropzone";
import { RadioGroup, RadioRoot } from "skytrack-ui/radio";
import { Tabs, TabsList, TabsPanel, TabsTab } from "skytrack-ui/tabs";
import type { StudioMission } from "@/domain/mission-model";
import { describeSiteChangeImpact } from "@/domain/mission-site-change";
import { AppSelect } from "@/ui/components/app-select";

interface MissionWorldPickerDialogProps {
  restoreDialogFocus: () => HTMLElement | null;
  mission: StudioMission;
  simActive: boolean;
  worldOptions: {
    id: string;
    name: string;
    glbAssetId?: string;
    glbFileName?: string;
  }[];
  selectOptions: { value: string; label: string }[];
  worldPickerOpen: boolean;
  onWorldPickerOpenChange: (open: boolean) => void;
  onSelectWorld: (worldId: string) => void;
  onSelectWorldType: (worldType: "2D" | "3D") => void;
  onApplyWorldSelection?: (options: { worldType: "2D" | "3D"; worldId?: string; resetGeometry: boolean }) => void;
  onImportWorld: (file: File) => Promise<void>;
}

export function MissionWorldPickerDialog({
  restoreDialogFocus,
  mission,
  simActive,
  worldOptions,
  selectOptions,
  worldPickerOpen,
  onWorldPickerOpenChange,
  onSelectWorld,
  onSelectWorldType,
  onApplyWorldSelection,
  onImportWorld,
}: MissionWorldPickerDialogProps) {
  const [isImporting, setIsImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [stagedWorldType, setStagedWorldType] = useState<"2D" | "3D">(mission.worldType ?? "3D");
  const [stagedWorldId, setStagedWorldId] = useState(mission.worldId ?? "");
  const [resetGeometry, setResetGeometry] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  useEffect(() => {
    if (!worldPickerOpen) {
      setReviewOpen(false);
      return;
    }
    setStagedWorldType(mission.worldType ?? "3D");
    setStagedWorldId(mission.worldId ?? worldOptions.find((world) => world.name === mission.world)?.id ?? "");
    setResetGeometry(false);
    setReviewOpen(false);
  }, [mission.world, mission.worldId, mission.worldType, worldOptions, worldPickerOpen]);
  const selectedWorld =
    worldOptions.find((world) => world.id === mission.worldId) ??
    worldOptions.find((world) => world.name === mission.world);
  const stagedWorld = worldOptions.find((world) => world.id === stagedWorldId);
  const selectionChanged =
    stagedWorldType !== (mission.worldType ?? "3D") ||
    (stagedWorldType === "3D" && stagedWorldId !== (mission.worldId ?? ""));
  const commitSelection = (nextResetGeometry: boolean) => {
    if (onApplyWorldSelection) {
      onApplyWorldSelection({
        worldType: stagedWorldType,
        worldId: stagedWorldType === "3D" ? stagedWorldId || stagedWorld?.id : undefined,
        resetGeometry: nextResetGeometry,
      });
    } else {
      if (stagedWorldType !== (mission.worldType ?? "3D")) onSelectWorldType(stagedWorldType);
      else if (stagedWorldType === "3D" && stagedWorldId) onSelectWorld(stagedWorldId);
    }
    setReviewOpen(false);
    onWorldPickerOpenChange(false);
  };
  const impact = describeSiteChangeImpact(mission);
  const importWorldFiles = async (files: File[]) => {
    if (files.length > 1) {
      setImportError("Import one .glb file at a time.");
      return;
    }
    const file = files[0];
    if (!file) return;
    setImportError(null);
    setIsImporting(true);
    try {
      await onImportWorld(file);
    } catch (error) {
      setImportError(
        error instanceof Error ? error.message : "This GLB could not be imported. Choose another file and try again.",
      );
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <Dialog open={worldPickerOpen} onOpenChange={onWorldPickerOpenChange}>
      <DialogPortal>
        <DialogBackdrop />
        <DialogPopup
          aria-label={mission.worldType === "2D" ? "Choose mission type" : "Choose mission type and world"}
          finalFocus={restoreDialogFocus}
          data-testid="ms-world-picker"
        >
          <DialogHeader>
            <DialogTitle className="heading">Choose world</DialogTitle>
          </DialogHeader>
          <FieldRoot>
            <FieldLabel>Mission mode</FieldLabel>
            <Tabs
              value={stagedWorldType}
              onValueChange={(value) => {
                if (value === "2D" || value === "3D") {
                  setStagedWorldType(value);
                  if (value === "2D") setStagedWorldId("");
                  else if (!stagedWorldId) setStagedWorldId(worldOptions[0]?.id ?? "");
                }
              }}
              className="max-w-none"
              data-testid="ms-world-type-tabs"
            >
              <TabsList variant="filled" className=" w-full" aria-label="Mission type">
                <TabsTab value="2D" variant="filled" className="ms-world-type-tab flex-[1_1_0] justify-center">
                  2D
                </TabsTab>
                <TabsTab value="3D" variant="filled" className="ms-world-type-tab flex-[1_1_0] justify-center">
                  3D
                </TabsTab>
              </TabsList>
              <TabsPanel
                value="2D"
                className="ms-world-type-panel w-full [border:0] rounded-none bg-transparent p-0 text-inherit"
              >
                <span className="text-sm text-muted-foreground">
                  2D photogrammetry missions use reconnaissance planning
                </span>
                <span className="ms-sr absolute w-px h-px overflow-hidden [clip:rect(0_0_0_0)] whitespace-nowrap">
                  2D photogrammetry does not require selecting a World.
                </span>
              </TabsPanel>
              <TabsPanel
                value="3D"
                className="ms-world-type-panel w-full [border:0] rounded-none bg-transparent p-0 text-inherit flex flex-col gap-4"
              >
                <p className="m-0 text-sm text-muted-foreground">
                  Import a GLB to replace this mission’s 3D World. Its origin anchors to the mission location. Routes
                  and mission geometry stay in place. The file and card preview stay in this browser.
                </p>
                <FieldRoot className="ms-field flex flex-col gap-1">
                  <FieldLabel>World</FieldLabel>
                  <AppSelect
                    items={selectOptions}
                    value={stagedWorldId || selectedWorld?.id || ""}
                    onValueChange={(value) => setStagedWorldId(String(value))}
                    triggerTestId="ms-world-picker-select"
                  />
                  <FieldDescription>
                    {selectedWorld?.glbAssetId ? (
                      <>GLB model: {selectedWorld.glbFileName ?? selectedWorld.name}</>
                    ) : null}
                  </FieldDescription>
                </FieldRoot>
                <FieldRoot className="ms-field flex flex-col gap-1">
                  <FieldLabel>Import 3D World</FieldLabel>
                  <Dropzone
                    accept=".glb,model/gltf-binary"
                    multiple={false}
                    disabled={isImporting}
                    buttonLabel={isImporting ? "Importing GLB…" : "Choose GLB file"}
                    hint="Drop one .glb file here. We validate the model and make a mission-card preview."
                    onFilesSelected={importWorldFiles}
                    data-testid="ms-world-glb-dropzone"
                  />
                </FieldRoot>
                {importError ? (
                  <p role="alert" className="m-0 text-sm text-destructive" data-testid="ms-world-glb-error">
                    {importError}
                  </p>
                ) : null}
              </TabsPanel>
            </Tabs>
          </FieldRoot>
          <DialogFooter className="flex-row flex-wrap items-center justify-end">
            <DialogClose className="w-auto flex-[0_0_auto]" size="default">
              Cancel
            </DialogClose>
            <Button
              type="button"
              variant="default"
              size="default"
              className="w-auto flex-[0_0_auto]"
              disabled={!selectionChanged}
              onClick={() => {
                if (selectionChanged && (impact.total > 0 || simActive)) {
                  setReviewOpen(true);
                  return;
                }
                commitSelection(false);
              }}
            >
              {selectionChanged ? "Apply changes" : "Done"}
            </Button>
          </DialogFooter>
          <Dialog open={reviewOpen} onOpenChange={setReviewOpen}>
            <DialogPortal>
              <DialogBackdrop />
              <DialogPopup aria-label="Review site change" data-testid="ms-site-change-review">
                <DialogHeader>
                  <DialogTitle className="heading">Review site change</DialogTitle>
                  <DialogDescription>
                    This mission has {impact.routes} routes / {impact.authoredWaypoints} waypoints / {impact.areas}{" "}
                    areas / {impact.avoids} zones.
                    {simActive ? " Applying this change will stop the running simulation." : ""}
                  </DialogDescription>
                </DialogHeader>
                <FieldRoot className="w-full gap-2">
                  <RadioGroup
                    aria-label="Site geometry handling"
                    value={resetGeometry ? "clear" : "keep"}
                    onValueChange={(value) => setResetGeometry(value === "clear")}
                    className="w-full gap-3"
                  >
                    <FieldItem className="w-full">
                      <FieldLabel className="flex w-full cursor-pointer items-start gap-2.5 font-normal">
                        <RadioRoot value="keep" className="mt-0.5" />
                        <span className="flex flex-col gap-0.5">
                          <span className="font-medium text-foreground">Keep existing geometry</span>
                          <span className="text-sm text-muted-foreground">
                            Keep relative ENU geometry in place. Home may re-align to the selected 3D World.
                          </span>
                        </span>
                      </FieldLabel>
                    </FieldItem>
                    <FieldItem className="w-full">
                      <FieldLabel className="flex w-full cursor-pointer items-start gap-2.5 font-normal">
                        <RadioRoot value="clear" className="mt-0.5" />
                        <span className="flex flex-col gap-0.5">
                          <span className="font-medium text-foreground">Clear geometry</span>
                          <span className="text-sm text-muted-foreground">
                            Start fresh on the new site or mission mode.
                          </span>
                        </span>
                      </FieldLabel>
                    </FieldItem>
                  </RadioGroup>
                </FieldRoot>
                <DialogFooter className="flex-row flex-wrap items-center justify-end">
                  <DialogClose className="w-auto flex-[0_0_auto]" size="default">
                    Cancel
                  </DialogClose>
                  <Button
                    type="button"
                    variant="default"
                    size="default"
                    className="w-auto flex-[0_0_auto]"
                    onClick={() => commitSelection(resetGeometry)}
                  >
                    Apply changes
                  </Button>
                </DialogFooter>
              </DialogPopup>
            </DialogPortal>
          </Dialog>
        </DialogPopup>
      </DialogPortal>
    </Dialog>
  );
}
