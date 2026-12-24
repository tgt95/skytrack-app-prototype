import { useEffect, useState, type RefObject } from "react";
import type { CameraViewBasis, CameraViewSource } from "@/shared/camera-view-basis";
import { DEFAULT_WIND_CAMERA } from "./wind-direction-preview-geometry";

export function useWindPreviewCamera(sceneRef: RefObject<CameraViewSource | null>) {
  const [camera, setCamera] = useState<CameraViewBasis>(DEFAULT_WIND_CAMERA);
  useEffect(() => {
    const source = sceneRef.current;
    if (!source) return;
    const sync = () => {
      const next = source.getCameraViewBasis();
      if (!next || ![...next.right, ...next.up, ...next.toward].every(Number.isFinite)) return;
      setCamera((previous) => {
        const unchanged = (["right", "up", "toward"] as const).every((axis) =>
          previous[axis].every((value, index) => Math.abs(value - (next[axis][index] ?? value)) < 1e-7),
        );
        return unchanged ? previous : next;
      });
    };
    const unsubscribe = source.subscribeCameraViewChanged(sync);
    sync();
    return unsubscribe;
  }, [sceneRef]);
  return camera;
}
