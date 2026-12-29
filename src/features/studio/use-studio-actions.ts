import { useCallback, type Dispatch, type SetStateAction } from "react";
import {
  missionFromCode,
  missionToCode,
  snapshotOf,
  WORLDS,
  type SceneSelection,
  type SceneTool,
  type StudioMission,
} from "@/domain/mission-model";
import { recomputeGeneratedMission } from "@/domain/mission-generation";
import { seedMission } from "@/domain/mission-data";
import { createBlankMissionWithDefaults } from "./mission-defaults";
import { missionWithWorldHome } from "./world-home-link";
import { saveMissionSnapshot } from "@/features/library/database/store";
import { resolveMissionBlockCameraProfile } from "@/shared/drone-camera";
import type { LibraryEntry } from "@/features/library/library-types";
import type { MissionWorldOption } from "./studio-dialogs";
import type { WorkspaceWorldRecord } from "@/features/library/database/workspace-resources-store";
import type { StudioMissionDocumentAction } from "./mission-document";
import type { PendingMissionPoint } from "./use-drawing-session";
import type { Stage } from "./studio-map-overlays";
import type { SimApi } from "@/features/simulation/simulation";
import type { MissionBasemapStyle } from "@/shared/map-tiles";

function deriveWorld2DLayersForSave(mission: StudioMission) {
  if (mission.worldType !== "2D") return {};
  if (
    mission.terrainLayer?.sourceName === "GEDTM30 v20250611" &&
    /^gedtm30-.+\.tif$/iu.test(mission.terrainLayer.sourceFileName)
  ) {
    return {
      coverageTerrainId: mission.terrainLayer.sourceFileName,
      ...(mission.mapSceneLayer ? { mapSceneLayer: mission.mapSceneLayer } : {}),
    };
  }
  return {
    ...(mission.terrainLayer ? { terrainLayer: mission.terrainLayer } : {}),
    ...(mission.mapSceneLayer ? { mapSceneLayer: mission.mapSceneLayer } : {}),
  };
}

interface UseStudioActionsArgs {
  mission: StudioMission;
  basemapStyle: MissionBasemapStyle;
  libraryEntry: LibraryEntry | null;
  setLibraryEntry: Dispatch<SetStateAction<LibraryEntry | null>>;
  missionWorldOptions: MissionWorldOption[];
  selectableMissionWorlds: WorkspaceWorldRecord[];
  codeLang: "python" | "json";
  jsonDraft: string;
  setCodeDraft: Dispatch<SetStateAction<string>>;
  setCodeLang: Dispatch<SetStateAction<"python" | "json">>;
  setJsonDraft: Dispatch<SetStateAction<string>>;
  setJsonError: Dispatch<SetStateAction<string | null>>;
  setCodeView: Dispatch<SetStateAction<boolean>>;
  setEditOpen: Dispatch<SetStateAction<boolean>>;
  setSelection: Dispatch<SetStateAction<SceneSelection | null>>;
  setStage: Dispatch<SetStateAction<Stage>>;
  setPending: Dispatch<SetStateAction<PendingMissionPoint[]>>;
  setTool: Dispatch<SetStateAction<SceneTool>>;
  setSimSettingsOpen: Dispatch<SetStateAction<boolean>>;
  setSimTab: Dispatch<SetStateAction<string>>;
  dispatchDocument: Dispatch<StudioMissionDocumentAction>;
  commit: (next: StudioMission, label?: string) => void;
  sim: Pick<SimApi, "status" | "reset">;
  say: (message: string) => void;
  pythonSample: string;
}

