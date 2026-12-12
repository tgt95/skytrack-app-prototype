import { useState } from "react";
import { PYTHON_SAMPLE } from "@/features/design/panels/python-editor";
import type { SimSettings } from "@/features/simulation/simulation";
import { DEFAULT_SIM_SETTINGS } from "@/features/simulation/simulation";

type InitialPanelView = {
  codeView: boolean;
  previewView: boolean;
};

export function useStudioPanelState(initialPanelView: InitialPanelView) {
  const [codeView, setCodeView] = useState(initialPanelView.codeView);
  const [previewView, setPreviewView] = useState(initialPanelView.previewView);
  const [codeDraft, setCodeDraft] = useState(PYTHON_SAMPLE);
  const [codeLang, setCodeLang] = useState<"python" | "json">("python");
  const [jsonDraft, setJsonDraft] = useState("");
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [aiModelsOpen, setAIModelsOpen] = useState(false);
  const [selectedAIModelIds, setSelectedAIModelIds] = useState<string[]>([]);
  const [simTab, setSimTab] = useState("details");
  const [settings, setSettings] = useState<SimSettings>(() => ({
    ...DEFAULT_SIM_SETTINGS,
    reducedMotion:
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  }));
  const [simSettingsOpen, setSimSettingsOpen] = useState(true);

  return {
    codeView,
    setCodeView,
    previewView,
    setPreviewView,
    codeDraft,
    setCodeDraft,
    codeLang,
    setCodeLang,
    jsonDraft,
    setJsonDraft,
    jsonError,
    setJsonError,
    aiModelsOpen,
    setAIModelsOpen,
    selectedAIModelIds,
    setSelectedAIModelIds,
    simTab,
    setSimTab,
    settings,
    setSettings,
    simSettingsOpen,
    setSimSettingsOpen,
  };
}
