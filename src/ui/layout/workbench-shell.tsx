import { useLayoutEffect, useRef, useSyncExternalStore, type ComponentProps, type ReactNode, type Ref } from "react";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "skytrack-ui/resizable";
import { railWidthProps } from "./workbench-chrome";

const WORKBENCH_NARROW_QUERY = "(max-width: 61.25rem)";

type InspectorPanelHandle =
  NonNullable<ComponentProps<typeof ResizablePanel>["panelRef"]> extends Ref<infer Handle> ? Handle : never;

function subscribeToNarrowViewport(onChange: () => void) {
  const media = window.matchMedia(WORKBENCH_NARROW_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function isNarrowViewport() {
  return window.matchMedia(WORKBENCH_NARROW_QUERY).matches;
}

export interface WorkbenchShellProps {
  topNavigation: ReactNode;
  leftRail?: ReactNode;
  leftRailWidth?: number | string;
  viewportToolbar?: ReactNode;
  viewport: ReactNode;
  inspector?: ReactNode;
  statusBar: ReactNode;
  inspectorOpen: boolean;
  inspectorResizable?: boolean;
  inspectorWidth: number;
  onInspectorWidthChange: (width: number) => void;
  inspectorWidthLimits?: { min: number; max: number };
  inspectorAriaLabel?: string;
  className?: string;
}

export interface WorkbenchInspectorFrameProps {
  header: ReactNode;
  body: ReactNode;
  footer?: ReactNode;
  bodyClassName?: string;
  className?: string;
}

export function WorkbenchInspectorFrame({
  header,
  body,
  footer,
  bodyClassName,
  className,
}: WorkbenchInspectorFrameProps) {
  return (
    <section className={["flex h-full min-h-0 flex-col overflow-hidden", className ?? ""].filter(Boolean).join(" ")}>
      <div className="shrink-0">{header}</div>
      <div className={["min-h-0 flex-1", bodyClassName ?? "overflow-y-auto"].join(" ")}>{body}</div>
      {footer != null ? <div className="shrink-0">{footer}</div> : null}
    </section>
  );
}

export function WorkbenchShell({
  topNavigation,
  leftRail,
  leftRailWidth,
  viewportToolbar,
  viewport,
  inspector,
  statusBar,
  inspectorOpen,
  inspectorResizable = true,
  inspectorWidth,
  onInspectorWidthChange,
  inspectorWidthLimits = { min: 320, max: 640 },
  inspectorAriaLabel = "Inspector",
  className,
}: WorkbenchShellProps) {
  const limits = inspectorWidthLimits;
  const width = Math.max(limits.min, Math.min(limits.max, inspectorWidth));
  const narrowViewport = useSyncExternalStore(subscribeToNarrowViewport, isNarrowViewport, () => false);
  const inspectorPanelRef = useRef<InspectorPanelHandle>(null);
  const initialInspectorWidth = useRef(width);
  const appliedWidth = useRef(width);
  const previousNarrowViewport = useRef(narrowViewport);

  useLayoutEffect(() => {
    if (!inspectorOpen) initialInspectorWidth.current = width;
  }, [inspectorOpen, width]);

  useLayoutEffect(() => {
    const orientationChanged = previousNarrowViewport.current !== narrowViewport;
    previousNarrowViewport.current = narrowViewport;
    if (narrowViewport) return;
    if (!orientationChanged && Math.abs(width - appliedWidth.current) < 1) return;
    inspectorPanelRef.current?.resize(`${width}px`);
    appliedWidth.current = width;
  }, [narrowViewport, width]);

  return (
    <div
      className={["flex h-full min-h-0 w-full flex-col overflow-hidden", className ?? ""].filter(Boolean).join(" ")}
      data-testid="workbench-shell"
    >
      <div
        className="h-14 min-h-14 shrink-0 overflow-hidden [@media_(max-width:_61.25rem)]:h-auto [@media_(max-width:_61.25rem)]:overflow-visible"
        data-testid="workbench-top"
      >
        {topNavigation}
      </div>
      <div
        className="flex min-h-0 flex-1 overflow-hidden [@media_(max-width:_61.25rem)]:flex-col [@media_(max-width:_61.25rem)]:overflow-visible"
        data-testid="workbench-body"
      >
        {leftRail != null ? (
          <div
            className={[
              "h-full shrink-0 overflow-hidden [@media_(max-width:_61.25rem)]:h-auto [@media_(max-width:_61.25rem)]:w-full [@media_(max-width:_61.25rem)]:min-w-0 [@media_(max-width:_61.25rem)]:shrink-0",
              railWidthProps(leftRailWidth, "--workbench-shell-rail-width").widthClass,
            ].join(" ")}
            style={railWidthProps(leftRailWidth, "--workbench-shell-rail-width").widthStyle}
            data-testid="workbench-rail"
          >
            {leftRail}
          </div>
        ) : null}
        {inspector && inspectorOpen ? (
          <ResizablePanelGroup
            orientation={narrowViewport ? "vertical" : "horizontal"}
            className="min-h-0 min-w-0 flex-1 overflow-hidden"
            style={{ height: "100%", width: "100%" }}
            data-testid="workbench-pane-group"
          >
            <ResizablePanel
              id="workbench-viewport-panel"
              aria-label="Workbench canvas"
              defaultSize={narrowViewport ? "60%" : undefined}
              minSize={narrowViewport ? "40%" : "320px"}
              className="relative min-h-0 min-w-0 overflow-hidden"
            >
              <div
                className="relative flex h-full min-h-0 min-w-0 flex-col overflow-hidden"
                data-testid="workbench-viewport"
              >
                {viewportToolbar != null ? (
                  <div className="pointer-events-none absolute inset-x-0 top-0 z-20 [&>*]:pointer-events-auto">
                    {viewportToolbar}
                  </div>
                ) : null}
                <div className="min-h-0 min-w-0 flex-1 overflow-hidden">{viewport}</div>
              </div>
            </ResizablePanel>
            <ResizableHandle
              aria-label="Resize inspector panel"
              data-testid="workbench-inspector-resize"
              disabled={narrowViewport || !inspectorResizable}
              withHandle
              className={narrowViewport ? "hidden" : !inspectorResizable ? "invisible pointer-events-none" : ""}
            />
            <ResizablePanel
              id="workbench-inspector-panel"
              aria-label={inspectorAriaLabel}
              panelRef={inspectorPanelRef}
              defaultSize={`${initialInspectorWidth.current}px`}
              minSize={narrowViewport ? "280px" : `${limits.min}px`}
              maxSize={narrowViewport ? "80%" : `${limits.max}px`}
              groupResizeBehavior={narrowViewport ? "preserve-relative-size" : "preserve-pixel-size"}
              onResize={(size, _id, previousSize) => {
                if (narrowViewport || previousSize === undefined) return;
                const nextWidth = Math.max(limits.min, Math.min(limits.max, Math.round(size.inPixels)));
                if (Math.abs(nextWidth - appliedWidth.current) < 1) return;
                appliedWidth.current = nextWidth;
                onInspectorWidthChange(nextWidth);
              }}
              className="min-h-0 min-w-0 overflow-hidden"
            >
              <aside
                aria-label={inspectorAriaLabel}
                className="h-full min-h-0 w-full overflow-hidden border-l border-border [@media_(max-width:_61.25rem)]:border-l-0 [@media_(max-width:_61.25rem)]:border-t"
                data-testid="workbench-inspector"
              >
                {inspector}
              </aside>
            </ResizablePanel>
          </ResizablePanelGroup>
        ) : null}
        {!(inspector && inspectorOpen) ? (
          <div
            className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
            data-testid="workbench-viewport"
          >
            {viewportToolbar != null ? (
              <div className="pointer-events-none absolute inset-x-0 top-0 z-20 [&>*]:pointer-events-auto">
                {viewportToolbar}
              </div>
            ) : null}
            <div className="min-h-0 min-w-0 flex-1 overflow-hidden">{viewport}</div>
          </div>
        ) : null}
      </div>
      <div
        className="h-[41px] min-h-[41px] shrink-0 overflow-hidden [@media_(max-width:_61.25rem)]:h-auto [@media_(max-width:_61.25rem)]:overflow-visible"
        data-testid="workbench-status"
      >
        {statusBar}
      </div>
    </div>
  );
}
