import { useCallback, useEffect, useRef, useState } from "react";
import type { GeoOrigin, MissionMapSceneLayer, MissionTerrainLayer } from "@/domain/mission-model";
import {
  isValidWorld2DOrigin,
  isWorld2DNextEligible,
  resolveWorld2DOrigin,
  resolveWorld2DTerrainState,
  type World2DIndependentTerrain,
} from "@/domain/world-2d-setup";
import type { WorkspaceMapDatasetRecord } from "@/features/library/database/workspace-resources-store";
import { loadMapDataAsset } from "@/features/library/database/world-map-data-store";
import type { MapDataFileRecord, MapTerrainLayer } from "@/features/map-data/map-data";
import { parseMapSceneLayer, parseMapTerrainLayer } from "@/features/map-data/map-data";
import { resolveMapDataDatasetSelection } from "./map-data-dataset-selection";
import type { WorldStepTerrainPending, WorldStepTerrainSourceChoice } from "./world-step-terrain";

type OriginProvenance = "unselected" | "map-context" | "user-selected";
type WorldType = "2D" | "3D";

export interface World2DDraft {
  origin: GeoOrigin | null;
  originProvenance: OriginProvenance;
  coordinateValid: boolean;
  importMode: boolean;
  mapDatasetId: string;
  mapSceneFiles: MapDataFileRecord[];
  selectedMapSceneId: string;
  mapDatasetTerrain: MissionTerrainLayer | null;
  mapSceneLayer: MissionMapSceneLayer | null;
  selectedMapDem: MissionTerrainLayer | null;
  sourceChoice: WorldStepTerrainSourceChoice;
  independentTerrain: World2DIndependentTerrain;
  radiusM: number;
  datasetPending: boolean;
  uploadPending: boolean;
  preparePending: boolean;
  savePending: boolean;
  mapDatasetError: string;
}

export interface UseWorld2DWizardOptions {
  wizardStep: 1 | 2 | 3;
  worldType: WorldType;
  mapDatasets: WorkspaceMapDatasetRecord[];
}

export interface World2DWizardController {
  draft: World2DDraft;
  eligible: boolean;
  setCoordinateValid: (valid: boolean) => void;
  setUserOrigin: (origin: GeoOrigin) => void;
  setSourceChoice: (source: WorldStepTerrainSourceChoice) => void;
  setIndependentTerrain: (terrain: World2DIndependentTerrain) => void;
  setRadiusM: (radiusM: number) => void;
  setTerrainPending: (pending: WorldStepTerrainPending) => void;
  selectMapDataset: (datasetId: string) => void;
  selectMapScene: (sceneId: string) => void;
  retryDatasetLoad: () => void;
  beginImport: () => void;
  cancelImport: () => void;
  completeImport: (result: unknown) => Promise<boolean>;
  hydrateDraft: (seed: {
    origin: GeoOrigin | null;
    terrainLayer?: MissionTerrainLayer;
    mapSceneLayer?: MissionMapSceneLayer;
  }) => void;
  clearMapSceneLayer: () => void;
}

export function createEmptyWorld2DDraft(): World2DDraft {
  return {
    origin: null,
    originProvenance: "unselected",
    coordinateValid: false,
    importMode: false,
    mapDatasetId: "",
    mapSceneFiles: [],
    selectedMapSceneId: "",
    mapDatasetTerrain: null,
    mapSceneLayer: null,
    selectedMapDem: null,
    sourceChoice: "",
    independentTerrain: { source: "none" },
    radiusM: 2000,
    datasetPending: false,
    uploadPending: false,
    preparePending: false,
    savePending: false,
    mapDatasetError: "",
  };
}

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

function mapContextOrigin(
  sceneLayer: MissionMapSceneLayer | null,
  mapDem: MissionTerrainLayer | null,
): GeoOrigin | null {
  if (!sceneLayer && !mapDem) return null;
  return resolveWorld2DOrigin(null, sceneLayer?.center ?? null, mapDem?.center ?? null);
}

