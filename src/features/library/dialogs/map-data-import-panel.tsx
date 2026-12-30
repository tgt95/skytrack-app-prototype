import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FileIcon, FileTextIcon, MapTrifoldIcon, TrashIcon } from "@phosphor-icons/react";
import { Badge } from "skytrack-ui/badge";
import { Button } from "skytrack-ui/button";
import {
  Attachment,
  AttachmentContent,
  AttachmentDescription,
  AttachmentAction,
  AttachmentActions,
  AttachmentMedia,
  AttachmentTitle,
} from "skytrack-ui/attachment";
import { CheckboxRoot } from "skytrack-ui/checkbox";
import { Dropzone } from "skytrack-ui/dropzone";
import { FieldControl, FieldDescription, FieldError, FieldLabel, FieldRoot } from "skytrack-ui/field";
import type { MapDataFileRecord, MapDataPreflight } from "@/features/map-data/map-data";
import { MapDataPreview } from "@/features/map-data/map-data-preview";
import { inspectMapDataFile, loadBundledMapSpaceSample } from "@/features/map-data/map-data";
import { formatKilobytesOrMegabytes } from "@/shared/file-size";

interface ImportFile extends MapDataPreflight {
  id: string;
  included: boolean;
}

export type MapDataImportIncludedFile = MapDataPreflight & { id: string };

export interface MapDataImportPanelActions {
  canImport: boolean;
  importing: boolean;
  submit: () => Promise<void>;
  cancel: () => void;
}

export interface MapDataImportPanelProps {
  onImport: (name: string, files: MapDataFileRecord[]) => Promise<unknown>;
  onActionsChange?: (actions: MapDataImportPanelActions | null) => void;
  onIncludedFilesChange?: (files: MapDataImportIncludedFile[]) => void;
  onComplete?: (result: unknown, files: MapDataFileRecord[]) => void;
  onCancel: () => void;
  showMapPreview?: boolean;
  scrollable?: boolean;
  embedded?: boolean;
}

const formatMapDataFileSize = (bytes: number) => formatKilobytesOrMegabytes(bytes, { base: 1000, zeroLabel: "0 B" });

const mapDataContentLabel = (file: MapDataPreflight, preview = false) => {
  const hasFeatures = file.type === "boundary" || file.featureCount > 0;
  const hasElevation = Boolean(file.terrain);
  const hasBuildings = Boolean(file.sceneSummary?.buildings);
  if (preview && hasFeatures && hasElevation) return "Map features and elevation";
  if (preview && hasFeatures) return hasBuildings ? "Building footprints" : "Map features";
  if (preview && hasElevation) return "Elevation surface";
  if (hasFeatures)
    return `Map features${hasBuildings ? " · 3D buildings" : ""}${hasElevation ? " · elevation grid" : ""}`;
  return hasElevation ? "Elevation grid" : "Map data";
};

