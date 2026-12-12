import { useState } from "react";
import { Tabs, TabsList, TabsPanel, TabsTab } from "skytrack-ui/tabs";
import { FieldLabel, FieldRoot } from "skytrack-ui/field";
import type {
  WorkspaceMapDatasetRecord,
  WorkspaceWorldRecord,
} from "@/features/library/database/workspace-resources-store";
import { loadMapDataAsset } from "@/features/library/database/world-map-data-store";
import { MapDataImportDrawer } from "@/features/library/dialogs/map-data-import-drawer";
import { resolveMapDataDatasetSelection } from "./map-data-dataset-selection";
import type { MapTerrainLayer } from "@/features/map-data/map-data";
import type { MapDataFileRecord } from "@/features/map-data/map-data";
import { inspectMapDataFile, parseMapTerrainLayer, parseMapSceneLayer } from "@/features/map-data/map-data";
import type { MissionMapSceneLayer } from "@/domain/mission-model";
import { ElevationSelection } from "./world-step-elevation";
import { WorldImportDialog } from "./world-step-world-import";
import { MapDatasetSelection } from "./world-step-map-dataset";
import { World3DSelection } from "./world-step-world-3d";

type WorldType = "2D" | "3D";

type WorldStepProps = {
  worldType: WorldType;
  onWorldTypeChange: (worldType: WorldType) => void;
  worlds: WorkspaceWorldRecord[];
  worldId: string;
  onWorldSelect: (worldId: string) => void;
  onImportWorld: (file: File, worldName: string) => Promise<void>;
  importingWorld: boolean;
  worldImportMessage: string | null;
  terrainLayer: MapTerrainLayer | null;
  mapSceneLayer: MissionMapSceneLayer | null;
  onMapDatasetSelect: (layer: MissionMapSceneLayer | null, terrain: MapTerrainLayer | null) => void;
  mapDatasets: WorkspaceMapDatasetRecord[];
  onImportMapData: (name: string, files: MapDataFileRecord[]) => Promise<WorkspaceMapDatasetRecord>;
};

function fileNameAsWorldName(fileName: string) {
  return fileName
    .replace(/\.glb$/iu, "")
    .replace(/[_-]+/gu, " ")
    .trim();
}

