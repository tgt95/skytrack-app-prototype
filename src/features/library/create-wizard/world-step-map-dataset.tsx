import { Button } from "skytrack-ui/button";
import { Attachment, AttachmentContent, AttachmentDescription, AttachmentTitle } from "skytrack-ui/attachment";
import { FieldDescription, FieldError, FieldLabel, FieldRoot } from "skytrack-ui/field";
import { RadioGroup, RadioRoot } from "skytrack-ui/radio";
import {
  Select,
  SelectIcon,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectList,
  SelectPopup,
  SelectPortal,
  SelectPositioner,
  SelectTrigger,
  SelectValue,
} from "skytrack-ui/select";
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
  return (
    <FieldRoot>
      <div className="flex items-center justify-between gap-3">
        <FieldLabel id="ms-wizard-mapdata-label">Map data (Optional)</FieldLabel>
        <Button type="button" size="sm" variant="link" onClick={onOpenImport} data-testid="ms-wizard-import-map-data">
          Import map data
        </Button>
      </div>
      <RadioGroup
        value={mapDatasetId || "none"}
        onValueChange={(value: unknown) => onSelectMapDataset(String(value) === "none" ? "" : String(value))}
        aria-labelledby="ms-wizard-mapdata-label"
        className="w-full"
      >
        <label className="block w-full cursor-pointer">
          <Attachment
            data-selected={!mapDatasetId}
            className="w-full gap-2.5 px-3 py-2.5 transition-colors hover:border-primary/60 data-[selected=true]:border-primary has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring"
          >
            <AttachmentContent className="gap-1">
              <AttachmentTitle>No map dataset</AttachmentTitle>
              <AttachmentDescription>Start with a basemap</AttachmentDescription>
            </AttachmentContent>
            <RadioRoot value="none" aria-label="No map dataset" />
          </Attachment>
        </label>
        {mapDatasets.map((dataset) => (
          <label key={dataset.id} className="block w-full cursor-pointer">
            <Attachment
              data-selected={dataset.id === mapDatasetId}
              className="w-full gap-2.5 px-3 py-2.5 transition-colors hover:border-primary/60 data-[selected=true]:border-primary has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring"
            >
              <AttachmentContent className="gap-1">
                <AttachmentTitle>{dataset.name}</AttachmentTitle>
                <AttachmentDescription>
                  {(dataset.mapDataFeatureCount ?? 0) > 0
                    ? `${dataset.mapDataFeatureCount} map features`
                    : "Map features"}
                  {dataset.mapDataHasTerrain ? " · elevation data included" : ""}
                </AttachmentDescription>
              </AttachmentContent>
              <RadioRoot value={dataset.id} aria-label={`${dataset.name} map dataset`} />
            </Attachment>
          </label>
        ))}
      </RadioGroup>
      <FieldDescription>
        Map features provide building, tree, and landmark context and center the mission on their coverage.
        OpenStreetMap is selected as the basemap by default. Choose Satellite in the map controls for aerial imagery.
      </FieldDescription>
      {loadingMapDataset ? <FieldDescription role="status">Loading map data…</FieldDescription> : null}
      {mapSceneFiles.length > 1 ? (
        <FieldRoot name="mission-map-scene">
          <FieldLabel id="ms-wizard-map-scene-label">Map area</FieldLabel>
          <Select value={selectedMapSceneId} onValueChange={(value) => onSelectMapScene(String(value))}>
            <SelectTrigger aria-labelledby="ms-wizard-map-scene-label">
              <SelectValue placeholder="Choose a scene">
                {mapSceneFiles.find((item) => item.id === selectedMapSceneId)
                  ? mapSceneLabel(mapSceneFiles.find((item) => item.id === selectedMapSceneId)!)
                  : ""}
              </SelectValue>
              <SelectIcon />
            </SelectTrigger>
            <SelectPortal>
              <SelectPositioner>
                <SelectPopup>
                  <SelectList>
                    {mapSceneFiles.map((item) => (
                      <SelectItem key={item.id} value={item.id}>
                        <SelectItemIndicator />
                        <SelectItemText>{mapSceneLabel(item)}</SelectItemText>
                      </SelectItem>
                    ))}
                  </SelectList>
                </SelectPopup>
              </SelectPositioner>
            </SelectPortal>
          </Select>
        </FieldRoot>
      ) : null}
      {mapDatasetError ? (
        <FieldError match={true} role="alert">
          {mapDatasetError}
        </FieldError>
      ) : null}
      {mapSceneLayer ? (
        <FieldDescription role="status">
          {mapSceneLayer.buildings.length} building footprints · {(mapSceneLayer.trees ?? []).length} trees ·{" "}
          {mapSceneLayer.landmarks.length} landmark models
          {buildingHeightSummary(mapSceneLayer) ? ` · ${buildingHeightSummary(mapSceneLayer)}` : ""}
        </FieldDescription>
      ) : null}
      {mapDatasets.length === 0 ? (
        <FieldDescription>Import a map dataset to add local building, tree and elevation layers.</FieldDescription>
      ) : null}
    </FieldRoot>
  );
}