export function MapDataImportPanel({
  onImport,
  onActionsChange,
  onIncludedFilesChange,
  onComplete,
  onCancel,
  showMapPreview = true,
  scrollable = false,
  embedded = false,
}: MapDataImportPanelProps) {
  const [datasetName, setDatasetName] = useState("");
  const [files, setFiles] = useState<ImportFile[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState("");
  const [fileError, setFileError] = useState("");
  const [nameError, setNameError] = useState("");
  const importingRef = useRef(false);
  const filesRef = useRef<ImportFile[]>(files);
  const cbRef = useRef({ onImport, onActionsChange, onIncludedFilesChange, onComplete, onCancel });
  cbRef.current = { onImport, onActionsChange, onIncludedFilesChange, onComplete, onCancel };
  filesRef.current = files;

  const includedFiles = useMemo(() => files.filter((file) => file.included), [files]);
  const includedPreviewFiles = useMemo(
    () => includedFiles.map(({ included: _included, ...file }) => file),
    [includedFiles],
  );
  const includedBytes = useMemo(() => includedFiles.reduce((sum, file) => sum + file.size, 0), [includedFiles]);
  const previewFile = includedFiles[0] ?? null;
  const hasMapFeatureLayer = includedFiles.some((file) => file.type === "scene" && file.featureCount > 0);
  const needsMapFeatureLayer = files.length > 0 && !hasMapFeatureLayer;

  const reset = useCallback(() => {
    filesRef.current = [];
    setDatasetName("");
    setFiles([]);
    setErrors([]);
    setLoading(false);
    setImporting(false);
    setImportError("");
    setFileError("");
    setNameError("");
  }, []);
  const toggleFile = (id: string, checked: unknown) =>
    setFiles((current) => current.map((item) => (item.id === id ? { ...item, included: Boolean(checked) } : item)));

  useEffect(() => cbRef.current.onIncludedFilesChange?.(includedPreviewFiles), [includedPreviewFiles]);
  const headerClass = scrollable
    ? `shrink-0 border-b border-border ${embedded ? "py-3" : "px-6 py-5"}`
    : `grid gap-1${embedded ? " border-b border-border pb-3" : ""}`;
  const bodyClass = scrollable
    ? `grid min-h-0 flex-1 overflow-y-auto ${embedded ? "gap-4 py-4" : "gap-5 p-6"}`
    : `grid ${embedded ? "gap-4 py-4" : "gap-5"}`;
  const fileKey = (file: { name: string; size: number }) => `${file.name}\0${file.size}`;
  const addFiles = async (selected: File[]) => {
    setFileError("");
    setErrors([]);
    const nextFiles: ImportFile[] = [];
    const nextErrors: string[] = [];
    for (const file of selected) {
      if ([...filesRef.current, ...nextFiles].some((item) => fileKey(item) === fileKey(file))) {
        nextErrors.push(`${file.name}: already selected.`);
        continue;
      }
      try {
        nextFiles.push({ ...(await inspectMapDataFile(file)), id: crypto.randomUUID(), included: true });
      } catch (error) {
        nextErrors.push(error instanceof Error ? error.message : `${file.name} could not be read.`);
      }
    }
    const seen = new Set(filesRef.current.map(fileKey));
    const uniqueNext = nextFiles.filter((item) => !seen.has(fileKey(item)) && Boolean(seen.add(fileKey(item))));
    const candidateFiles = [...filesRef.current, ...uniqueNext];
    const acceptedFiles = candidateFiles.slice(0, 100);
    const skipped = candidateFiles.length - acceptedFiles.length;
    if (skipped > 0)
      nextErrors.push(
        `Select up to 100 files at a time. ${skipped} ${skipped === 1 ? "file was" : "files were"} skipped.`,
      );
    if (acceptedFiles.reduce((sum, file) => sum + file.size, 0) > 50_000_000) {
      nextErrors.push("Selected map data exceeds the 50 MB total limit. Remove files and try again.");
    } else {
      filesRef.current = acceptedFiles;
      setFiles(acceptedFiles);
    }
    setErrors(nextErrors);
  };

  const addSample = async () => {
    setLoading(true);
    setFileError("");
    setImportError("");
    try {
      await addFiles(await loadBundledMapSpaceSample());
      setDatasetName((value) => value.trim() || "Mission Studio map sample");
    } catch (error) {
      setFileError(error instanceof Error ? error.message : "Sample map data could not be loaded.");
    } finally {
      setLoading(false);
    }
  };

  const submit = useCallback(async () => {
    const cleanName = datasetName.trim();
    const selected = includedFiles;
    setNameError(cleanName ? "" : "Enter a Dataset name.");
    setImportError("");
    if (importingRef.current || !cleanName || selected.length === 0 || !hasMapFeatureLayer) return;
    const importFiles: MapDataFileRecord[] = selected.map(
      ({ included: _i, terrain: _t, sceneLayer: _s, ...file }) => file,
    );
    importingRef.current = true;
    setImporting(true);
    let result: unknown;
    try {
      result = await cbRef.current.onImport(cleanName, importFiles);
    } catch (error) {
      setImportError(error instanceof Error ? error.message : "Map data could not be saved.");
      return;
    } finally {
      importingRef.current = false;
      setImporting(false);
    }
    reset();
    cbRef.current.onComplete?.(result, importFiles);
  }, [datasetName, hasMapFeatureLayer, includedFiles, reset]);

  const cancel = useCallback(() => {
    if (importingRef.current) return;
    reset();
    cbRef.current.onCancel();
  }, [reset]);

  const canImport = !importing && includedFiles.length > 0 && hasMapFeatureLayer && Boolean(datasetName.trim());
  const actions = useMemo(() => ({ canImport, importing, submit, cancel }), [canImport, cancel, importing, submit]);

  useEffect(() => cbRef.current.onActionsChange?.(actions), [actions]);
  useEffect(() => () => cbRef.current.onActionsChange?.(null), []);

  return (
    <div
      className={scrollable ? "flex min-h-0 flex-1 flex-col gap-0" : "grid gap-5"}
      data-testid="ms-map-data-import-panel"
    >
      <header className={headerClass}>
        {embedded ? (
          <>
            <h2 className="m-0 text-lg font-medium text-(--foreground)">Import map data</h2>
            <p className="m-0 text-sm leading-snug text-muted-foreground">
              GeoJSON or GeoPackage map features, with optional GeoTIFF or COG elevation. Files stay in this browser.
            </p>
          </>
        ) : (
          <div className="grid gap-1">
            <h2 className="m-0 text-lg font-medium text-(--foreground)">Import map data</h2>
            <p className="m-0 text-sm text-muted-foreground">
              Add building context from GeoJSON or GeoPackage, with optional terrain from GeoTIFF or Cloud Optimized
              GeoTIFF. Files stay in this browser.
            </p>
          </div>
        )}
      </header>
      <div className={bodyClass}>
        <section className="grid gap-3" aria-labelledby="ms-map-source-title">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 id="ms-map-source-title" className="m-0 text-base font-medium text-(--foreground)">
              Source files
            </h3>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={loading || importing}
              onClick={addSample}
              data-testid="ms-mapspace-sample"
            >
              <MapTrifoldIcon aria-hidden="true" />
              {loading ? "Loading sample…" : "Use sample map data"}
            </Button>
          </div>
          <Dropzone
            accept=".geojson,.gpkg,.json,.tif,.tiff,application/geo+json,application/json,application/geopackage+sqlite3,image/tiff"
            multiple
            disabled={loading || importing || files.length >= 100}
            buttonLabel="Choose files"
            hint="Drop GeoJSON, GeoPackage, or GeoTIFF files · up to 25 MB per file, 50 MB total, 100 files"
            onFilesSelected={addFiles}
            data-testid="ms-map-data-dropzone"
          />
          <FieldRoot invalid={Boolean(fileError)}>
            <FieldDescription>
              Include at least one map feature file; add an elevation GeoTIFF in the same dataset or separately in Step
              2. Buildings and trees appear as simplified 3D context. For a separate 3D model, use Create Mission →
              World → 3D → Import world.
            </FieldDescription>
            <FieldDescription>
              The sample adds seven selectable landmark scenes across Ho Chi Minh City, Da Nang and Hanoi, plus Vietnam
              province boundaries. Six new scenes include OpenStreetMap context and GEDTM30 elevation grids.
            </FieldDescription>
            {fileError ? (
              <FieldError match={true} role="alert">
                {fileError}
              </FieldError>
            ) : null}
            {errors.length > 0 ? (
              <ul className="m-0 grid gap-1 pl-5 text-sm text-destructive" role="alert">
                {errors.map((error) => (
                  <li key={error}>{error}</li>
                ))}
              </ul>
            ) : null}
          </FieldRoot>
        </section>

        <section className="grid gap-3" aria-labelledby="ms-map-layers-title">
          <div className="flex items-center justify-between gap-3">
            <h3 id="ms-map-layers-title" className="text-base font-medium text-(--foreground)">
              Detected layers
            </h3>
            <Badge count={includedFiles.length} variant="subtle" size="sm" />
          </div>
          {files.length === 0 ? (
            <p className="m-0 text-sm text-muted-foreground">
              Choose files to see their type, coverage and feature count.
            </p>
          ) : (
            <div className="grid gap-2" role="list" aria-label="Detected map data files">
              {files.map((file) => (
                <Attachment key={file.id} role="listitem" size="sm" state="done" className="min-w-0 gap-2.5 pr-2">
                  <CheckboxRoot
                    checked={file.included}
                    onCheckedChange={(checked) => toggleFile(file.id, checked)}
                    aria-label={`Include ${file.name}`}
                    className="relative z-20"
                  />
                  <AttachmentMedia>
                    {file.type === "boundary" ? <FileIcon aria-hidden="true" /> : <FileTextIcon aria-hidden="true" />}
                  </AttachmentMedia>
                  <AttachmentContent className="min-w-0">
                    <AttachmentTitle className="truncate">{file.name}</AttachmentTitle>
                    <AttachmentDescription>
                      {mapDataContentLabel(file)} ·{" "}
                      {file.sceneSummary
                        ? `${file.sceneSummary.buildings} buildings · ${file.sceneSummary.roads} roads · ${file.sceneSummary.water} water · ${file.sceneSummary.trees} trees · `
                        : ""}
                      {formatMapDataFileSize(file.size)} · {file.featureCount.toLocaleString()} features
                    </AttachmentDescription>
                  </AttachmentContent>
                  <AttachmentActions>
                    <AttachmentAction
                      type="button"
                      size="icon-sm"
                      aria-label={`Remove ${file.name}`}
                      onClick={() => setFiles((current) => current.filter((item) => item.id !== file.id))}
                    >
                      <TrashIcon aria-hidden="true" />
                    </AttachmentAction>
                  </AttachmentActions>
                </Attachment>
              ))}
            </div>
          )}
          {needsMapFeatureLayer ? (
            <FieldRoot invalid={true}>
              <FieldError match={true} role="alert">
                Include a GeoJSON or GeoPackage with map scene features to import a dataset. This GeoTIFF contains
                elevation only. To use the TIFF by itself as terrain, cancel and add it under Elevation data in Step 2.
              </FieldError>
            </FieldRoot>
          ) : null}
          <FieldRoot>
            <FieldDescription>
              {includedFiles.length} of {files.length} files included · {formatMapDataFileSize(includedBytes)}
            </FieldDescription>
          </FieldRoot>
        </section>

        {showMapPreview ? (
          <section className="grid gap-3" aria-labelledby="ms-map-preview-title">
            <h3 id="ms-map-preview-title" className="text-base font-medium text-(--foreground)">
              Map preview
            </h3>
            {previewFile ? (
              <div className="grid gap-2 rounded-(--radius) border border-border bg-card-nested p-4">
                <div className="flex items-center gap-2">
                  <MapTrifoldIcon aria-hidden="true" className="size-5 text-primary" />
                  <span className="text-sm font-medium">{mapDataContentLabel(previewFile, true)}</span>
                  {previewFile.terrain ? <Badge count="Elevation" variant="subtle" size="sm" /> : null}
                </div>
                <MapDataPreview file={previewFile} />
                {previewFile.terrain ? (
                  <p className="m-0 text-sm text-muted-foreground">
                    {previewFile.terrain.gridSize} × {previewFile.terrain.gridSize} elevation samples ·{" "}
                    {previewFile.terrain.widthM} m coverage ·{" "}
                    {(previewFile.terrain.widthM / (previewFile.terrain.gridSize - 1)).toFixed(1)} m sample spacing ·
                    vertical datum unverified
                  </p>
                ) : null}
              </div>
            ) : (
              <p className="m-0 text-sm text-muted-foreground">
                A geographic preview appears after a valid layer is selected.
              </p>
            )}
          </section>
        ) : null}

        <section className="grid gap-3" aria-labelledby="ms-map-dataset-title">
          <h3 id="ms-map-dataset-title" className="text-base font-medium text-(--foreground)">
            Dataset details
          </h3>
          <FieldRoot name="dataset-name" invalid={Boolean(nameError)}>
            <FieldLabel>Dataset name</FieldLabel>
            <FieldControl
              value={datasetName}
              onValueChange={(value: unknown) => {
                setDatasetName(String(value));
                setNameError("");
              }}
              placeholder="e.g. Landmark 81 survey data"
              aria-invalid={Boolean(nameError)}
            />
            {nameError ? (
              <FieldError match={true}>{nameError}</FieldError>
            ) : (
              <FieldDescription>Saved to this workspace's map datasets.</FieldDescription>
            )}
          </FieldRoot>
          {importError ? (
            <p className="m-0 text-sm text-destructive" role="alert">
              {importError}
            </p>
          ) : null}
        </section>
      </div>
    </div>
  );
}
