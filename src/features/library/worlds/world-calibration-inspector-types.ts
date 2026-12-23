import type { WorldRevision, WorldRevisionParams, WorldVec3 } from "@/domain/world-management";
import type { GroundAlignMode, GroundAlignmentResult } from "@/domain/world-ground-align";
import type { MissionBasemapStyle } from "@/shared/map-tiles";
import type { WorkspaceWorldRecord } from "@/features/library/database/workspace-resources-store";
import type { WorkbenchTopBarAccount } from "@/ui/layout/workbench-chrome";

export type WorldCalibrationStep = "overview" | "ground" | "location" | "scale" | "spawn";
export type WorldMissionUse = { id: string; name: string; project: string; projectId: string };
export type WorldCalibrationChange = (params: WorldRevisionParams) => void;

export interface WorldCalibrationWorkspaceProps {
  world: WorkspaceWorldRecord;
  worlds: WorkspaceWorldRecord[];
  missions: WorldMissionUse[];
  account?: WorkbenchTopBarAccount;
  persist: (world: WorkspaceWorldRecord) => boolean;
  onDeleteWorld?: (worldId: string) => boolean | void;
  onOpenMission?: (mission: WorldMissionUse) => void;
  onOpenProject?: (projectId: string) => void;
  onBackToLibrary: () => void;
  onOpenRevision: (revision: number) => void;
  onSaved?: () => void;
  initialStep?: WorldCalibrationStep;
  revision?: number;
  badSpawn?: boolean;
  readOnly?: boolean;
}

export interface WorldCalibrationInspectorProps {
  groundAlign?: {
    active: boolean;
    mode: GroundAlignMode;
    points: WorldVec3[];
    targetIndex: 0 | 1 | 2;
    flip: boolean;
    alignXAxis: boolean;
    anchorToOrigin: boolean;
    preview: GroundAlignmentResult | null;
    validationReason?: string;
  };
  onGroundAlignToggle?: (active: boolean) => void;
  onGroundAlignModeChange?: (mode: GroundAlignMode) => void;
  onGroundAlignRepick?: (index: 0 | 1 | 2) => void;
  onGroundAlignFlipChange?: (flip: boolean) => void;
  onGroundAlignXAxisChange?: (alignXAxis: boolean) => void;
  onGroundAlignOriginChange?: (anchorToOrigin: boolean) => void;
  onGroundAlignApply?: () => void;
  onGroundAlignResetPoints?: () => void;
  onQuickAxisRotate?: (axis: "x" | "y" | "z", deg: number) => void;
  step: WorldCalibrationStep;
  readOnly?: boolean;
  world: WorkspaceWorldRecord;
  currentUserName?: string;
  params: WorldRevisionParams;
  baseline: WorldRevisionParams;
  revisions: WorldRevision[];
  missions: WorldMissionUse[];
  collision: boolean;
  scalePoints: WorldVec3[];
  scalePointTarget: 0 | 1;
  realDistance: number;
  manualScaleFactor: boolean;
  onChange: WorldCalibrationChange;
  onStep: (step: WorldCalibrationStep) => void;
  onPickScalePoint: (index: 0 | 1) => void;
  onRealDistanceChange: (value: number) => void;
  onManualScaleFactorChange: (value: number) => void;
  onOpenRevision: (revision: number) => void;
  onCopyPath: () => void;
  onOpenFolder: () => void;
  onOpenMission?: (mission: WorldMissionUse) => void;
  onOpenProject?: (projectId: string) => void;
  onSave: () => void;
  onResetScale: () => void;
  onCenterGround?: () => void;
  dirty: boolean;
  saved: boolean;
  saving: boolean;
  saveError: string;
  appliedBasemapGeo?: { lat: number; lon: number } | null;
  basemapStyle?: MissionBasemapStyle;
  onApplyBasemap?: (geo: { lat: number; lon: number } | null) => void;
}
