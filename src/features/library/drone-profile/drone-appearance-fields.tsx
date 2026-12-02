import { useEffect, useRef, useState } from "react";
import { Button } from "skytrack-ui/button";
import {
  Attachment,
  AttachmentContent,
  AttachmentDescription,
  AttachmentMedia,
  AttachmentTitle,
} from "skytrack-ui/attachment";
import { Dropzone } from "skytrack-ui/dropzone";
import { Tabs, TabsList, TabsPanel, TabsTab } from "skytrack-ui/tabs";
import type { DroneAppearanceMode } from "@/features/library/database/drone-store";
import { readAndValidateWorldGlbFile } from "@/features/library/database/world-glb-validation";
import {
  GLB_THUMBNAIL_THETA_OFFSET,
  THUMBNAIL_ISOMETRIC_PHI,
  THUMBNAIL_ISOMETRIC_THETA,
} from "./preview/drone-preview";

const DRONE_THUMBNAIL_WIDTH = 768;
const DRONE_THUMBNAIL_HEIGHT = 576;
const MAX_DRONE_THUMBNAIL_DATA_URL_LENGTH = 120_000;
const GLB_ROTATION_STEP_DEGREES = 45;
const DEFAULT_GLB_ROTATION_DEGREES =
  (GLB_THUMBNAIL_THETA_OFFSET * 180) / Math.PI;

async function createStoredThumbnail(image: Blob): Promise<string> {
  const bitmap = await createImageBitmap(image);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = DRONE_THUMBNAIL_WIDTH;
    canvas.height = DRONE_THUMBNAIL_HEIGHT;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Could not prepare the GLB thumbnail.");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    for (const quality of [0.9, 0.86, 0.82, 0.78, 0.68, 0.58]) {
      const thumbnail = canvas.toDataURL("image/webp", quality);
      if (
        thumbnail.startsWith("data:image/webp;base64,") &&
        thumbnail.length <= MAX_DRONE_THUMBNAIL_DATA_URL_LENGTH
      ) {
        return thumbnail;
      }
    }
    const pngThumbnail = canvas.toDataURL("image/png");
    if (pngThumbnail.length <= MAX_DRONE_THUMBNAIL_DATA_URL_LENGTH) {
      return pngThumbnail;
    }
    throw new Error("This GLB preview is too large to save as a thumbnail.");
  } finally {
    bitmap.close();
  }
}

async function renderGlbAtRotation(
  buffer: ArrayBuffer | Uint8Array,
  rotationDegrees: number,
): Promise<string> {
  const { renderGlbThumbnail } =
    await import("@/features/library/database/world-glb-preview");
  const renderedPreview = await renderGlbThumbnail(buffer, {
    width: DRONE_THUMBNAIL_WIDTH,
    height: DRONE_THUMBNAIL_HEIGHT,
    cameraTheta: THUMBNAIL_ISOMETRIC_THETA + (rotationDegrees * Math.PI) / 180,
    cameraPhi: THUMBNAIL_ISOMETRIC_PHI,
    fitPadding: 0.8,
    transparentBackground: true,
  });
  return createStoredThumbnail(renderedPreview);
}