export function useStudioActions({
  mission,
  basemapStyle,
  libraryEntry,
  setLibraryEntry,
  missionWorldOptions,
  selectableMissionWorlds,
  codeLang,
  jsonDraft,
  setCodeDraft,
  setCodeLang,
  setJsonDraft,
  setJsonError,
  setCodeView,
  setEditOpen,
  setSelection,
  setStage,
  setPending,
  setTool,
  setSimSettingsOpen,
  setSimTab,
  dispatchDocument,
  commit,
  sim,
  say,
  pythonSample,
}: UseStudioActionsArgs) {
  const openCodeView = useCallback(
    (code: boolean) => {
      if (code && codeLang === "json") {
        setJsonDraft(missionToCode(mission));
        setJsonError(null);
      }
      setCodeView(code);
    },
    [codeLang, mission, setCodeView, setJsonDraft, setJsonError],
  );

  const handleCodeLangChange = useCallback(
    (lang: "python" | "json") => {
      setCodeLang(lang);
      if (lang === "json") {
        setJsonDraft(missionToCode(mission));
        setJsonError(null);
        say("Mission JSON mode. Draft refreshed from the current mission.");
      } else {
        say("Python draft mode. Local draft only; visual route unchanged.");
      }
    },
    [mission, say, setCodeLang, setJsonDraft, setJsonError],
  );

  const handleExportJson = useCallback(() => {
    setJsonDraft(missionToCode(mission));
    setJsonError(null);
    say("Mission JSON refreshed from the current mission.");
  }, [mission, say, setJsonDraft, setJsonError]);

  const handleApplyJson = useCallback(() => {
    const { mission: next, error } = missionFromCode(jsonDraft, mission, {
      cameraProfileForArea: (area) => resolveMissionBlockCameraProfile(mission, area.assignedDroneId),
    });
    if (!next || error) {
      setJsonError(error ?? "Mission JSON could not be applied.");
      say(`Mission JSON not applied. ${error ?? "Fix the JSON and try again."}`);
      return;
    }
    setJsonError(null);
    const resolved =
      next.worldType === "2D"
        ? recomputeGeneratedMission(next, next, {
            cameraProfileForArea: (area) => resolveMissionBlockCameraProfile(next, area.assignedDroneId),
          })
        : next;
    commit(resolved, "Mission JSON applied to the visual mission.");
  }, [commit, jsonDraft, mission, say, setJsonError]);

  const saveLocal = useCallback(() => {
    if (!libraryEntry) {
      say("This mission is not linked to a Library record and could not be saved.");
      return;
    }
    const savedMission = { ...mission, id: libraryEntry.missionId };
    const world2DLayers = deriveWorld2DLayersForSave(savedMission);
    const snapshotMission =
      "coverageTerrainId" in world2DLayers ? { ...savedMission, terrainLayer: undefined } : savedMission;
    const stored = saveMissionSnapshot(libraryEntry.missionId, snapshotOf(snapshotMission), {
      name: savedMission.name,
      world: savedMission.world,
      worldType: savedMission.worldType,
      worldId: savedMission.worldId,
      vehicle: savedMission.vehicle,
      droneId: savedMission.droneId,
      basemapStyle,
      world2DLayers,
    });
    if (!stored) {
      say("Mission could not be saved. Check browser storage and try again.");
      return;
    }
    dispatchDocument({ type: "markSaved", saved: savedMission });
    setLibraryEntry({
      ...libraryEntry,
      mission: savedMission.name,
      world: savedMission.world,
      worldType: savedMission.worldType,
      worldId: savedMission.worldId,
      vehicle: savedMission.vehicle,
      droneId: savedMission.droneId,
      basemapStyle,
    });
    say(`Saved ${savedMission.name} in this browser.`);
  }, [basemapStyle, dispatchDocument, libraryEntry, mission, say, setLibraryEntry]);

  const resetToSeed = useCallback(() => {
    const seed = seedMission();
    commit(
      recomputeGeneratedMission(seed, seed, {
        cameraProfileForArea: (area) => resolveMissionBlockCameraProfile(seed, area.assignedDroneId),
      }),
      "Seed mission restored: Building Facade Inspection.",
    );
    sim.reset();
    setStage("design");
    setPending([]);
    setTool("select");
    setSimSettingsOpen(false);
    setCodeView(false);
    setCodeDraft(pythonSample);
    setJsonError(null);
  }, [
    commit,
    pythonSample,
    setCodeDraft,
    setCodeView,
    setJsonError,
    setPending,
    setSimSettingsOpen,
    setStage,
    setTool,
    sim,
  ]);

  const newMission = useCallback(() => {
    const abortedPreviousRun = sim.status === "running" || sim.status === "paused";
    const fresh = createBlankMissionWithDefaults();
    dispatchDocument({ type: "commit", next: fresh });
    setSelection(null);
    sim.reset();
    say(
      abortedPreviousRun
        ? "New empty mission. Simulation aborted — design changed. Add mission logic to unlock Simulation."
        : "New empty mission. Add mission logic to unlock Simulation.",
    );
    setStage("design");
    setCodeView(false);
    setCodeDraft(pythonSample);
    setJsonError(null);
    setPending([]);
    setTool("select");
    setSimSettingsOpen(false);
    setSimTab("details");
  }, [
    dispatchDocument,
    pythonSample,
    say,
    setCodeDraft,
    setCodeView,
    setJsonError,
    setPending,
    setSelection,
    setSimSettingsOpen,
    setSimTab,
    setStage,
    setTool,
    sim,
  ]);

  const openEdit = useCallback(() => setEditOpen(true), [setEditOpen]);
  const saveEdit = useCallback(
    (draft: {
      name: string;
      worldType: "2D" | "3D";
      world: string;
      worldId: string;
      vehicle: string;
      droneId: string;
    }) => {
      const selectedWorld = missionWorldOptions.find((world) => world.id === draft.worldId);
      const nextWorldId =
        draft.worldType === "2D"
          ? undefined
          : selectedWorld?.status === "Legacy"
            ? mission.worldId === selectedWorld.id
              ? mission.worldId
              : undefined
            : selectedWorld?.id;
      const updatedMission = {
        ...mission,
        name: draft.name || mission.name,
        worldType: draft.worldType,
        world: draft.worldType === "2D" ? WORLDS[0] : (selectedWorld?.name ?? draft.world),
        worldId: nextWorldId,
        worldHome:
          draft.worldType === "2D" || nextWorldId !== mission.worldId || draft.worldType !== (mission.worldType ?? "3D")
            ? undefined
            : mission.worldHome,
        vehicle: draft.vehicle,
        ...(draft.droneId ? { droneId: draft.droneId } : { droneId: undefined }),
      };
      const droneChanged = updatedMission.droneId !== mission.droneId || updatedMission.vehicle !== mission.vehicle;
      const syncWorldHome =
        draft.worldType !== "2D" &&
        nextWorldId !== undefined &&
        (nextWorldId !== mission.worldId || draft.worldType !== (mission.worldType ?? "3D"));
      const worldRecord = syncWorldHome ? selectableMissionWorlds.find((world) => world.id === nextWorldId) : undefined;
      const finishSave = (next: StudioMission) => {
        const nextMission =
          draft.worldType !== (mission.worldType ?? "3D") ||
          (updatedMission.worldType === "2D" && droneChanged && updatedMission.areas.length > 0)
            ? recomputeGeneratedMission(next, mission, {
                cameraProfileForArea: (area) => resolveMissionBlockCameraProfile(updatedMission, area.assignedDroneId),
              })
            : next;
        commit(nextMission, "Mission properties saved locally.");
      };
      if (worldRecord) {
        void missionWithWorldHome(updatedMission, worldRecord)
          .then(finishSave)
          .catch(() => {
            say("World changed, but its Take off point could not be read. Mission Home stayed in place.");
            finishSave(updatedMission);
          });
      } else {
        finishSave(updatedMission);
      }
    },
    [commit, mission, missionWorldOptions, say, selectableMissionWorlds],
  );

  return {
    openCodeView,
    handleCodeLangChange,
    handleExportJson,
    handleApplyJson,
    saveLocal,
    resetToSeed,
    newMission,
    openEdit,
    saveEdit,
  };
}
