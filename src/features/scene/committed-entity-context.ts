import type { Viewer } from "cesium";
import type { GeoOrigin, SceneSelection, StudioMission } from "@/domain/mission-model";
import type { SceneToken } from "./mission-scene-helpers";
import type { AreaVisualVersion } from "@/shared/dev-scenario-state";

export type CesiumNamespace = typeof import("cesium");

export interface CommittedEntityContext {
  viewer: Viewer;
  Cesium: CesiumNamespace;
  mission: StudioMission;
  origin: GeoOrigin;
  cssColor: (varName: SceneToken, alpha: number) => import("cesium").Color;
}

export interface AreaEntityContext extends CommittedEntityContext {
  selection: SceneSelection | null;
  showAreaSurface: boolean;
  areaVisualVersion?: AreaVisualVersion;
  worldModelActive?: boolean;
  worldModelSurfaceKey?: string;
}

export interface RouteEntityContext extends CommittedEntityContext {
  selection: SceneSelection | null;
  simActive: boolean;
  focusedPhotoWaypointId: string | null;
}