export function DroneAppearanceFields({
  mode,
  thumbnailDataUrl,
  fileName,
  glbSourceBytes,
  rotationDegrees,
  onModeChange,
  onImport,
  onRotationChange,
}: {
  mode: DroneAppearanceMode;
  thumbnailDataUrl?: string;
  fileName?: string;
  glbSourceBytes?: Uint8Array | null;
  rotationDegrees: number;
  onModeChange: (mode: DroneAppearanceMode) => void;
  onImport: (
    thumbnailDataUrl: string,
    fileName: string,
    sourceBytes: Uint8Array,
    rotationDegrees: number,
  ) => void;
  onRotationChange: (rotationDegrees: number) => void;
}) {
  const [isRendering, setIsRendering] = useState(false);
  const [error, setError] = useState("");
  const importRequestRef = useRef(0);
  const hasLoadedGlb = Boolean(glbSourceBytes?.length);

  useEffect(
    () => () => {
      importRequestRef.current += 1;
    },
    [],
  );

  const importGlb = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    const requestId = ++importRequestRef.current;
    setIsRendering(true);
    setError("");
    try {
      const { fileName: normalizedFileName, buffer } =
        await readAndValidateWorldGlbFile(file);
      if (requestId !== importRequestRef.current) return;
      const glbBytes = new Uint8Array(buffer);
      const thumbnailDataUrl = await renderGlbAtRotation(
        glbBytes,
        DEFAULT_GLB_ROTATION_DEGREES,
      );
      if (requestId !== importRequestRef.current) return;
      onImport(
        thumbnailDataUrl,
        normalizedFileName,
        glbBytes,
        DEFAULT_GLB_ROTATION_DEGREES,
      );
    } catch (cause) {
      if (requestId !== importRequestRef.current) return;
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not render this GLB model.",
      );
    } finally {
      if (requestId === importRequestRef.current) setIsRendering(false);
    }
  };

  const rotatePreview = async (step: number) => {
    const glbBytes = glbSourceBytes;
    if (!glbBytes?.length || !fileName || isRendering) return;
    const requestId = ++importRequestRef.current;
    const nextRotation = (rotationDegrees + step + 360) % 360;
    setIsRendering(true);
    setError("");
    // Update the live GLB preview immediately; thumbnail rendering can take
    // longer and should not make the rotation controls feel unresponsive.
    onRotationChange(nextRotation);
    try {
      const thumbnailDataUrl = await renderGlbAtRotation(
        glbBytes,
        nextRotation,
      );
      if (requestId !== importRequestRef.current) return;
      onImport(thumbnailDataUrl, fileName, glbBytes, nextRotation);
    } catch (cause) {
      if (requestId !== importRequestRef.current) return;
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not render this GLB model.",
      );
    } finally {
      if (requestId === importRequestRef.current) setIsRendering(false);
    }
  };

  const resetPreviewRotation = () => {
    const step = DEFAULT_GLB_ROTATION_DEGREES - rotationDegrees;
    if (step !== 0) void rotatePreview(step);
  };

  return (
    <Tabs
      value={mode}
      onValueChange={(value: unknown) => {
        if (value === "generated-8-bit" || value === "imported-glb") {
          if (value === "generated-8-bit") {
            importRequestRef.current += 1;
            setIsRendering(false);
          }
          setError("");
          onModeChange(value);
        }
      }}
      className="flex flex-col gap-4"
    >
      <TabsList variant="filled" width="full" aria-label="Drone appearance">
        <TabsTab value="generated-8-bit">Generated (8 bit)</TabsTab>
        <TabsTab value="imported-glb">Import GLB model</TabsTab>
      </TabsList>
      <TabsPanel value="generated-8-bit" className="flex flex-col gap-3">
        <p className="m-0 text-sm text-muted-foreground">
          Uses the current drone preview as the profile thumbnail.
        </p>
      </TabsPanel>
      <TabsPanel value="imported-glb" className="flex flex-col gap-3">
        <Dropzone
          accept=".glb,model/gltf-binary"
          multiple={false}
          disabled={isRendering}
          buttonLabel={
            isRendering ? "Rendering thumbnail…" : "Choose GLB model"
          }
          hint="Select or drop one GLB model to create the profile thumbnail."
          onFilesSelected={importGlb}
          data-testid="ms-drone-appearance-glb-dropzone"
        />
        {thumbnailDataUrl ? (
          <Attachment
            state="done"
            orientation={hasLoadedGlb ? "vertical" : "horizontal"}
            className="w-full"
          >
            <AttachmentMedia
              variant="image"
              className={
                hasLoadedGlb
                  ? "aspect-[4/3] w-full max-w-xl bg-muted [&>img]:object-contain"
                  : "size-24 bg-muted [&>img]:object-contain"
              }
            >
              <img
                src={thumbnailDataUrl}
                alt=""
                className="size-full object-contain"
              />
            </AttachmentMedia>
            <AttachmentContent>
              <AttachmentTitle>
                {fileName || "Imported GLB model"}
              </AttachmentTitle>
              <AttachmentDescription>GLB model thumbnail</AttachmentDescription>
              {hasLoadedGlb ? (
                <div className="mt-3 flex flex-col gap-3">
                  <p className="m-0 text-sm text-muted-foreground">
                    Rotate the preview until the intended front faces forward.
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      aria-live="polite"
                      className="mr-1 text-sm text-muted-foreground"
                    >
                      View rotation: {rotationDegrees}°
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isRendering}
                      aria-label="Rotate preview counterclockwise 45 degrees"
                      onClick={() =>
                        void rotatePreview(-GLB_ROTATION_STEP_DEGREES)
                      }
                    >
                      −45°
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isRendering}
                      aria-label="Rotate preview clockwise 45 degrees"
                      onClick={() =>
                        void rotatePreview(GLB_ROTATION_STEP_DEGREES)
                      }
                    >
                      +45°
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={
                        isRendering ||
                        rotationDegrees === DEFAULT_GLB_ROTATION_DEGREES
                      }
                      onClick={resetPreviewRotation}
                    >
                      Reset view
                    </Button>
                    {isRendering ? (
                      <span
                        role="status"
                        className="text-sm text-muted-foreground"
                      >
                        Rendering preview…
                      </span>
                    ) : null}
                  </div>
                </div>
              ) : (
                <p className="mt-3 mb-0 text-sm text-muted-foreground">
                  Re-import this GLB to adjust its view.
                </p>
              )}
            </AttachmentContent>
          </Attachment>
        ) : null}
        {error ? (
          <p role="alert" className="m-0 text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </TabsPanel>
    </Tabs>
  );
}