export function WorldStep({
  worldType,
  onWorldTypeChange,
  worlds,
  worldId,
  onWorldSelect,
  onImportWorld,
  importingWorld,
  worldImportMessage,
  terrainLayer,
  mapSceneLayer,
  onMapDatasetSelect,
  mapDatasets,
  onImportMapData,
}: WorldStepProps) {
  const [importOpen, setImportOpen] = useState(false);
  const [worldName, setWorldName] = useState("");
  const [worldFile, setWorldFile] = useState<File | null>(null);
  const [nameError, setNameError] = useState("");
  const [fileError, setFileError] = useState("");
  const [importError, setImportError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [terrainError, setTerrainError] = useState("");
  const [terrainFileName, setTerrainFileName] = useState("");
  const [selectedDatasetTerrain, setSelectedDatasetTerrain] = useState<MapTerrainLayer | null>(null);
  const [mapDatasetId, setMapDatasetId] = useState("");
  const [mapDataImportOpen, setMapDataImportOpen] = useState(false);
  const [mapSceneFiles, setMapSceneFiles] = useState<MapDataFileRecord[]>([]);
  const [selectedMapSceneId, setSelectedMapSceneId] = useState("");
  const [mapDatasetError, setMapDatasetError] = useState("");
  const [loadingMapDataset, setLoadingMapDataset] = useState(false);

  const selectMapDataset = async (datasetId: string, datasetOverride?: WorkspaceMapDatasetRecord) => {
    const retainedTerrain = selectedDatasetTerrain ? null : terrainLayer;
    setMapDatasetId(datasetId);
    setMapDatasetError("");
    setTerrainError("");
    setSelectedDatasetTerrain(null);
    if (!datasetId) {
      onMapDatasetSelect(null, retainedTerrain);
      if (!retainedTerrain) setTerrainFileName("");
      setMapSceneFiles([]);
      setSelectedMapSceneId("");
      return;
    }
    setMapSceneFiles([]);
    setSelectedMapSceneId("");
    const dataset = datasetOverride ?? mapDatasets.find((item) => item.id === datasetId);
    if (!dataset?.mapDataAssetId) return;
    setLoadingMapDataset(true);
    try {
      const asset = await loadMapDataAsset(dataset.mapDataAssetId);
      const files = asset?.files ?? [];
      const selection = resolveMapDataDatasetSelection(
        files,
        parseMapSceneLayer,
        parseMapTerrainLayer,
        retainedTerrain,
      );
      onMapDatasetSelect(selection.layer, selection.terrain);
      setSelectedDatasetTerrain(selection.datasetTerrain);
      setMapSceneFiles(selection.sceneFiles);
      setSelectedMapSceneId(selection.sceneFile?.id ?? "");
      if (selection.datasetTerrain) setTerrainFileName(selection.datasetTerrain.sourceFileName);
      else if (!retainedTerrain) setTerrainFileName("");
    } catch (error) {
      setMapDatasetId("");
      setSelectedDatasetTerrain(null);
      setMapSceneFiles([]);
      setSelectedMapSceneId("");
      onMapDatasetSelect(null, null);
      setMapDatasetError(error instanceof Error ? error.message : "Map data could not be loaded.");
    } finally {
      setLoadingMapDataset(false);
    }
  };

  const importMapData = async (name: string, files: MapDataFileRecord[]) => {
    const dataset = await onImportMapData(name, files);
    await selectMapDataset(dataset.id, dataset);
    return dataset;
  };

  const selectMapScene = async (sceneId: string) => {
    const retainedTerrain = selectedDatasetTerrain ? null : terrainLayer;
    setSelectedMapSceneId(sceneId);
    const sceneFile = mapSceneFiles.find((item) => item.id === sceneId);
    if (!sceneFile) return;
    setMapDatasetError("");
    setLoadingMapDataset(true);
    try {
      const layer = parseMapSceneLayer(sceneFile.content, sceneFile.name);
      if (!layer) throw new Error("This scene has no supported map geometry.");
      const sceneTerrain = parseMapTerrainLayer(sceneFile.content, sceneFile.name);
      onMapDatasetSelect(layer, sceneTerrain ?? selectedDatasetTerrain ?? retainedTerrain);
      if (sceneTerrain) setTerrainFileName(sceneTerrain.sourceFileName);
      else if (selectedDatasetTerrain) setTerrainFileName(selectedDatasetTerrain.sourceFileName);
      else if (!retainedTerrain) setTerrainFileName("");
    } catch (error) {
      setMapDatasetError(error instanceof Error ? error.message : "Map scene could not be loaded.");
    } finally {
      setLoadingMapDataset(false);
    }
  };

  const openImport = () => {
    setWorldName("");
    setWorldFile(null);
    setNameError("");
    setFileError("");
    setImportError("");
    setImportOpen(true);
  };

  const selectWorldFile = (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setImportError("");
    if (!file.name.toLowerCase().endsWith(".glb")) {
      setWorldFile(null);
      setFileError("Choose a .glb file.");
      return;
    }
    setWorldFile(file);
    setFileError("");
    setWorldName((current) => current.trim() || fileNameAsWorldName(file.name));
  };

  const submitImport = async () => {
    const cleanName = worldName.trim();
    setNameError(cleanName ? "" : "Enter a World name.");
    setFileError(worldFile ? "" : "Choose a .glb file.");
    setImportError("");
    if (!cleanName || !worldFile) return;

    setSubmitting(true);
    try {
      await onImportWorld(worldFile, cleanName);
      setImportOpen(false);
    } catch (error) {
      setImportError(
        error instanceof Error ? error.message : "The World could not be imported. Check the GLB file and try again.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const selectElevationFiles = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    try {
      const parsed = await inspectMapDataFile(file);
      if (!parsed.terrain) {
        throw new Error("This file does not contain a supported elevation grid.");
      }
      onMapDatasetSelect(parsed.sceneLayer ?? mapSceneLayer, parsed.terrain);
      setTerrainFileName(file.name);
      setTerrainError("");
    } catch (error) {
      setTerrainError(error instanceof Error ? error.message : "Elevation data could not be read.");
    }
  };

  return (
    <>
      <TabsPanel value="2" className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <FieldRoot name={worldType}>
          <FieldLabel id="ms-wizard-worldtype-label">World type</FieldLabel>
          <Tabs
            value={worldType}
            onValueChange={(value) => {
              if (value === "2D" || value === "3D") {
                onWorldTypeChange(value);
              }
            }}
            data-testid="ms-wizard-mode-tabs"
            className="flex flex-col gap-4"
          >
            <TabsList variant="filled" aria-labelledby="ms-wizard-worldtype-label" data-testid="ms-wizard-toggle">
              <TabsTab value="2D" variant="filled">
                2D
              </TabsTab>
              <TabsTab value="3D" variant="filled">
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
                openImport={openImport}
              />
            </TabsPanel>
          </Tabs>
        </FieldRoot>
        <div className="flex flex-col gap-4">
          {worldType === "2D" ? (
            <MapDatasetSelection
              mapDatasets={mapDatasets}
              mapDatasetId={mapDatasetId}
              onSelectMapDataset={(datasetId) => void selectMapDataset(datasetId)}
              onOpenImport={() => setMapDataImportOpen(true)}
              loadingMapDataset={loadingMapDataset}
              mapSceneFiles={mapSceneFiles}
              selectedMapSceneId={selectedMapSceneId}
              onSelectMapScene={(sceneId) => void selectMapScene(sceneId)}
              mapDatasetError={mapDatasetError}
              mapSceneLayer={mapSceneLayer}
            />
          ) : null}
          {worldType === "2D" ? (
            <ElevationSelection
              worldType={worldType}
              terrainError={terrainError}
              selectedDatasetTerrain={selectedDatasetTerrain}
              terrainFileName={terrainFileName}
              onFilesSelected={selectElevationFiles}
              terrainLayer={terrainLayer}
            />
          ) : null}
        </div>
      </TabsPanel>

      <MapDataImportDrawer open={mapDataImportOpen} onOpenChange={setMapDataImportOpen} onImport={importMapData} />

      <WorldImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        submitting={submitting}
        worldName={worldName}
        onWorldNameChange={(value) => {
          setWorldName(value);
          setNameError("");
        }}
        nameError={nameError}
        fileError={fileError}
        importError={importError}
        worldFile={worldFile}
        onSelectWorldFile={selectWorldFile}
        onRemoveWorldFile={() => {
          setWorldFile(null);
          setFileError("");
          setImportError("");
        }}
        onSubmit={() => void submitImport()}
      />
    </>
  );
}
