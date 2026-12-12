import { Dropzone } from "skytrack-ui/dropzone";
import { FieldDescription, FieldError, FieldLabel, FieldRoot } from "skytrack-ui/field";
import type { MapTerrainLayer } from "@/features/map-data/map-data";
import { TerrainLayerPreview } from "@/features/map-data/map-data-preview";

type ElevationSelectionProps = {
  worldType: "2D";
  terrainError: string;
  selectedDatasetTerrain: MapTerrainLayer | null;
  terrainFileName: string;
  onFilesSelected: (files: File[]) => Promise<void>;
  terrainLayer: MapTerrainLayer | null;
};

export function ElevationSelection({
  worldType,
  terrainError,
  selectedDatasetTerrain,
  terrainFileName,
  onFilesSelected,
  terrainLayer,
}: ElevationSelectionProps) {
  return (
    <FieldRoot name={worldType} invalid={Boolean(terrainError)} data-testid="ms-wizard-dropzone">
      <FieldLabel id="ms-wizard-terrain-label">Elevation data{selectedDatasetTerrain ? "" : " (Optional)"}</FieldLabel>
      {selectedDatasetTerrain ? (
        <FieldDescription role="status">
          Elevation is included with the selected map dataset. No separate elevation file is needed.
        </FieldDescription>
      ) : (
        <>
          <Dropzone
            className="w-full"
            data-testid="ms-wizard-filebtn"
            aria-labelledby="ms-wizard-terrain-label"
            accept=".tif,.tiff,image/tiff"
            hint={terrainFileName || "Choose an elevation GeoTIFF or COG file."}
            buttonLabel={terrainFileName ? "Replace elevation file" : "Choose elevation file"}
            multiple={false}
            onFilesSelected={onFilesSelected}
          />
          <FieldDescription>
            Optional. Supports GeoTIFF and Cloud Optimized GeoTIFF (.tif, .tiff). The map surface follows its elevation
            grid within coverage and stays flat outside it. Vertical reference:{" "}
            {terrainLayer?.verticalReference ?? "unverified"}.
          </FieldDescription>
        </>
      )}
      {terrainError ? (
        <FieldError match={true} role="alert">
          {terrainError}
        </FieldError>
      ) : null}
      {terrainLayer ? (
        <div className="grid gap-2" role="status" aria-label="Elevation data preview">
          <TerrainLayerPreview terrain={terrainLayer} />
          <FieldDescription>
            {terrainLayer.gridSize} × {terrainLayer.gridSize} samples · {terrainLayer.widthM} m coverage ·{" "}
            {(terrainLayer.widthM / (terrainLayer.gridSize - 1)).toFixed(1)} m sample spacing ·{" "}
            {terrainLayer.elevationsM
              .reduce((minimum, value) => Math.min(minimum, value), Number.POSITIVE_INFINITY)
              .toFixed(2)}{" "}
            to{" "}
            {terrainLayer.elevationsM
              .reduce((maximum, value) => Math.max(maximum, value), Number.NEGATIVE_INFINITY)
              .toFixed(2)}{" "}
            m elevation. This grid shapes the map surface inside its coverage. Vertical reference:{" "}
            {terrainLayer.verticalReference}.
          </FieldDescription>
        </div>
      ) : null}
    </FieldRoot>
  );
}
