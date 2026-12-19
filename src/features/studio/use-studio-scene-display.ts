import { useState } from "react";
import type { MissionBasemapStyle } from "@/features/scene/basemaps";
import type { SceneReadiness } from "@/features/scene/mission-scene";

export function useStudioSceneDisplay() {
  const [sensorPreviewOn, setSensorPreviewOn] = useState(true);
  const [sceneReadiness, setSceneReadiness] = useState<SceneReadiness>("loading");
  const [basemapStyle, setBasemapStyle] = useState<MissionBasemapStyle>(() =>
    typeof document !== "undefined" && document.documentElement.classList.contains("dark") ? "dark" : "light",
  );
  const [showPhotoMarkers, setShowPhotoMarkers] = useState(true);
  const [showCameraFootprint, setShowCameraFootprint] = useState(false);
  const [showWindVisualization, setShowWindVisualization] = useState(true);
  const [footprintOpacity, setFootprintOpacity] = useState(2);

  return {
    sensorPreviewOn,
    setSensorPreviewOn,
    sceneReadiness,
    setSceneReadiness,
    basemapStyle,
    setBasemapStyle,
    showPhotoMarkers,
    setShowPhotoMarkers,
    showCameraFootprint,
    setShowCameraFootprint,
    showWindVisualization,
    setShowWindVisualization,
    footprintOpacity,
    setFootprintOpacity,
  };
}
