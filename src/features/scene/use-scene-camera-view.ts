import { useEffect, useRef, useState, type RefObject } from "react";
import type { Viewer } from "cesium";
import { DEFAULT_3D_CAMERA_HEADING_RAD, DEFAULT_3D_CAMERA_PITCH_RAD } from "@/shared/scene-camera";

/** One orientation channel for the map cube and subscribed inspector previews. */
export function useSceneCameraView(worldType: string | undefined, status: string, viewerRef: RefObject<Viewer | null>) {
  const [orientation, setOrientation] = useState({
    heading: worldType === "2D" ? 0.6 : DEFAULT_3D_CAMERA_HEADING_RAD,
    pitch: worldType === "2D" ? -0.62 : DEFAULT_3D_CAMERA_PITCH_RAD,
  });
  const listenersRef = useRef(new Set<() => void>());
  useEffect(() => {
    for (const listener of listenersRef.current) listener();
  }, [orientation, status]);
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || viewer.isDestroyed()) return;
    return viewer.camera.changed.addEventListener(() => {
      for (const listener of listenersRef.current) listener();
    });
  }, [status, viewerRef]);
  return [orientation, setOrientation, listenersRef] as const;
}
