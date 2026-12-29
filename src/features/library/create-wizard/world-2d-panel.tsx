import { useRef, useState } from "react";
import { Button } from "skytrack-ui/button";
import { Dialog, DialogBackdrop, DialogFooter, DialogPopup, DialogPortal } from "skytrack-ui/dialog";
import { Separator } from "skytrack-ui/separator";
import type { WorkspaceMapDatasetRecord } from "@/features/library/database/workspace-resources-store";
import {
  MapDataImportPanel,
  type MapDataImportPanelActions,
} from "@/features/library/dialogs/map-data-import-panel";
import type { MapDataFileRecord } from "@/features/map-data/map-data";
import type {
  WorldOriginMapFootprint,
  WorldOriginMapSelection,
} from "@/features/library/worlds/world-origin-map-overlays";
import { WorldOriginMapPicker, type WorldOriginMapViewport } from "@/features/library/worlds/world-origin-map-picker";
import { MapDatasetSelection } from "./world-step-map-dataset";
import { WorldStepLocation } from "./world-step-location";
import { WorldStepTerrain } from "./world-step-terrain";
import type { World2DWizardController } from "./use-world-2d-wizard";

const DEFAULT_CAMERA_CENTER = { lat: 10.762622, lon: 106.660172 };

export type MapDataImportHandler = (name: string, files: MapDataFileRecord[]) => Promise<WorkspaceMapDatasetRecord>;

export interface World2DPanelProps {
  active: boolean;
  mapDatasets: WorkspaceMapDatasetRecord[];
  onImportMapData: MapDataImportHandler;
  world2D: World2DWizardController;
  onAnnounce: (message: string) => void;
}

