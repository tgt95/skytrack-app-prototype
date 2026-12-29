import { useCallback, useState } from "react";
import { Button } from "skytrack-ui/button";
import { Drawer, DrawerBackdrop, DrawerContent, DrawerPopup, DrawerPortal, DrawerViewport } from "skytrack-ui/drawer";
import type { MapDataFileRecord } from "@/features/map-data/map-data";
import { MapDataImportPanel, type MapDataImportPanelActions } from "./map-data-import-panel";

export function MapDataImportDrawer({
  open,
  onOpenChange,
  onImport,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImport: (name: string, files: MapDataFileRecord[]) => Promise<unknown>;
}) {
  const [actions, setActions] = useState<MapDataImportPanelActions | null>(null);
  const handleActionsChange = useCallback((nextActions: MapDataImportPanelActions | null) => {
    setActions(nextActions);
  }, []);
  const close = useCallback(() => onOpenChange(false), [onOpenChange]);
  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      onOpenChange(true);
      return;
    }
    if (actions?.importing) return;
    if (actions) actions.cancel();
    else close();
  };

  return (
    <Drawer open={open} onOpenChange={handleOpenChange}>
      <DrawerPortal>
        <DrawerBackdrop />
        <DrawerViewport side="right">
          <DrawerPopup
            side="right"
            className="flex h-full max-h-dvh w-[min(100vw,48rem)] flex-col overflow-hidden"
            aria-label="Import map data"
            data-testid="ms-map-data-import-drawer"
          >
            <DrawerContent className="flex min-h-0 flex-1 flex-col gap-0 overflow-hidden">
              <MapDataImportPanel
                onImport={onImport}
                onActionsChange={handleActionsChange}
                onCancel={close}
                onComplete={close}
                scrollable
              />
              <div className="flex shrink-0 justify-end gap-2 border-t border-border px-6 py-4">
                <Button type="button" variant="outline" disabled={actions?.importing} onClick={actions?.cancel}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={!actions?.canImport}
                  onClick={() => void actions?.submit()}
                  data-testid="ms-map-data-import"
                >
                  {actions?.importing ? "Importing…" : "Import map data"}
                </Button>
              </div>
            </DrawerContent>
          </DrawerPopup>
        </DrawerViewport>
      </DrawerPortal>
    </Drawer>
  );
}
