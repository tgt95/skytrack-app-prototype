export type JsonRecord = Record<string, unknown>;

export type InsightMedia = {
  artifact: JsonRecord;
  detection: JsonRecord | null;
  id: string;
  name: string;
  kind: "image" | "video";
  actionName: string;
  availability: string;
  captureTime: number | null;
  durationSeconds: number | null;
  width: number | null;
  height: number | null;
  sizeBytes: number | null;
  imageUrl: string | null;
  detectionCount: number;
  detectionEventsDuringRecording: number;
  detectedAreasDuringRecording: number;
  processingError: string;
  syntheticPreview?: boolean;
  previewFrameIndex?: number;
  previewAlt?: string;
};
