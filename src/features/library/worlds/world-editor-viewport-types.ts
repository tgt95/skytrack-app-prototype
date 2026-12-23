import type { MutableRefObject } from "react";
import type { WorldRevisionParams, WorldVec3 } from "@/domain/world-management";
import type { GroundAlignMode } from "@/domain/world-ground-align";
import type * as THREE from "three";
import type { WorkspaceWorldRecord } from "@/features/library/database/workspace-resources-store";
import type { MissionBasemapStyle } from "@/shared/map-tiles";
import type { Mode, Step } from "./world-editor-viewport-scene";

export interface WorldEditorViewportProps {
  groundAlignActive?: boolean;
  groundAlignMode?: GroundAlignMode;
  groundAlignPoints?: WorldVec3[];
  groundAlignFlip?: boolean;
  showGroundIntersection?: boolean;
  hideBasemap?: boolean;
  onShowGroundIntersectionChange?: (visible: boolean) => void;
  onHideBasemapChange?: (hidden: boolean) => void;
  onPickGroundPoint?: (pointLocal: WorldVec3, cameraWorldPos: WorldVec3) => void;
  onDragGroundPoint?: (index: number, pointLocal: WorldVec3) => void;
  onLoadedModelChange?: (loaded: THREE.Object3D | null) => void;
  world: WorkspaceWorldRecord;
  params: WorldRevisionParams;
  mode?: Mode;
  step?: Step;
  collision?: boolean;
  scalePoints?: WorldVec3[];
  appliedBasemapGeo?: { lat: number; lon: number } | null;
  basemapStyle?: MissionBasemapStyle;
  onBasemapStyleChange?: (style: MissionBasemapStyle) => void;
  onSpawn?: (point: WorldVec3, hasCollision: boolean) => void;
  onPickPoint?: (point: WorldVec3) => void;
  onGroundTransform?: (
    transform: Pick<
      WorldRevisionParams,
      "groundOffsetX" | "groundOffsetY" | "groundOffsetZ" | "groundRollDeg" | "groundTiltDeg" | "groundYawDeg"
    >,
  ) => void;
  centerGroundRef?: MutableRefObject<
    (() => Pick<WorldRevisionParams, "groundOffsetX" | "groundOffsetY"> | null) | null
  >;
  fillViewport?: boolean;
}
