import { CaretRightIcon } from "@phosphor-icons/react";
import { Button, buttonVariants } from "skytrack-ui/button";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "skytrack-ui/collapsible";
import { FieldDescription, FieldError, FieldLabel, FieldRoot } from "skytrack-ui/field";
import { AppSelect } from "@/ui/components/app-select";
import type { WorkspaceMapDatasetRecord } from "@/features/library/database/workspace-resources-store";
import type { MapDataFileRecord } from "@/features/map-data/map-data";
import type { MissionMapSceneLayer } from "@/domain/mission-model";

type MapDatasetSelectionProps = {
  mapDatasets: WorkspaceMapDatasetRecord[];
  mapDatasetId: string;
  onSelectMapDataset: (datasetId: string) => void;
  onOpenImport: () => void;
  loadingMapDataset: boolean;
  mapSceneFiles: MapDataFileRecord[];
  selectedMapSceneId: string;
  onSelectMapScene: (sceneId: string) => void;
  mapDatasetError: string;
  mapSceneLayer: MissionMapSceneLayer | null;
};

function mapSceneLabel(file: MapDataFileRecord) {
  try {
    const value = JSON.parse(file.content) as {
      scene?: {
        name?: string;
        locality?: string;
        landmarks?: { name?: string }[];
      };
    };
    const name = value.scene?.name ?? value.scene?.landmarks?.[0]?.name;
    if (name) {
      return `${name}${value.scene?.locality ? ` · ${value.scene.locality}` : ""}`;
    }
  } catch {
    // Use the filename for older scene records without display metadata.
  }
  return file.name;
}

function buildingHeightSummary(layer: MissionMapSceneLayer) {
  const buildingCount = layer.buildings.length;
  if (buildingCount === 0) return "";
  const withHeightData = layer.buildings.filter((building) => building.heightLabel !== "unknown").length;
  if (withHeightData === 0) return "No building height data; blocks use default heights.";
  if (withHeightData === buildingCount) return `Height data available for all ${buildingCount} buildings.`;
  return `Height data available for ${withHeightData} of ${buildingCount} buildings; others use default heights.`;
}

function formatDatasetSummary(
  dataset: WorkspaceMapDatasetRecord | null,
  layer: MissionMapSceneLayer | null,
  fallbackId: string,
) {
  const parts: string[] = [dataset?.name ?? fallbackId];
  const layerFeatureCount = layer ? layer.buildings.length + (layer.trees ?? []).length + layer.landmarks.length : 0;
  const featureCount =
    (dataset?.mapDataFeatureCount ?? 0) > 0 ? (dataset?.mapDataFeatureCount ?? 0) : layerFeatureCount;
  if (featureCount > 0) {
    parts.push(`${featureCount} ${featureCount === 1 ? "feature" : "features"}`);
  }
  if (dataset?.mapDataHasTerrain) {
    parts.push("Elevation included");
  }
  return parts.join(" · ");
}

export function MapDatasetSelection({
  mapDatasets,
  mapDatasetId,
  onSelectMapDataset,
  onOpenImport,
  loadingMapDataset,
  mapSceneFiles,
  selectedMapSceneId,
  onSelectMapScene,
  mapDatasetError,
  mapSceneLayer,
}: MapDatasetSelectionProps) {
  const selectedDataset = mapDatasets.find((dataset) => dataset.id === mapDatasetId) ?? null;
  const datasetItems = [
    { value: "none", label: "No dataset" },
    ...mapDatasets.map((dataset) => ({ value: dataset.id, label: dataset.name })),
  ];
  const summaryText = mapDatasetId ? formatDatasetSummary(selectedDataset, mapSceneLayer, mapDatasetId) : "";
  const heightSummary = mapSceneLayer ? buildingHeightSummary(mapSceneLayer) : "";

  return (
    <div className="flex w-full min-w-0 flex-col gap-3">
      <FieldRoot name="mission-map-dataset" invalid={Boolean(mapDatasetError)} className="gap-1.5">
        <FieldLabel id="ms-wizard-mapdata-label">Dataset</FieldLabel>
        <div className="flex w-full min-w-0 flex-wrap items-center gap-2">
          <AppSelect
            items={datasetItems}
            value={mapDatasetId || "none"}
            onValueChange={(next) => onSelectMapDataset(next === "none" ? "" : next)}
            ariaLabel="Dataset"
            placeholder="No dataset"
            size="sm"
            disabled={loadingMapDataset}
            className="min-w-0 flex-1"
            triggerTestId="ms-wizard-dataset-select"
          />
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={onOpenImport}
            data-testid="ms-wizard-import-map-data"
          >
            Import map data
          </Button>
        </div>
        {loadingMapDataset ? <FieldDescription role="status">Loading map data…</FieldDescription> : null}
        {mapDatasetError ? (
          <FieldError match={true} role="alert">
            {mapDatasetError}
          </FieldError>
        ) : null}
        {mapDatasets.length === 0 ? (
          <FieldDescription>Import a map dataset to add local buildings, trees, or elevation.</FieldDescription>
        ) : null}
        {mapDatasetId ? (
          <Collapsible className="w-full min-w-0 pt-1">
            <div className="flex w-full min-w-0 flex-wrap items-center justify-between gap-2">
              <p className="m-0 min-w-0 flex-1 truncate text-sm text-foreground" title={summaryText}>
                {summaryText}
              </p>
              <div className="flex shrink-0 items-center gap-1">
                <CollapsibleTrigger
                  type="button"
                  className={`group ${buttonVariants({ variant: "ghost", size: "sm" })}`}
                >
                  <CaretRightIcon
                    aria-hidden="true"
                    className="size-3.5 shrink-0 transition-transform group-data-panel-open:rotate-90"
                  />
                  <span>View details</span>
                </CollapsibleTrigger>
                <Button type="button" variant="ghost" size="sm" onClick={() => onSelectMapDataset("")}>
                  Remove
                </Button>
              </div>
            </div>
            <CollapsiblePanel className="gap-1 pt-2">
              {mapSceneLayer ? (
                <FieldDescription role="status">
                  {mapSceneLayer.buildings.length} building footprints · {(mapSceneLayer.trees ?? []).length} trees ·{" "}
                  {mapSceneLayer.landmarks.length} landmark models
                  {heightSummary ? ` · ${heightSummary}` : ""}
                  {selectedDataset?.mapDataHasTerrain ? " · Elevation included" : ""}
                </FieldDescription>
              ) : selectedDataset?.mapDataHasTerrain ? (
                <FieldDescription>Elevation included</FieldDescription>
              ) : (
                <FieldDescription>No scene details available yet.</FieldDescription>
              )}
            </CollapsiblePanel>
          </Collapsible>
        ) : null}
      </FieldRoot>
      {mapSceneFiles.length > 1 ? (
        <FieldRoot name="mission-map-scene" className="gap-1.5">
          <FieldLabel id="ms-wizard-map-scene-label">Scene</FieldLabel>
          <AppSelect
            items={mapSceneFiles.map((item) => ({ value: item.id, label: mapSceneLabel(item) }))}
            value={selectedMapSceneId}
            onValueChange={onSelectMapScene}
            ariaLabel="Scene"
            placeholder="Choose a scene"
            size="sm"
            triggerClassName="w-full"
          />
        </FieldRoot>
      ) : null}
    </div>
  );
}
