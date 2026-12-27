import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import type { SurfaceRay, SurfaceRayResult } from "@/domain/mission-model";
import type { PendingMissionPoint } from "./use-drawing-session";

export function createNoLandingSurfacePickHandler({
  isReady,
  sessionRef,
  identityKey,
  currentIdentityKey,
  currentTool,
  queryRay,
  setPending,
  onUnavailable,
  onMiss,
}: {
  isReady: () => boolean;
  sessionRef: MutableRefObject<number>;
  identityKey: () => string;
  currentIdentityKey: () => string;
  currentTool: () => string;
  queryRay: (ray: SurfaceRay) => Promise<SurfaceRayResult>;
  setPending: Dispatch<SetStateAction<PendingMissionPoint[]>>;
  onUnavailable?: () => void;
  onMiss?: () => void;
}): (ray: SurfaceRay) => void {
  return (ray) => {
    if (!isReady()) {
      onUnavailable?.();
      return;
    }
    const session = sessionRef.current;
    const identity = identityKey();
    void queryRay(ray).then((result) => {
      if (session !== sessionRef.current || identity !== currentIdentityKey() || currentTool() !== "noLanding") return;
      if (!result.ok || !result.hit) return void onMiss?.();
      const { x, y, z } = result.hit.position;
      setPending((prev) => [...prev, { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, z }]);
    });
  };
}
