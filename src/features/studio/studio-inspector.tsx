import type { ComponentProps } from "react";
import DesignPanel, { ZoneDraftPanel } from "@/features/design/design-panel";
import RouteDraftPanel from "@/features/design/drawing/route-draft-panel";
import { AIModelPickerPanel } from "@/features/design/panels/ai-model-picker-panel";
import SimulationPanel from "@/features/simulation/simulation-panel";

type DraftPanelProps = ComponentProps<typeof RouteDraftPanel>;
type ZonePanelProps = ComponentProps<typeof ZoneDraftPanel>;
type DesignInspectorProps = ComponentProps<typeof DesignPanel>;
type SimulationInspectorProps = ComponentProps<typeof SimulationPanel>;

export function getMissionInspectorExtraPanelWidth(): number {
  const body = document.querySelector<HTMLElement>('[data-testid="ms-body"]');
  const rail = document.querySelector<HTMLElement>('aside[aria-label="Mission navigation and tools"]');
  const availableWidth =
    (body?.clientWidth ?? document.documentElement.clientWidth ?? window.innerWidth) -
    (rail?.getBoundingClientRect().width ?? 56) -
    600;
  return Math.min(400, Math.max(0, availableWidth - 320));
}

export interface StudioInspectorProps {
  visible: boolean;
  stageIsDesign: boolean;
  codeView: boolean;
  routeDraftActive: boolean;
  zoneDraftActive: boolean;
  routeDraft: DraftPanelProps;
  zoneDraft: ZonePanelProps;
  design: DesignInspectorProps;
  simulation: SimulationInspectorProps;
  inspectorWidth: number | null;
}

export default function StudioInspector({
  visible,
  stageIsDesign,
  codeView,
  routeDraftActive,
  zoneDraftActive,
  routeDraft,
  zoneDraft,
  design,
  simulation,
  inspectorWidth,
}: StudioInspectorProps) {
  const compactViewport = window.matchMedia("(max-width: 61.25rem)").matches;
  const modelPickerVisible =
    stageIsDesign && !design.code.previewView && !routeDraftActive && !zoneDraftActive && design.aiModels.aiModelsOpen;
  const extraPanelWidth = modelPickerVisible ? getMissionInspectorExtraPanelWidth() : 0;
  const defaultInspectorWidth =
    !compactViewport && stageIsDesign && codeView && !routeDraftActive
      ? window.innerWidth <= 1180
        ? Math.min(window.innerWidth * 0.45, 620)
        : Math.min(720, Math.max(460, window.innerWidth * 0.38))
      : 400;
  const widthLimit = !compactViewport && stageIsDesign && codeView && !routeDraftActive ? 1440 : 640;
  const currentInspectorWidth = Math.max(320, Math.min(widthLimit, inspectorWidth ?? defaultInspectorWidth));
  const aiModelPanelWidth = extraPanelWidth;

  if (!visible) return null;

  return (
    <div className="relative z-20 flex h-full min-h-0 min-w-0 flex-1">
      {modelPickerVisible ? (
        <AIModelPickerPanel
          panelWidth={aiModelPanelWidth}
          models={design.aiModels.aiModels}
          selectedModelIds={design.aiModels.selectedAIModelIds}
          onSelectedModelIdsChange={design.aiModels.onSelectedAIModelIdsChange}
          onImport={design.aiModels.onImportAIModel}
          onClose={() => design.aiModels.onAIModelsOpenChange(false)}
          onAnnounce={design.handlers.onAnnounce}
        />
      ) : null}
      <div
        className={`ms-inspector-wrap${stageIsDesign && codeView && !routeDraftActive ? " is-code-view" : ""} relative min-h-0 min-w-0 flex-1 bg-card ${stageIsDesign && codeView && !routeDraftActive ? "overflow-hidden" : modelPickerVisible ? "overflow-x-hidden overflow-y-auto" : "overflow-visible"} [@media_(max-width:_61.25rem)]:h-auto`}
        style={{ flexBasis: `${currentInspectorWidth}px` }}
        aria-label="Inspector content"
      >
        {routeDraftActive ? (
          <RouteDraftPanel {...routeDraft} />
        ) : zoneDraftActive ? (
          <ZoneDraftPanel {...zoneDraft} />
        ) : stageIsDesign ? (
          <DesignPanel {...design} />
        ) : (
          <SimulationPanel {...simulation} />
        )}
      </div>
    </div>
  );
}