function independentTerrainCenter(terrain: World2DIndependentTerrain) {
  return terrain.source === "upload" || terrain.source === "gedtm30" ? terrain.layer.center : null;
}

export function useWorld2DWizard({
  wizardStep,
  worldType,
  mapDatasets,
}: UseWorld2DWizardOptions): World2DWizardController {
  const [draft, setDraft] = useState<World2DDraft>(createEmptyWorld2DDraft);
  const draftRef = useRef(draft);
  const loadGenerationRef = useRef(0);
  const importSnapshotRef = useRef<World2DDraft | null>(null);
  const savedImportDatasetRef = useRef<WorkspaceMapDatasetRecord | null>(null);
  draftRef.current = draft;

  const updateDraft = useCallback((update: (current: World2DDraft) => World2DDraft) => {
    setDraft((current) => update(current));
  }, []);

  const applyDatasetSelection = useCallback(
    (
      datasetId: string,
      sceneFiles: MapDataFileRecord[],
      selectedSceneId: string,
      datasetTerrain: MissionTerrainLayer | null,
      sceneLayer: MissionMapSceneLayer | null,
      sceneDem: MissionTerrainLayer | null,
    ) => {
      const mapDem = resolveSelectedMapDataTerrain(datasetTerrain, sceneDem);
      updateDraft((current) => {
        const contextOrigin = mapContextOrigin(sceneLayer, mapDem);
        return {
          ...current,
          mapDatasetId: datasetId,
          mapSceneFiles: sceneFiles,
          selectedMapSceneId: selectedSceneId,
          mapDatasetTerrain: datasetTerrain,
          mapSceneLayer: sceneLayer,
          selectedMapDem: mapDem,
          datasetPending: false,
          mapDatasetError: "",
          ...(current.originProvenance === "user-selected"
            ? {}
            : contextOrigin
              ? { origin: contextOrigin, originProvenance: "map-context" as const }
              : { origin: null, originProvenance: "unselected" as const }),
        };
      });
    },
    [updateDraft],
  );

  const loadDataset = useCallback(
    async (datasetId: string, datasetOverride?: WorkspaceMapDatasetRecord) => {
      const generation = ++loadGenerationRef.current;
      const dataset = datasetOverride ?? mapDatasets.find((item) => item.id === datasetId);
      const current = draftRef.current;
      updateDraft((previous) => ({
        ...previous,
        mapDatasetId: datasetId,
        mapSceneFiles: [],
        selectedMapSceneId: "",
        mapDatasetTerrain: null,
        mapSceneLayer: null,
        selectedMapDem: null,
        datasetPending: Boolean(datasetId),
        mapDatasetError: "",
      }));
      if (!datasetId) {
        const contextCenter =
          current.originProvenance === "user-selected" ? null : independentTerrainCenter(current.independentTerrain);
        updateDraft((previous) => ({
          ...previous,
          mapDatasetId: "",
          mapSceneFiles: [],
          selectedMapSceneId: "",
          mapDatasetTerrain: null,
          mapSceneLayer: null,
          selectedMapDem: null,
          datasetPending: false,
          mapDatasetError: "",
          ...(previous.originProvenance === "user-selected"
            ? {}
            : contextCenter
              ? { origin: resolveWorld2DOrigin(null, null, contextCenter), originProvenance: "map-context" as const }
              : { origin: null, originProvenance: "unselected" as const }),
        }));
        return true;
      }
      if (!dataset?.mapDataAssetId) {
        updateDraft((previous) => ({
          ...previous,
          datasetPending: false,
          mapDatasetError: "This dataset has no supported map feature layer.",
        }));
        return false;
      }
      try {
        const asset = await loadMapDataAsset(dataset.mapDataAssetId);
        const selection = resolveMapDataDatasetSelection(
          asset?.files ?? [],
          parseMapSceneLayer,
          parseMapTerrainLayer,
          null,
        );
        if (!isCurrentMapDatasetLoad(generation, loadGenerationRef.current)) return false;
        applyDatasetSelection(
          datasetId,
          [...selection.sceneFiles],
          selection.sceneFile?.id ?? "",
          selection.datasetTerrain,
          selection.layer,
          selection.sceneTerrain,
        );
        return true;
      } catch (caught) {
        if (!isCurrentMapDatasetLoad(generation, loadGenerationRef.current)) return false;
        updateDraft((previous) => ({
          ...previous,
          mapDatasetId: datasetId,
          mapSceneFiles: [],
          selectedMapSceneId: "",
          mapDatasetTerrain: null,
          mapSceneLayer: null,
          selectedMapDem: null,
          datasetPending: false,
          mapDatasetError: caught instanceof Error ? caught.message : "Map data could not be loaded.",
        }));
        return false;
      }
    },
    [applyDatasetSelection, mapDatasets, updateDraft],
  );

  const selectMapScene = useCallback(
    (sceneId: string) => {
      const generation = ++loadGenerationRef.current;
      const current = draftRef.current;
      try {
        const selection = resolveMapDataDatasetSelection(
          current.mapSceneFiles,
          parseMapSceneLayer,
          parseMapTerrainLayer,
          null,
          sceneId,
        );
        if (!isCurrentMapDatasetLoad(generation, loadGenerationRef.current)) return;
        applyDatasetSelection(
          current.mapDatasetId,
          [...selection.sceneFiles],
          selection.sceneFile?.id ?? "",
          current.mapDatasetTerrain,
          selection.layer,
          selection.sceneTerrain,
        );
      } catch (caught) {
        if (!isCurrentMapDatasetLoad(generation, loadGenerationRef.current)) return;
        updateDraft((previous) => ({
          ...previous,
          selectedMapSceneId: "",
          mapSceneLayer: null,
          selectedMapDem: null,
          datasetPending: false,
          mapDatasetError: caught instanceof Error ? caught.message : "Map data could not be loaded.",
        }));
      }
    },
    [applyDatasetSelection, updateDraft],
  );

  const setUserOrigin = useCallback(
    (origin: GeoOrigin) =>
      updateDraft((current) => ({ ...current, origin, originProvenance: "user-selected", coordinateValid: true })),
    [updateDraft],
  );
  const setCoordinateValid = useCallback(
    (coordinateValid: boolean) => updateDraft((current) => ({ ...current, coordinateValid })),
    [updateDraft],
  );
  const setSourceChoice = useCallback(
    (sourceChoice: WorldStepTerrainSourceChoice) => updateDraft((current) => ({ ...current, sourceChoice })),
    [updateDraft],
  );
  const setIndependentTerrain = useCallback(
    (independentTerrain: World2DIndependentTerrain) => updateDraft((current) => ({ ...current, independentTerrain })),
    [updateDraft],
  );
  const setRadiusM = useCallback(
    (radiusM: number) => updateDraft((current) => ({ ...current, radiusM })),
    [updateDraft],
  );
  const setTerrainPending = useCallback(
    (pending: WorldStepTerrainPending) => updateDraft((current) => ({ ...current, ...pending })),
    [updateDraft],
  );
  const selectMapDataset = useCallback((datasetId: string) => void loadDataset(datasetId), [loadDataset]);
  const retryDatasetLoad = useCallback(() => {
    const saved = savedImportDatasetRef.current;
    void loadDataset(draftRef.current.mapDatasetId, saved?.id === draftRef.current.mapDatasetId ? saved : undefined);
  }, [loadDataset]);
  const beginImport = useCallback(() => {
    importSnapshotRef.current = draftRef.current;
    updateDraft((current) => ({ ...current, importMode: true }));
  }, [updateDraft]);
  const cancelImport = useCallback(() => {
    const snapshot = importSnapshotRef.current;
    if (snapshot) setDraft({ ...snapshot, importMode: false });
    importSnapshotRef.current = null;
  }, []);
  const completeImport = useCallback(
    async (result: unknown) => {
      const dataset = result as WorkspaceMapDatasetRecord;
      savedImportDatasetRef.current = dataset;
      importSnapshotRef.current = null;
      updateDraft((current) => ({ ...current, importMode: false }));
      return loadDataset(dataset.id, dataset);
    },
    [loadDataset, updateDraft],
  );
  const hydrateDraft = useCallback(
    (seed: { origin: GeoOrigin | null; terrainLayer?: MissionTerrainLayer; mapSceneLayer?: MissionMapSceneLayer }) => {
      loadGenerationRef.current += 1;
      importSnapshotRef.current = null;
      savedImportDatasetRef.current = null;
      const origin = seed.origin && isValidWorld2DOrigin(seed.origin) ? seed.origin : null;
      const layer = seed.terrainLayer;
      const isGedtm30 = layer?.sourceName === "GEDTM30 v20250611" && /^gedtm30-.+\.tif$/iu.test(layer.sourceFileName);
      const matchesPreparedOrigin = Boolean(
        origin &&
        layer &&
        Math.abs(layer.center.lat - origin.lat) <= 1e-5 &&
        Math.abs(layer.center.lon - origin.lng) <= 1e-5,
      );
      const radiusM =
        isGedtm30 && layer ? Math.max(500, Math.min(5000, Math.round(layer.widthM / 2 / 100) * 100)) : 2000;
      setDraft({
        ...createEmptyWorld2DDraft(),
        origin,
        originProvenance: origin ? "user-selected" : "unselected",
        coordinateValid: Boolean(origin),
        sourceChoice: isGedtm30 ? "gedtm30" : layer ? "upload" : "flat",
        radiusM,
        independentTerrain:
          isGedtm30 && layer && matchesPreparedOrigin
            ? { source: "gedtm30", layer, coverageId: layer.sourceFileName, preparedOrigin: origin!, radiusM }
            : isGedtm30
              ? { source: "none" }
              : layer
                ? { source: "upload", layer }
                : { source: "flat" },
        mapSceneLayer: seed.mapSceneLayer ?? null,
      });
    },
    [],
  );
  const clearMapSceneLayer = useCallback(() => {
    loadGenerationRef.current += 1;
    updateDraft((current) => ({
      ...current,
      mapSceneLayer: null,
      mapDatasetId: "",
      mapSceneFiles: [],
      selectedMapSceneId: "",
      mapDatasetTerrain: null,
      selectedMapDem: null,
      mapDatasetError: "",
    }));
  }, [updateDraft]);

  useEffect(() => {
    if (wizardStep === 2 && worldType === "2D") return;
    loadGenerationRef.current += 1;
    updateDraft((current) =>
      current.datasetPending
        ? { ...current, datasetPending: false, mapDatasetError: "Map data loading was interrupted. Retry loading it." }
        : current,
    );
  }, [updateDraft, wizardStep, worldType]);

  const terrain = draft.origin
    ? resolveWorld2DTerrainState(draft.selectedMapDem, draft.independentTerrain, draft.origin, draft.radiusM)
    : { active: { source: "none" as const }, satisfied: false };
  const eligible =
    !draft.mapDatasetError &&
    isWorld2DNextEligible({
      origin: draft.origin,
      hasCoordinateError: !draft.coordinateValid,
      importPending: draft.importMode,
      datasetPending: draft.datasetPending,
      uploadPending: draft.uploadPending,
      preparePending: draft.preparePending,
      savePending: draft.savePending,
      terrain,
    });

  return {
    draft,
    eligible,
    setCoordinateValid,
    setUserOrigin,
    setSourceChoice,
    setIndependentTerrain,
    setRadiusM,
    setTerrainPending,
    selectMapDataset,
    selectMapScene,
    retryDatasetLoad,
    beginImport,
    cancelImport,
    completeImport,
    hydrateDraft,
    clearMapSceneLayer,
  };
}
