import type { MutableRefObject } from "react";
import type { WorldRevisionParams, WorldVec3 } from "@/domain/world-management";
import type { WorkspaceWorldRecord } from "@/features/library/database/workspace-resources-store";
import type { MissionBasemapStyle } from "@/shared/map-tiles";
import type { Mode, Step } from "./world-editor-viewport-scene";

export interface WorldEditorViewportProps {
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
