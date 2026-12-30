import { useState } from "react";
import { Tabs, TabsList, TabsPanel, TabsTab } from "skytrack-ui/tabs";
import { FieldLabel, FieldRoot } from "skytrack-ui/field";
import type {
  WorkspaceMapDatasetRecord,
  WorkspaceWorldRecord,
} from "@/features/library/database/workspace-resources-store";
import type { MapDataFileRecord } from "@/features/map-data/map-data";
import { WorldImportDialog } from "@/features/library/worlds/world-import-dialog";
import { World2DPanel } from "./world-2d-panel";
import { World3DSelection } from "./world-step-world-3d";
import type { World2DWizardController } from "./use-world-2d-wizard";

export {
  canUseGedtm30ForMapData,
  createEmptyWorld2DDraft,
  isCurrentMapDatasetLoad,
  resolveSelectedMapDataTerrain,
  selectCoverageTerrainWhenAllowed,
} from "./use-world-2d-wizard";
export type { World2DDraft } from "./use-world-2d-wizard";

type WorldStepProps = {
  wizardStep: 1 | 2 | 3;
  worldType: "2D" | "3D";
  onWorldTypeChange: (worldType: "2D" | "3D") => void;
  worlds: WorkspaceWorldRecord[];
  worldId: string;
  onWorldSelect: (worldId: string) => void;
  workspaceId: string;
  persistWorld: (world: WorkspaceWorldRecord, mode: "create" | "edit") => boolean;
  onWorldImported: (world: WorkspaceWorldRecord) => void;
  importingWorld: boolean;
  worldImportMessage: string | null;
  onAnnounce: (message: string) => void;
  mapDatasets: WorkspaceMapDatasetRecord[];
  onImportMapData: (name: string, files: MapDataFileRecord[]) => Promise<WorkspaceMapDatasetRecord>;
  world2D: World2DWizardController;
};

export function WorldStep({
  wizardStep,
  worldType,
  onWorldTypeChange,
  worlds,
  worldId,
  onWorldSelect,
  workspaceId,
  persistWorld,
  onWorldImported,
  importingWorld,
  worldImportMessage,
  onAnnounce,
  mapDatasets,
  onImportMapData,
  world2D,
}: WorldStepProps) {
  const [worldImportOpen, setWorldImportOpen] = useState(false);
  return (
    <>
      <TabsPanel
        value="2"
        className={
          worldType === "2D"
            ? "min-h-0 flex-1 overflow-y-auto overscroll-contain lg:flex lg:flex-col lg:overflow-hidden"
            : "min-h-0 flex-1 overflow-y-auto overscroll-contain"
        }
      >
        <div
          className={worldType === "2D" ? "flex min-h-0 flex-1 flex-col gap-4" : "flex flex-col gap-4"}
          data-testid="ms-wizard-world-step"
        >
          <FieldRoot name={worldType}>
            <FieldLabel id="ms-wizard-worldtype-label">World type</FieldLabel>
            <Tabs
              value={worldType}
              onValueChange={(value) => {
                if (!world2D.draft.importMode && (value === "2D" || value === "3D")) onWorldTypeChange(value);
              }}
              data-testid="ms-wizard-mode-tabs"
              className="flex flex-col gap-4"
            >
              <TabsList
                variant="filled"
                width="full"
                aria-labelledby="ms-wizard-worldtype-label"
                data-testid="ms-wizard-toggle"
              >
                <TabsTab
                  value="2D"
                  variant="filled"
                  className="flex-[1_1_0] justify-center"
                  disabled={world2D.draft.importMode}
                >
                  2D
                </TabsTab>
                <TabsTab
                  value="3D"
                  variant="filled"
                  className="flex-[1_1_0] justify-center"
                  disabled={world2D.draft.importMode}
                >
                  3D
                </TabsTab>
              </TabsList>
              <TabsPanel value="2D" />
              <TabsPanel value="3D">
                <World3DSelection
                  worlds={worlds}
                  worldId={worldId}
                  onWorldSelect={onWorldSelect}
                  importingWorld={importingWorld}
                  worldImportMessage={worldImportMessage}
                  openImport={() => setWorldImportOpen(true)}
                />
              </TabsPanel>
            </Tabs>
          </FieldRoot>
          {worldType === "2D" ? (
            <World2DPanel
              active={wizardStep === 2}
              mapDatasets={mapDatasets}
              onImportMapData={onImportMapData}
              world2D={world2D}
              onAnnounce={onAnnounce}
            />
          ) : null}
        </div>
      </TabsPanel>
      <WorldImportDialog
        open={worldImportOpen}
        workspaceId={workspaceId}
        persistWorld={persistWorld}
        onClose={() => setWorldImportOpen(false)}
        onImported={(imported) => {
          setWorldImportOpen(false);
          onWorldImported(imported);
        }}
      />
    </>
  );
}
