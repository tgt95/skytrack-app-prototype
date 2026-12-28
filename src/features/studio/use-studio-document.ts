import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from "react";
import {
  missionFromSnapshot,
  normalizeMissionAIWorkflows,
  snapshotOf,
  type SceneSelection,
  type StudioMission,
} from "@/domain/mission-model";
import {
  emptyStudioMissionDocument,
  isMissionDocumentDirty,
  studioMissionReducer,
  type StudioMissionDocumentAction,
} from "./mission-document";
import type { SimApi } from "@/features/simulation/simulation";
import { resolveMissionBlockCameraProfile } from "@/shared/drone-camera";

export function useStudioDocumentState() {
  const [doc, dispatchDocument] = useReducer(studioMissionReducer, undefined, emptyStudioMissionDocument);
  const { mission, past, future } = doc;
  const missionRef = useRef(mission);
  missionRef.current = mission;
  const dirty = useMemo(() => isMissionDocumentDirty(doc), [doc]);

  useEffect(() => {
    dispatchDocument({ type: "initSavedSnapshot" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { doc, mission, past, future, missionRef, dispatchDocument, dirty };
}

export type StudioDocumentModel = ReturnType<typeof useStudioDocumentState>;

interface UseMissionHistoryActionsArgs {
  mission: StudioMission;
  missionRef: MutableRefObject<StudioMission>;
  past: string[];
  future: string[];
  dispatchDocument: Dispatch<StudioMissionDocumentAction>;
  setSelection: Dispatch<SetStateAction<SceneSelection | null>>;
  sim: Pick<SimApi, "status" | "abort">;
  say: (message: string) => void;
}

export function useMissionHistoryActions({
  mission,
  missionRef,
  past,
  future,
  dispatchDocument,
  setSelection,
  sim,
  say,
}: UseMissionHistoryActionsArgs) {
  const commit = useCallback(
    (next: StudioMission, label?: string) => {
      const normalizedNext = normalizeMissionAIWorkflows(next);
      if (snapshotOf(missionRef.current) === snapshotOf(normalizedNext)) return;
      missionRef.current = normalizedNext;
      dispatchDocument({ type: "commit", next: normalizedNext });
      setSelection(null);
      if (sim.status === "running" || sim.status === "paused") {
        sim.abort();
        say(`${label ?? "Design updated."} Simulation aborted — design changed.`);
      } else if (label) {
        say(label);
      }
    },
    [dispatchDocument, missionRef, say, setSelection, sim],
  );

  const undo = useCallback(() => {
    if (past.length === 0) return;
    let restored: StudioMission | null = null;
    const snapshot = past[past.length - 1];
    try {
      if (snapshot !== undefined)
        restored = missionFromSnapshot(snapshot, {
          cameraProfileForArea: (area, restoredMission) =>
            resolveMissionBlockCameraProfile(restoredMission, area.assignedDroneId),
        });
    } catch {
      /* keep current */
    }
    dispatchDocument({ type: "undo", ...(restored ? { restored } : {}) });
    const resurrected = restored
      ? restored.waypoints.filter(
          (waypoint) =>
            !waypoint.generatedByArea &&
            !waypoint.generatedByAvoid &&
            !mission.waypoints.some((current) => current.id === waypoint.id),
        )
      : [];
    const resurrectedWaypoint = resurrected[0];
    if (resurrected.length === 1 && resurrectedWaypoint) setSelection({ kind: "waypoint", id: resurrectedWaypoint.id });
    else setSelection(null);
    say("Undone.");
  }, [dispatchDocument, mission, past, say, setSelection]);

  const redo = useCallback(() => {
    const next = future[0];
    if (!next) return;
    let restored: StudioMission | null = null;
    try {
      restored = missionFromSnapshot(next, {
        cameraProfileForArea: (area, restoredMission) =>
          resolveMissionBlockCameraProfile(restoredMission, area.assignedDroneId),
      });
    } catch {
      /* keep current */
    }
    dispatchDocument({ type: "redo", ...(restored ? { restored } : {}) });
    setSelection(null);
    say("Redone.");
  }, [dispatchDocument, future, say, setSelection]);

  return { commit, undo, redo };
}
