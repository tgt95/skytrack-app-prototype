import { useRef, useState } from "react";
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
import { WorldImportDialog } from "@/features/library/worlds/world-import-dialog";
import { MapDatasetSelection } from "./world-step-map-dataset";
import { World3DSelection } from "./world-step-world-3d";
import { WorldStepCoverage } from "./world-step-coverage";

type WorldType = "2D" | "3D";
type TerrainSource = "" | "gedtm30" | "existing";

export function resolveSelectedMapDataTerrain(
  datasetTerrain: MapTerrainLayer | null,
  sceneTerrain: MapTerrainLayer | null,
) {
  return sceneTerrain ?? datasetTerrain;
}

export function isCurrentMapDatasetLoad(requestGeneration: number, currentGeneration: number) {
  return requestGeneration === currentGeneration;
}

export function canUseGedtm30ForMapData(isLoading: boolean, selectedMapDataTerrain: MapTerrainLayer | null) {
  return !isLoading && !selectedMapDataTerrain;
}

export function selectCoverageTerrainWhenAllowed<Terrain extends MapTerrainLayer>(
  isLoading: boolean,
  selectedMapDataTerrain: MapTerrainLayer | null,
  terrain: Terrain | null,
  onSelect: (terrain: Terrain | null) => void,
) {
  if (!canUseGedtm30ForMapData(isLoading, selectedMapDataTerrain)) return false;
  onSelect(terrain);
  return true;
}

function isGedtm30Coverage(layer: MapTerrainLayer | null) {
  return Boolean(
    layer?.coverageRadiusM &&
    layer.sourceName === "GEDTM30 v20250611" &&
    /^gedtm30-.+\.tif$/i.test(layer.sourceFileName),
  );
}

