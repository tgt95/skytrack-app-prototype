import type { WorldGroundCandidate, WorldRevision, WorldRevisionParams, WorldVec3 } from "@/domain/world-management";
import type { WorkspaceWorldRecord } from "@/features/library/database/workspace-resources-store";

export type WorldCalibrationStep = "overview" | "ground" | "scale" | "location" | "spawn";
export type WorldTransformMode = "translate" | "rotate";
export type WorldMissionUse = { id: string; name: string; project: string };
export type WorldCalibrationChange = (params: WorldRevisionParams) => void;

export interface WorldCalibrationWorkspaceProps {
  world: WorkspaceWorldRecord;
  worlds: WorkspaceWorldRecord[];
  missions: WorldMissionUse[];
  persist: (world: WorkspaceWorldRecord) => boolean;
  onBackToLibrary: () => void;
  onOpenRevision: (revision: number) => void;
  onSaved?: () => void;
  initialStep?: WorldCalibrationStep;
  revision?: number;
  badSpawn?: boolean;
}

export interface WorldCalibrationInspectorProps {
  step: WorldCalibrationStep;
  world: WorkspaceWorldRecord;
  params: WorldRevisionParams;
  baseline: WorldRevisionParams;
  revisions: WorldRevision[];
  missions: WorldMissionUse[];
  candidates: WorldGroundCandidate[];
  detecting: boolean;
  detectError: string;
  collision: boolean;
  scalePoints: WorldVec3[];
  scalePointTarget: 0 | 1;
  realDistance: number;
  manualScaleFactor: boolean;
  transformMode: WorldTransformMode;
  onChange: WorldCalibrationChange;
  onStep: (step: WorldCalibrationStep) => void;
  onDetect: () => void;
  onSelectCandidate: (candidate: WorldGroundCandidate) => void;
  onPickScalePoint: (index: 0 | 1) => void;
  onRealDistanceChange: (value: number) => void;
  onManualScaleFactorChange: (value: number) => void;
  onTransformModeChange: (mode: WorldTransformMode) => void;
  onOpenRevision: (revision: number) => void;
  onCopyPath: () => void;
  onSave: () => void;
  onResetScale: () => void;
  dirty: boolean;
  saved: boolean;
  saving: boolean;
  saveError: string;
}
