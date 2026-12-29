import { useCallback, useEffect, useRef, useState } from "react";
import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentDescription,
  AttachmentMedia,
  AttachmentTitle,
} from "skytrack-ui/attachment";
import { Button } from "skytrack-ui/button";
import { ChoiceButton, ChoiceGroup } from "skytrack-ui/choice-button";
import { Dropzone } from "skytrack-ui/dropzone";
import { FieldDescription, FieldError, FieldLabel, FieldRoot } from "skytrack-ui/field";
import type { GeoOrigin, MissionTerrainLayer } from "@/domain/mission-model";
import {
  isCurrentWorld2DGeneration,
  isValidWorld2DOrigin,
  resolveWorld2DTerrainState,
  sampleWorld2DTerrainAtOrigin,
  type World2DIndependentTerrain,
} from "@/domain/world-2d-setup";
import { isMissionTerrainLayer } from "@/features/library/database/mission-layer-validation";
import { inspectMapDataFile } from "@/features/map-data/map-data";
import { TerrainLayerPreview } from "@/features/map-data/map-data-preview";
import { Gedtm30Attribution, Gedtm30TerrainSelection, getElevationRange } from "./world-step-elevation";

export type WorldStepTerrainSourceChoice = "" | "gedtm30" | "upload" | "flat";

export interface WorldStepTerrainPending {
  uploadPending: boolean;
  preparePending: boolean;
  savePending: boolean;
}

export interface WorldStepTerrainProps {
  active: boolean;
  disabled: boolean;
  origin: GeoOrigin | null;
  selectedMapDem: MissionTerrainLayer | null;
  sourceChoice: WorldStepTerrainSourceChoice;
  independentTerrain: World2DIndependentTerrain;
  radiusM: number;
  onSourceChoiceChange: (source: WorldStepTerrainSourceChoice) => void;
  onIndependentTerrainChange: (terrain: World2DIndependentTerrain) => void;
  onRadiusMChange: (radiusM: number) => void;
  onPendingChange: (pending: WorldStepTerrainPending) => void;
  onAnnounce?: (message: string) => void;
  onViewCoverage?: () => void;
}

type TerrainFileSelectionProps = {
  disabled: boolean;
  pending: boolean;
  origin: GeoOrigin | null;
  terrainLayer: MissionTerrainLayer | null;
  fileError: string;
  sampleError: string;
  onFilesSelected: (files: File[]) => void;
  onRemove: () => void;
};

function TerrainFileSelection({
  disabled,
  pending,
  origin,
  terrainLayer,
  fileError,
  sampleError,
  onFilesSelected,
  onRemove,
}: TerrainFileSelectionProps) {
  const elevations = terrainLayer?.elevationsM ?? [];
  const minimum = elevations.reduce((value, sample) => Math.min(value, sample), Number.POSITIVE_INFINITY);
  const maximum = elevations.reduce((value, sample) => Math.max(value, sample), Number.NEGATIVE_INFINITY);
  const spacingM = terrainLayer && terrainLayer.gridSize > 1 ? terrainLayer.widthM / (terrainLayer.gridSize - 1) : null;

  return (
    <FieldRoot name="world-2d-upload-terrain" invalid={Boolean(fileError || sampleError)}>
      <FieldLabel id="world-2d-upload-terrain-label">Elevation file</FieldLabel>
      <Dropzone
        className="w-full"
        aria-labelledby="world-2d-upload-terrain-label"
        accept=".tif,.tiff,image/tiff"
        hint={terrainLayer ? "Choose a replacement GeoTIFF or COG file." : "Choose a GeoTIFF or COG file."}
        buttonLabel={terrainLayer ? "Replace elevation file" : "Choose elevation file"}
        multiple={false}
        disabled={disabled || pending}
        onFilesSelected={onFilesSelected}
      />
      <FieldDescription>GeoTIFF and Cloud Optimized GeoTIFF (.tif, .tiff).</FieldDescription>
      {terrainLayer ? (
        <>
          <Attachment
            state={pending ? "processing" : "done"}
            aria-label={`Elevation file ${terrainLayer.sourceFileName}`}
          >
            <AttachmentMedia aria-hidden="true">TIFF</AttachmentMedia>
            <AttachmentContent>
              <AttachmentTitle>{terrainLayer.sourceFileName}</AttachmentTitle>
              <AttachmentDescription>
                {terrainLayer.gridSize} × {terrainLayer.gridSize} samples · {terrainLayer.widthM.toLocaleString()} m
                coverage
              </AttachmentDescription>
            </AttachmentContent>
            <AttachmentActions>
              <AttachmentAction
                type="button"
                variant="ghost"
                size="sm"
                disabled={disabled || pending}
                onClick={onRemove}
              >
                Remove
              </AttachmentAction>
            </AttachmentActions>
          </Attachment>
          <TerrainLayerPreview terrain={terrainLayer} />
          <FieldDescription>
            {spacingM === null ? null : `${spacingM.toFixed(1)} m sample spacing · `}
            {Number.isFinite(minimum) && Number.isFinite(maximum)
              ? `${minimum.toFixed(2)} to ${maximum.toFixed(2)} m elevation · `
              : null}
            Vertical reference: {terrainLayer.verticalReference}.
          </FieldDescription>
          {pending ? <FieldDescription role="status">Reading elevation file…</FieldDescription> : null}
        </>
      ) : null}
      {fileError ? (
        <FieldError match={true} role="alert">
          {fileError}
        </FieldError>
      ) : null}
      {sampleError ? (
        <FieldError match={true} role="alert">
          {sampleError}
        </FieldError>
      ) : null}
      {origin && terrainLayer && !sampleError ? (
        <FieldDescription role="status">Elevation data covers the selected location.</FieldDescription>
      ) : null}
    </FieldRoot>
  );
}

