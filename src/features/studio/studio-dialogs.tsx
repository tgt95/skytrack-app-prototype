import { memo, useEffect, useState } from "react";
import { WORLDS, type StudioMission } from "@/domain/mission-model";
import type { WorkspaceWorldRecord } from "@/features/library/database/workspace-resources-store";
import type { WorkspaceDroneProfile } from "@/features/library/database/drone-store";
import type { WorkspaceMapDatasetRecord } from "@/features/library/database/workspace-resources-store";
import type { MapDataImportHandler } from "@/features/library/create-wizard/world-2d-panel";
import type { ApplyWorldSelectionOptions } from "./use-mission-commands";
import { EditMissionDialog } from "./edit-mission-dialog";
import { MissionWorldPickerDialog } from "./mission-world-picker-dialog";
import { ShortcutsDialog } from "./shortcuts-dialog";

export type MissionWorldOption = Omit<WorkspaceWorldRecord, "status"> & {
  status: WorkspaceWorldRecord["status"] | "Legacy";
};

interface EditMissionDraft {
  name: string;
  worldType: "2D" | "3D";
  world: string;
  worldId: string;
  vehicle: string;
  droneId: string;
}

interface StudioDialogsProps {
  mission: StudioMission;
  simActive: boolean;
  restoreDialogFocus: () => HTMLElement | null;
  worldOptions: MissionWorldOption[];
  droneProfiles: WorkspaceDroneProfile[];
  worldPickerOpen: boolean;
  onWorldPickerOpenChange: (open: boolean) => void;
  editOpen: boolean;
  onEditOpenChange: (open: boolean) => void;
  shortcutsOpen: boolean;
  onShortcutsOpenChange: (open: boolean) => void;
  onSelectWorld: (worldId: string) => void;
  onSelectWorldType: (worldType: "2D" | "3D") => void;
  onApplyWorldSelection?: (options: ApplyWorldSelectionOptions) => void;
  onImportWorld: (file: File) => Promise<void>;
  mapDatasets: WorkspaceMapDatasetRecord[];
  onImportMapData: MapDataImportHandler;
  onAnnounce: (message: string) => void;
  onSaveEdit: (draft: EditMissionDraft) => void;
}

function StudioDialogs({
  mission,
  simActive,
  restoreDialogFocus,
  worldOptions,
  droneProfiles,
  worldPickerOpen,
  onWorldPickerOpenChange,
  editOpen,
  onEditOpenChange,
  shortcutsOpen,
  onShortcutsOpenChange,
  onSelectWorld,
  onSelectWorldType,
  onApplyWorldSelection,
  onImportWorld,
  mapDatasets,
  onImportMapData,
  onAnnounce,
  onSaveEdit,
}: StudioDialogsProps) {
  const [editName, setEditName] = useState(mission.name);
  const [editWorldType, setEditWorldType] = useState<"2D" | "3D">(mission.worldType ?? "3D");
  const [editWorld, setEditWorld] = useState(mission.world);
  const [editWorldId, setEditWorldId] = useState("");
  const [editVehicle, setEditVehicle] = useState(mission.vehicle);
  const [editDroneId, setEditDroneId] = useState(mission.droneId ?? "");

  useEffect(() => {
    if (!editOpen) return;
    const selectedWorld =
      worldOptions.find((world) => world.id === mission.worldId) ??
      worldOptions.find((world) => world.name === mission.world);
    setEditName(mission.name);
    setEditWorldType(mission.worldType ?? "3D");
    setEditWorld(mission.world);
    setEditWorldId(selectedWorld?.id ?? "");
    setEditVehicle(mission.vehicle);
    setEditDroneId(mission.droneId ?? droneProfiles.find((profile) => profile.name === mission.vehicle)?.id ?? "");
  }, [droneProfiles, editOpen, mission, worldOptions]);

  const selectedDrone =
    droneProfiles.find((profile) => profile.id === editDroneId) ??
    droneProfiles.find((profile) => profile.name === editVehicle);
  const editDroneValue = selectedDrone?.id ?? `legacy:${editVehicle}`;
  const editDroneChoices = [
    ...droneProfiles.map((profile) => ({
      value: profile.id,
      label: profile.name,
    })),
    ...(!selectedDrone && editVehicle ? [{ value: editDroneValue, label: `${editVehicle} (legacy)` }] : []),
  ];
  const selectOptions = worldOptions.map((world) => ({
    value: world.id,
    label: world.name,
  }));

  const saveEdit = () => {
    onSaveEdit({
      name: editName,
      worldType: editWorldType,
      world: editWorld,
      worldId: editWorldId,
      vehicle: editVehicle,
      droneId: editDroneId,
    });
    onEditOpenChange(false);
  };

  const handleEditWorldTypeChange = (worldType: "2D" | "3D") => {
    setEditWorldType(worldType);
    if (worldType === "2D") {
      setEditWorld(WORLDS[0]);
      setEditWorldId("");
      return;
    }
    const firstSelectableWorld = worldOptions.find((world) => world.status !== "Legacy");
    if (firstSelectableWorld) {
      setEditWorld(firstSelectableWorld.name);
      setEditWorldId(firstSelectableWorld.id);
    }
  };

  const handleEditWorldChange = (value: unknown) => {
    const id = String(value);
    setEditWorldId(id);
    const selected = worldOptions.find((world) => world.id === id);
    if (selected) setEditWorld(selected.name);
  };

  const handleEditDroneChange = (value: unknown) => {
    const profile = droneProfiles.find((item) => item.id === String(value));
    if (profile) {
      setEditDroneId(profile.id);
      setEditVehicle(profile.name);
    }
  };

  return (
    <>
      <MissionWorldPickerDialog
        mission={mission}
        simActive={simActive}
        restoreDialogFocus={restoreDialogFocus}
        worldOptions={worldOptions}
        selectOptions={selectOptions}
        worldPickerOpen={worldPickerOpen}
        onWorldPickerOpenChange={onWorldPickerOpenChange}
        onSelectWorld={onSelectWorld}
        onSelectWorldType={onSelectWorldType}
        onApplyWorldSelection={onApplyWorldSelection}
        onImportWorld={onImportWorld}
        mapDatasets={mapDatasets}
        onImportMapData={onImportMapData}
        onAnnounce={onAnnounce}
      />
      <EditMissionDialog
        restoreDialogFocus={restoreDialogFocus}
        editOpen={editOpen}
        onEditOpenChange={onEditOpenChange}
        editName={editName}
        editWorldType={editWorldType}
        editWorldId={editWorldId}
        editDroneValue={editDroneValue}
        worldOptions={worldOptions}
        selectOptions={selectOptions}
        editDroneChoices={editDroneChoices}
        onNameChange={setEditName}
        onWorldTypeChange={handleEditWorldTypeChange}
        onWorldChange={handleEditWorldChange}
        onDroneChange={handleEditDroneChange}
        onSave={saveEdit}
      />
      <ShortcutsDialog
        restoreDialogFocus={restoreDialogFocus}
        shortcutsOpen={shortcutsOpen}
        onShortcutsOpenChange={onShortcutsOpenChange}
      />
    </>
  );
}

export default memo(StudioDialogs);