export function World2DPanel({
  active,
  mapDatasets,
  onImportMapData,
  world2D,
  onAnnounce,
}: World2DPanelProps) {
  const [importActions, setImportActions] = useState<MapDataImportPanelActions | null>(null);
  const [viewportRestore, setViewportRestore] = useState<{ revision: number; viewport: WorldOriginMapViewport }>();
  const viewportRef = useRef<WorldOriginMapViewport | undefined>(undefined);
  const viewportRevisionRef = useRef(0);
  const importedDatasetRef = useRef<WorkspaceMapDatasetRecord | null>(null);
  const mapFeaturesRef = useRef<HTMLDivElement>(null);
  const draft = world2D.draft;
  const importOpen = draft.importMode;
  const centerLat = draft.origin?.lat ?? DEFAULT_CAMERA_CENTER.lat;
  const centerLon = draft.origin?.lng ?? DEFAULT_CAMERA_CENTER.lon;
  const selectedSceneFile = draft.mapSceneFiles.find((file) => file.id === draft.selectedMapSceneId);
  const footprints: WorldOriginMapFootprint[] = [
    ...(draft.mapSceneLayer
      ? [
          {
            kind: "map-features" as const,
            label: selectedSceneFile?.name ?? draft.mapSceneLayer.sourceFileName,
            bounds: draft.mapSceneLayer.bbox,
            lineStyle: "solid" as const,
          },
        ]
      : []),
    ...(draft.selectedMapDem
      ? [
          {
            kind: "terrain" as const,
            label: `Elevation · ${draft.selectedMapDem.sourceFileName}`,
            bounds: draft.selectedMapDem.bbox,
            lineStyle: "dashed" as const,
          },
        ]
      : []),
    ...(!draft.selectedMapDem && draft.independentTerrain.source === "upload"
      ? [
          {
            kind: "terrain" as const,
            label: `Elevation · ${draft.independentTerrain.layer.sourceFileName}`,
            bounds: draft.independentTerrain.layer.bbox,
            lineStyle: "dashed" as const,
          },
        ]
      : []),
  ];
  const focusImportTrigger = () =>
    window.setTimeout(() => {
      mapFeaturesRef.current?.querySelector<HTMLButtonElement>('[data-testid="ms-wizard-import-map-data"]')?.focus();
    }, 0);
  const focusDatasetControl = () =>
    window.setTimeout(() => {
      mapFeaturesRef.current?.querySelector<HTMLElement>('[data-testid="ms-wizard-dataset-select"]')?.focus();
    }, 0);
  const cancelImport = () => {
    world2D.cancelImport();
    setImportActions(null);
    focusImportTrigger();
  };
  const openImport = () => {
    setImportActions({ canImport: false, importing: false, submit: async () => undefined, cancel: cancelImport });
    world2D.beginImport();
  };
  const completeImport = (value: unknown) => {
    const dataset = value as WorkspaceMapDatasetRecord;
    importedDatasetRef.current = dataset;
    setImportActions(null);
    void world2D.completeImport(dataset).then(focusDatasetControl);
  };
  const runImportCancel = () => (importActions ? importActions.cancel() : cancelImport());
  const handleOriginChange = (lat: number, lng: number, selection?: WorldOriginMapSelection) => {
    if (importOpen) return;
    world2D.setUserOrigin({
      lat,
      lng,
      ...(selection?.attribution
        ? { attribution: selection.attribution }
        : draft.origin?.lat === lat && draft.origin.lng === lng && draft.origin.attribution
          ? { attribution: draft.origin.attribution }
          : {}),
    });
  };

  return (
    <div
      className="grid min-w-0 grid-cols-1 gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,55fr)_minmax(0,45fr)] lg:gap-5"
    >
      <div className="flex min-h-0 min-w-0 flex-col">
        <WorldOriginMapPicker
          lat={centerLat}
          lon={centerLon}
          originSelected={draft.origin !== null}
          coverageRadiusM={!draft.selectedMapDem && draft.sourceChoice === "gedtm30" ? draft.radiusM : undefined}
          footprints={footprints}
          onAnnounce={onAnnounce}
          onSelect={handleOriginChange}
          viewportRestore={viewportRestore}
          onViewportChange={(viewport) => {
            viewportRef.current = viewport;
          }}
          embeddedSplit
        />
      </div>
      <div
        className="min-w-0 lg:min-h-0 lg:overflow-y-auto lg:pr-1"
        ref={mapFeaturesRef}
      >
        <div className="flex min-w-0 flex-col gap-4">
          <WorldStepLocation
            origin={draft.origin}
            locationLabel={draft.originProvenance === "map-context" ? "Map data center" : undefined}
            datasetCenter={draft.mapSceneLayer?.center ?? draft.selectedMapDem?.center ?? null}
            onOriginChange={world2D.setUserOrigin}
            onValidityChange={world2D.setCoordinateValid}
          />
          <Separator />
          <section className="flex min-w-0 flex-col gap-3" aria-labelledby="world-2d-map-features-heading">
            <h2 id="world-2d-map-features-heading" className="m-0 text-lg font-medium text-(--foreground)">
              Map features (Optional)
            </h2>
            <MapDatasetSelection
              mapDatasets={mapDatasets}
              mapDatasetId={draft.mapDatasetId}
              onSelectMapDataset={world2D.selectMapDataset}
              onOpenImport={openImport}
              loadingMapDataset={draft.datasetPending}
              mapSceneFiles={draft.mapSceneFiles}
              selectedMapSceneId={draft.selectedMapSceneId}
              onSelectMapScene={world2D.selectMapScene}
              mapDatasetError={draft.mapDatasetError}
              mapSceneLayer={draft.mapSceneLayer}
            />
            {draft.mapSceneLayer && !draft.mapDatasetId ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <span>Attached: {draft.mapSceneLayer.sourceFileName}</span>
                <Button type="button" variant="ghost" size="sm" onClick={world2D.clearMapSceneLayer}>
                  Remove
                </Button>
              </div>
            ) : null}
            {draft.mapDatasetError && draft.mapDatasetId ? (
              <Button type="button" variant="secondary" size="sm" onClick={world2D.retryDatasetLoad}>
                {importedDatasetRef.current?.id === draft.mapDatasetId
                  ? "Retry saved dataset load"
                  : "Retry loading map data"}
              </Button>
            ) : null}
          </section>
          <Separator />
          <WorldStepTerrain
            active={active}
            disabled={draft.datasetPending || importOpen}
            origin={draft.origin}
            selectedMapDem={draft.selectedMapDem}
            sourceChoice={draft.sourceChoice}
            independentTerrain={draft.independentTerrain}
            radiusM={draft.radiusM}
            onSourceChoiceChange={world2D.setSourceChoice}
            onIndependentTerrainChange={world2D.setIndependentTerrain}
            onRadiusMChange={world2D.setRadiusM}
            onPendingChange={world2D.setTerrainPending}
            onAnnounce={onAnnounce}
            onViewCoverage={() => {
              const bbox = draft.selectedMapDem?.bbox;
              if (!bbox) return;
              const [west, south, east, north] = bbox;
              const zoom = Math.max(2, Math.min(18, Math.floor(Math.log2(360 / Math.max(east - west, north - south)))));
              viewportRevisionRef.current += 1;
              setViewportRestore({
                revision: viewportRevisionRef.current,
                viewport: { center: { lat: (south + north) / 2, lon: (west + east) / 2 }, zoom },
              });
            }}
          />
        </div>
        <Dialog
          open={importOpen}
          onOpenChange={(open) => {
            if (!open && !importActions?.importing) runImportCancel();
          }}
        >
          <DialogPortal>
            <DialogBackdrop />
            <DialogPopup
              aria-label="Import map data"
              data-testid="ms-map-data-import-dialog"
              className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl lg:h-[min(90dvh,52rem)]"
            >
              <MapDataImportPanel
                onImport={onImportMapData}
                onActionsChange={setImportActions}
                onComplete={completeImport}
                onCancel={cancelImport}
                showMapPreview={true}
                scrollable
                embedded={false}
              />
              <DialogFooter className="shrink-0 flex-row flex-wrap items-center justify-end border-t border-border px-6 py-4">
                <Button
                  type="button"
                  variant="outline"
                  disabled={Boolean(importActions?.importing)}
                  onClick={runImportCancel}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={!importActions?.canImport || importActions.importing}
                  onClick={() => void importActions?.submit()}
                >
                  {importActions?.importing ? "Importing…" : "Import"}
                </Button>
              </DialogFooter>
            </DialogPopup>
          </DialogPortal>
        </Dialog>
      </div>
    </div>
  );
}