function isTerrainSourceChoice(value: unknown): value is WorldStepTerrainSourceChoice {
  return value === "" || value === "gedtm30" || value === "upload" || value === "flat";
}

export function WorldStepTerrain({
  active,
  disabled,
  origin,
  selectedMapDem,
  sourceChoice,
  independentTerrain,
  radiusM,
  onSourceChoiceChange,
  onIndependentTerrainChange,
  onRadiusMChange,
  onPendingChange,
  onAnnounce,
  onViewCoverage,
}: WorldStepTerrainProps) {
  const [uploadPending, setUploadPending] = useState(false);
  const [gedtmPending, setGedtmPending] = useState({ preparePending: false, savePending: false });
  const [uploadError, setUploadError] = useState("");
  const generationRef = useRef(0);
  const uploadOperationRef = useRef(false);
  const pendingCallbackRef = useRef(onPendingChange);
  pendingCallbackRef.current = onPendingChange;
  const notifiedPendingRef = useRef("not-reported");
  const contextRef = useRef({ active, disabled, origin, selectedMapDem, sourceChoice, radiusM });
  contextRef.current = { active, disabled, origin, selectedMapDem, sourceChoice, radiusM };

  const invalidateUpload = useCallback(() => {
    generationRef.current += 1;
    uploadOperationRef.current = false;
    setUploadPending(false);
  }, []);

  useEffect(() => {
    const pending = {
      uploadPending,
      preparePending: gedtmPending.preparePending,
      savePending: gedtmPending.savePending,
    };
    const signature = `${Number(pending.uploadPending)}:${Number(pending.preparePending)}:${Number(pending.savePending)}`;
    if (notifiedPendingRef.current === signature) return;
    notifiedPendingRef.current = signature;
    pendingCallbackRef.current(pending);
  }, [uploadPending, gedtmPending]);

  useEffect(
    () => () => {
      generationRef.current += 1;
      uploadOperationRef.current = false;
      pendingCallbackRef.current({ uploadPending: false, preparePending: false, savePending: false });
    },
    [],
  );

  useEffect(() => {
    if (!uploadOperationRef.current) return;
    const current = contextRef.current;
    const contextStillValid =
      current.active && !current.disabled && !current.selectedMapDem && current.sourceChoice === "upload";
    if (!contextStillValid) invalidateUpload();
  }, [active, disabled, selectedMapDem, sourceChoice, invalidateUpload]);

  const resolution = origin ? resolveWorld2DTerrainState(selectedMapDem, independentTerrain, origin, radiusM) : null;
  const activeInContext = active && !disabled;
  const mapDemRange = selectedMapDem ? getElevationRange(selectedMapDem.elevationsM) : null;
  const isGedtm30MapDem = selectedMapDem
    ? selectedMapDem.sourceName === "GEDTM30 v20250611" || /^gedtm30-/i.test(selectedMapDem.sourceFileName)
    : false;
  const uploadLayer = independentTerrain.source === "upload" ? independentTerrain.layer : null;
  const uploadSampleError =
    sourceChoice === "upload" && uploadLayer && origin && sampleWorld2DTerrainAtOrigin(uploadLayer, origin) === null
      ? "This elevation file does not cover the selected location. Choose a location inside its coverage or replace the file."
      : "";

  const isCurrentUpload = (generation: number) => {
    const current = contextRef.current;
    return (
      isCurrentWorld2DGeneration(generation, generationRef.current) &&
      uploadOperationRef.current &&
      current.active &&
      !current.disabled &&
      !current.selectedMapDem &&
      current.sourceChoice === "upload"
    );
  };

  const chooseSource = (value: unknown) => {
    if (!isTerrainSourceChoice(value) || !activeInContext || selectedMapDem) return;
    invalidateUpload();
    setUploadError("");
    onSourceChoiceChange(value);
    if (value === "flat") {
      onIndependentTerrainChange({ source: "flat" });
    } else if (value === "upload") {
      onIndependentTerrainChange(independentTerrain.source === "upload" ? independentTerrain : { source: "none" });
    } else if (value === "gedtm30") {
      const matching =
        independentTerrain.source === "gedtm30" &&
        origin !== null &&
        isValidWorld2DOrigin(origin) &&
        resolveWorld2DTerrainState(null, independentTerrain, origin, radiusM).satisfied;
      if (!matching) onIndependentTerrainChange({ source: "none" });
    } else {
      onIndependentTerrainChange({ source: "none" });
    }
  };

  const selectElevationFiles = async (files: File[]) => {
    if (!activeInContext || selectedMapDem || sourceChoice !== "upload") return;
    invalidateUpload();
    setUploadError("");
    const file = files[0];
    if (!file) return;
    const generation = generationRef.current;
    uploadOperationRef.current = true;
    setUploadPending(true);
    onAnnounce?.("Reading elevation file.");
    try {
      if (files.length !== 1) throw new Error("Choose one GeoTIFF or COG elevation file.");
      if (!/\.tiff?$/iu.test(file.name)) throw new Error("Choose a GeoTIFF or COG file (.tif or .tiff).");
      const inspected = await inspectMapDataFile(file);
      if (!isCurrentUpload(generation)) return;
      if (!inspected.terrain || !isMissionTerrainLayer(inspected.terrain)) {
        throw new Error("This file does not contain a supported elevation grid.");
      }
      onIndependentTerrainChange({ source: "upload", layer: inspected.terrain });
      onAnnounce?.("Elevation file ready.");
    } catch (caught) {
      if (!isCurrentUpload(generation)) return;
      setUploadError(caught instanceof Error ? caught.message : "Elevation data could not be read.");
      onAnnounce?.("Elevation file could not be read.");
    } finally {
      if (isCurrentUpload(generation)) {
        uploadOperationRef.current = false;
        setUploadPending(false);
      }
    }
  };

  const removeElevationFile = () => {
    invalidateUpload();
    setUploadError("");
    onSourceChoiceChange("");
    onIndependentTerrainChange({ source: "none" });
  };

  return (
    <section aria-labelledby="world-2d-terrain-heading" className="flex min-w-0 flex-col gap-3">
      <h2 id="world-2d-terrain-heading" className="m-0 text-lg font-medium text-(--foreground)">
        Terrain
      </h2>
      {selectedMapDem ? (
        <FieldRoot name="world-2d-map-dem" invalid={!resolution?.satisfied}>
          <FieldLabel>Map elevation</FieldLabel>
          {resolution?.satisfied ? (
            <>
              <FieldDescription role="status">Elevation is included with the selected map dataset.</FieldDescription>
              <FieldDescription>
                {selectedMapDem.sourceName || selectedMapDem.sourceFileName} ·{" "}
                {Math.round(selectedMapDem.widthM).toLocaleString()} m coverage · {selectedMapDem.gridSize} ×{" "}
                {selectedMapDem.gridSize}
                {mapDemRange ? ` · ${mapDemRange.min.toFixed(1)} to ${mapDemRange.max.toFixed(1)} m` : null} · Vertical
                reference: {selectedMapDem.verticalReference}.
              </FieldDescription>
              {isGedtm30MapDem ? <Gedtm30Attribution /> : null}
            </>
          ) : (
            <FieldError match={true} role="alert">
              {origin
                ? "Selected map elevation does not cover this location. Choose a location inside its elevation coverage."
                : "Select a valid location to check this map elevation."}
            </FieldError>
          )}
          {onViewCoverage ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={onViewCoverage}>
                View coverage
              </Button>
            </div>
          ) : null}
        </FieldRoot>
      ) : (
        <>
          <FieldRoot name="world-2d-terrain-source">
            <FieldLabel id="world-2d-terrain-source-label">Terrain source</FieldLabel>
            <ChoiceGroup
              aria-labelledby="world-2d-terrain-source-label"
              value={sourceChoice}
              onValueChange={chooseSource}
              className="flex flex-col items-stretch gap-2 sm:flex-row sm:flex-wrap sm:items-start"
            >
              {(
                [
                  ["gedtm30", "GEDTM30"],
                  ["upload", "Upload file"],
                  ["flat", "Flat"],
                ] as const
              ).map(([value, label]) => (
                <ChoiceButton
                  key={value}
                  value={value}
                  disabled={!activeInContext}
                  selectedVariant="default"
                  size="sm"
                  showCheckmark={true}
                >
                  {label}
                </ChoiceButton>
              ))}
            </ChoiceGroup>
          </FieldRoot>

          {sourceChoice === "gedtm30" ? (
            <Gedtm30TerrainSelection
              active={active}
              disabled={disabled || Boolean(selectedMapDem)}
              origin={origin}
              radiusM={radiusM}
              independentTerrain={independentTerrain}
              onIndependentTerrainChange={onIndependentTerrainChange}
              onRadiusMChange={onRadiusMChange}
              onPendingChange={setGedtmPending}
              onAnnounce={onAnnounce}
            />
          ) : null}

          {sourceChoice === "upload" ? (
            <TerrainFileSelection
              disabled={!activeInContext}
              pending={uploadPending}
              origin={origin}
              terrainLayer={uploadLayer}
              fileError={uploadError}
              sampleError={uploadSampleError}
              onFilesSelected={(files) => void selectElevationFiles(files)}
              onRemove={removeElevationFile}
            />
          ) : null}

          {sourceChoice === "flat" ? (
            <p role="status" className="m-0 text-sm leading-normal text-muted-foreground">
              Use a flat ground surface.
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}
