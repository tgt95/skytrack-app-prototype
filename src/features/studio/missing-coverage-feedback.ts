import { useCallback, useRef } from "react";
import { libraryToastManager } from "@/features/library/library-toast-manager";

const MISSING_COVERAGE_MESSAGE = "Terrain unavailable on this device. Restore the mission’s site data and reopen.";

export function useMissingCoverageFeedback(say: (message: string) => void) {
  const announcedMissionIdsRef = useRef(new Set<string>());
  const pendingToastRef = useRef<string | null>(null);

  const reportMissingCoverage = useCallback(
    (missionId: string) => {
      if (announcedMissionIdsRef.current.has(missionId)) return;
      announcedMissionIdsRef.current.add(missionId);
      pendingToastRef.current = MISSING_COVERAGE_MESSAGE;
      say(MISSING_COVERAGE_MESSAGE);
    },
    [say],
  );

  const deliverPendingToast = useCallback((stillInMission: boolean) => {
    if (stillInMission || !pendingToastRef.current) return;
    const message = pendingToastRef.current;
    pendingToastRef.current = null;
    libraryToastManager.add({ title: message, type: "error" });
  }, []);

  return { reportMissingCoverage, deliverPendingToast };
}