type WorldStepProps = {
  wizardStep: 1 | 2 | 3;
  worldType: WorldType;
  onWorldTypeChange: (worldType: WorldType) => void;
  worlds: WorkspaceWorldRecord[];
  worldId: string;
  onWorldSelect: (worldId: string) => void;
  workspaceId: string;
  persistWorld: (world: WorkspaceWorldRecord, mode: "create" | "edit") => boolean;
  onWorldImported: (world: WorkspaceWorldRecord) => void;
  importingWorld: boolean;
  worldImportMessage: string | null;
  terrainLayer: MapTerrainLayer | null;
  mapSceneLayer: MissionMapSceneLayer | null;
  onMapDatasetSelect: (layer: MissionMapSceneLayer | null, terrain: MapTerrainLayer | null) => void;
  onCoverageTerrainSelect: (terrain: MapTerrainLayer | null) => void;
  onCoverageBusyChange: (busy: boolean) => void;
  onCoverageBlockingChange: (blocked: boolean) => void;
  onAnnounce: (message: string) => void;
  mapDatasets: WorkspaceMapDatasetRecord[];
  onImportMapData: (name: string, files: MapDataFileRecord[]) => Promise<WorkspaceMapDatasetRecord>;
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
  terrainLayer,
  mapSceneLayer,
  onMapDatasetSelect,
  onCoverageTerrainSelect,
  onCoverageBusyChange,
  onCoverageBlockingChange,
  onAnnounce,
  mapDatasets,
  onImportMapData,
}: WorldStepProps) {
  const [importOpen, setImportOpen] = useState(false);
  const [terrainError, setTerrainError] = useState("");
  const [terrainFileName, setTerrainFileName] = useState("");
  const [selectedMapDataTerrain, setSelectedMapDataTerrain] = useState<MapTerrainLayer | null>(null);
  const [mapDatasetTerrain, setMapDatasetTerrain] = useState<MapTerrainLayer | null>(null);
  const [terrainSource, setTerrainSource] = useState<TerrainSource>("");
  const [coverageResetId, setCoverageResetId] = useState(0);
  const [mapDatasetId, setMapDatasetId] = useState("");
  const [mapDataImportOpen, setMapDataImportOpen] = useState(false);
  const [mapSceneFiles, setMapSceneFiles] = useState<MapDataFileRecord[]>([]);
  const [selectedMapSceneId, setSelectedMapSceneId] = useState("");
  const [mapDatasetError, setMapDatasetError] = useState("");
  const [loadingMapDataset, setLoadingMapDataset] = useState(false);
  const mapDatasetLoadGeneration = useRef(0);
  const datasetTerrainContextRef = useRef(false);
  datasetTerrainContextRef.current = loadingMapDataset || Boolean(selectedMapDataTerrain);

  const resetCoverageSource = (blocked = true) => {
    setTerrainSource("");
    setCoverageResetId((current) => current + 1);
    onCoverageBlockingChange(blocked);
    if (!selectedMapDataTerrain && isGedtm30Coverage(terrainLayer)) onCoverageTerrainSelect(null);
  };

  const handleCoveragePrepared = (terrain: MapTerrainLayer | null) => {
    selectCoverageTerrainWhenAllowed(
      datasetTerrainContextRef.current,
      selectedMapDataTerrain,
      terrain,
      onCoverageTerrainSelect,
    );
  };

  const selectMapDataset = async (datasetId: string, datasetOverride?: WorkspaceMapDatasetRecord) => {
    const generation = ++mapDatasetLoadGeneration.current;
    const retainedTerrain = selectedMapDataTerrain || isGedtm30Coverage(terrainLayer) ? null : terrainLayer;
    datasetTerrainContextRef.current = true;
    setLoadingMapDataset(false);
    resetCoverageSource();
    setMapDatasetId(datasetId);
    setMapDatasetError("");
    setTerrainError("");
    setSelectedMapDataTerrain(null);
    setMapDatasetTerrain(null);
    if (!datasetId) {
      onMapDatasetSelect(null, retainedTerrain);
      if (!retainedTerrain) setTerrainFileName("");
      setMapSceneFiles([]);
      setSelectedMapSceneId("");
      if (isCurrentMapDatasetLoad(generation, mapDatasetLoadGeneration.current))
        datasetTerrainContextRef.current = false;
      return;
    }
    setMapSceneFiles([]);
    setSelectedMapSceneId("");
    const dataset = datasetOverride ?? mapDatasets.find((item) => item.id === datasetId);
    if (!dataset?.mapDataAssetId) {
      onMapDatasetSelect(mapSceneLayer, retainedTerrain);
      if (isCurrentMapDatasetLoad(generation, mapDatasetLoadGeneration.current))
        datasetTerrainContextRef.current = false;
      return;
    }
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
      if (!isCurrentMapDatasetLoad(generation, mapDatasetLoadGeneration.current)) return;
      const datasetTerrain =
        files
          .filter((file) => file.type !== "scene")
          .map((file) => parseMapTerrainLayer(file.content, file.name))
          .find((terrain): terrain is MapTerrainLayer => terrain !== null) ?? null;
      const sceneTerrain = selection.sceneFile
        ? parseMapTerrainLayer(selection.sceneFile.content, selection.sceneFile.name)
        : null;
      const selectedTerrain = resolveSelectedMapDataTerrain(datasetTerrain, sceneTerrain);
      if (selectedTerrain) onCoverageTerrainSelect(null);
      onMapDatasetSelect(selection.layer, selectedTerrain ?? retainedTerrain);
      setMapDatasetTerrain(datasetTerrain);
      setSelectedMapDataTerrain(selectedTerrain);
      setMapSceneFiles(selection.sceneFiles);
      setSelectedMapSceneId(selection.sceneFile?.id ?? "");
      if (selectedTerrain) setTerrainFileName(selectedTerrain.sourceFileName);
      else if (!retainedTerrain) setTerrainFileName("");
    } catch (error) {
      if (!isCurrentMapDatasetLoad(generation, mapDatasetLoadGeneration.current)) return;
      setMapDatasetId("");
      setSelectedMapDataTerrain(null);
      setMapDatasetTerrain(null);
      setMapSceneFiles([]);
      setSelectedMapSceneId("");
      onMapDatasetSelect(null, null);
      setMapDatasetError(error instanceof Error ? error.message : "Map data could not be loaded.");
    } finally {
      if (isCurrentMapDatasetLoad(generation, mapDatasetLoadGeneration.current)) {
        datasetTerrainContextRef.current = false;
        setLoadingMapDataset(false);
      }
    }
  };

  const importMapData = async (name: string, files: MapDataFileRecord[]) => {
    const dataset = await onImportMapData(name, files);
    await selectMapDataset(dataset.id, dataset);
    return dataset;
  };

  const selectMapScene = async (sceneId: string) => {
    const generation = ++mapDatasetLoadGeneration.current;
    const retainedTerrain = selectedMapDataTerrain || isGedtm30Coverage(terrainLayer) ? null : terrainLayer;
    datasetTerrainContextRef.current = true;
    resetCoverageSource();
    setSelectedMapSceneId(sceneId);
    const sceneFile = mapSceneFiles.find((item) => item.id === sceneId);
    if (!sceneFile) {
      datasetTerrainContextRef.current = false;
      return;
    }
    setMapDatasetError("");
    setLoadingMapDataset(true);
    try {
      const layer = parseMapSceneLayer(sceneFile.content, sceneFile.name);
      if (!layer) throw new Error("This scene has no supported map geometry.");
      const sceneTerrain = parseMapTerrainLayer(sceneFile.content, sceneFile.name);
      const activeDatasetTerrain = resolveSelectedMapDataTerrain(mapDatasetTerrain, sceneTerrain);
      if (activeDatasetTerrain) onCoverageTerrainSelect(null);
      onMapDatasetSelect(layer, activeDatasetTerrain ?? retainedTerrain);
      setSelectedMapDataTerrain(activeDatasetTerrain);
      if (sceneTerrain) setTerrainFileName(sceneTerrain.sourceFileName);
      else if (mapDatasetTerrain) setTerrainFileName(mapDatasetTerrain.sourceFileName);
      else if (!retainedTerrain) setTerrainFileName("");
    } catch (error) {
      setMapDatasetError(error instanceof Error ? error.message : "Map scene could not be loaded.");
    } finally {
      if (isCurrentMapDatasetLoad(generation, mapDatasetLoadGeneration.current)) {
        datasetTerrainContextRef.current = false;
        setLoadingMapDataset(false);
      }
    }
  };

  const openImport = () => {
    setImportOpen(true);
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
                if (value !== worldType) resetCoverageSource(value === "2D");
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
        <div
          className={
            worldType === "2D" ? "grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start" : "flex flex-col gap-4"
          }
        >
          {worldType === "2D" ? (
            <WorldStepCoverage
              key={`${coverageResetId}:${mapDatasetId}:${selectedMapSceneId}`}
              terrainSource={terrainSource}
              onTerrainSourceChange={setTerrainSource}
              datasetTerrainActive={Boolean(selectedMapDataTerrain)}
              disabled={loadingMapDataset}
              onPrepared={handleCoveragePrepared}
              onBusyChange={onCoverageBusyChange}
              onBlockingChange={onCoverageBlockingChange}
              active={wizardStep === 2}
              onAnnounce={onAnnounce}
            />
          ) : null}
          {worldType === "2D" ? (
            <div className="flex min-w-0 flex-col gap-4">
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
              {selectedMapDataTerrain || (!loadingMapDataset && terrainSource !== "gedtm30") ? (
                <ElevationSelection
                  worldType={worldType}
                  terrainError={terrainError}
                  selectedDatasetTerrain={selectedMapDataTerrain}
                  terrainFileName={terrainFileName}
                  onFilesSelected={selectElevationFiles}
                  terrainLayer={terrainLayer}
                />
              ) : null}
            </div>
          ) : null}
        </div>
      </TabsPanel>

      <MapDataImportDrawer open={mapDataImportOpen} onOpenChange={setMapDataImportOpen} onImport={importMapData} />

      <WorldImportDialog
        open={importOpen}
        workspaceId={workspaceId}
        persistWorld={persistWorld}
        onClose={() => setImportOpen(false)}
        onImported={onWorldImported}
      />
    </>
  );
}
