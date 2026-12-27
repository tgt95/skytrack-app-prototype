import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from "react";
import type { SceneSelection } from "@/domain/mission-model";
import type { AppTab } from "./studio-left-rail";
import type { Stage } from "./studio-map-overlays";
import { parseMissionViewSearch } from "./mission-view-url";

type PanelViewSetters = {
  setCodeView: Dispatch<SetStateAction<boolean>>;
  setPreviewView: Dispatch<SetStateAction<boolean>>;
};

export function useStudioChromeState(
  initialViewState: ReturnType<typeof parseMissionViewSearch>,
  { setCodeView, setPreviewView }: PanelViewSetters,
) {
  const [stage, setStage] = useState<Stage>(initialViewState.stage);
  const [appTab, setAppTab] = useState<AppTab>(initialViewState.appTab);
  const [appTabsOrientation, setAppTabsOrientation] = useState<"horizontal" | "vertical">(() =>
    window.matchMedia("(max-width: 980px)").matches ? "horizontal" : "vertical",
  );
  useEffect(() => {
    const compactViewport = window.matchMedia("(max-width: 980px)");
    const syncOrientation = () => setAppTabsOrientation(compactViewport.matches ? "horizontal" : "vertical");
    syncOrientation();
    compactViewport.addEventListener("change", syncOrientation);
    return () => compactViewport.removeEventListener("change", syncOrientation);
  }, []);

  const [selection, setSelection] = useState<SceneSelection | null>(null);
  const [announce, setAnnounceState] = useState("Mission Studio ready. New empty mission.");
  const [announceSeq, setAnnounceSeq] = useState(0);
  const setAnnounce = useCallback((next: string) => {
    setAnnounceState(next);
    setAnnounceSeq((prev) => prev + 1);
  }, []);
  const say = setAnnounce;
  const [detailEditActive, setDetailEditActive] = useState(false);
  useEffect(() => {
    const restoreMissionView = () => {
      const viewState = parseMissionViewSearch(window.location.search);
      setAppTab(viewState.appTab);
      setStage(viewState.stage);
      setCodeView(viewState.panelView === "code");
      setPreviewView(viewState.panelView === "preview");
    };
    window.addEventListener("popstate", restoreMissionView);
    return () => window.removeEventListener("popstate", restoreMissionView);
  }, [setCodeView, setPreviewView]);
  const [rightOpen, setRightOpen] = useState(true);
  const [inspectorWidth, setInspectorWidth] = useState<number | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [worldPickerOpen, setWorldPickerOpen] = useState(false);

  return {
    stage,
    setStage,
    appTab,
    setAppTab,
    appTabsOrientation,
    selection,
    setSelection,
    announce,
    announceSeq,
    setAnnounce,
    say,
    detailEditActive,
    setDetailEditActive,
    rightOpen,
    setRightOpen,
    inspectorWidth,
    setInspectorWidth,
    editOpen,
    setEditOpen,
    shortcutsOpen,
    setShortcutsOpen,
    worldPickerOpen,
    setWorldPickerOpen,
  };
}
