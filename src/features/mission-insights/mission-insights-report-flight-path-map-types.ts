import { type JsonRecord, sampleMedia } from "./mission-insights-report-data";

export const defaultMapLayers = {
  route: true,
  waypoints: true,
  captures: true,
  detections: true,
  areas: true,
  avoids: true,
  altitude: true,
};
export type MapLayer = keyof typeof defaultMapLayers;
export type MapHover =
  | { kind: "capture"; item: ReturnType<typeof sampleMedia>[number]; x: number; y: number }
  | { kind: "waypoint"; point: JsonRecord; index: number; x: number; y: number }
  | { kind: "detection"; item: JsonRecord; label: string; x: number; y: number };
