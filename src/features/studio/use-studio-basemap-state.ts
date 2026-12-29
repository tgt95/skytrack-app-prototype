import { useRef } from "react";
import type { MissionBasemapStyle } from "@/shared/map-tiles";

export function resolveInitialMissionBasemapStyle(
  savedBasemapStyle: MissionBasemapStyle | undefined,
  hasMapSceneLayer: boolean,
  isDarkTheme = typeof document !== "undefined" && document.documentElement.classList.contains("dark"),
): MissionBasemapStyle {
  if (savedBasemapStyle) return savedBasemapStyle;
  if (hasMapSceneLayer) return "basic";
  return isDarkTheme ? "dark" : "light";
}

interface UseStudioBasemapStateArgs {
  missionId: string | undefined;
  hasSavedMission: boolean;
  savedBasemapStyle: MissionBasemapStyle | undefined;
  basemapStyle: MissionBasemapStyle;
}

/** Tracks whether the active mission's basemap differs from its opened/saved baseline.
 *  UI theme changes never override saved or in-session basemap choices. */
export function useStudioBasemapState({
  missionId,
  hasSavedMission,
  savedBasemapStyle,
  basemapStyle,
}: UseStudioBasemapStateArgs) {
  const baselineRef = useRef<{
    missionId: string | undefined;
    saved: MissionBasemapStyle | undefined;
    style: MissionBasemapStyle;
  } | null>(null);

  if (
    !baselineRef.current ||
    baselineRef.current.missionId !== missionId ||
    baselineRef.current.saved !== savedBasemapStyle
  ) {
    baselineRef.current = {
      missionId,
      saved: savedBasemapStyle,
      style: savedBasemapStyle ?? basemapStyle,
    };
  }

  return hasSavedMission && basemapStyle !== (savedBasemapStyle ?? baselineRef.current.style);
}
