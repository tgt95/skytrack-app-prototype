import type { MissionDesignPreferences } from "@/shared/mission-design-preferences";

/**
 * Compute Cesium viewer.resolutionScale with useBrowserRecommendedResolution = false,
 * capping the effective pixel ratio at 2× (matching the Three.js World Editor).
 */
export function mapRenderResolutionScale(
  quality: MissionDesignPreferences["mapRenderQuality"],
  devicePixelRatio = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1,
): number {
  const dpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  const dprCapScale = dpr > 2 ? 2 / dpr : 1;
  switch (quality) {
    case "performance":
      return 0.5 * dprCapScale;
    case "high":
      return 1 * dprCapScale;
    case "balanced":
    default:
      return 0.75 * dprCapScale;
  }
}
