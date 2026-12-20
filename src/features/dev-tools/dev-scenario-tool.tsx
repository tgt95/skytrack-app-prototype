import { useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "skytrack-ui/button";
import { Drawer, DrawerBackdrop, DrawerPopup, DrawerPortal, DrawerViewport } from "skytrack-ui/drawer";
import DevScenarioDrawer from "./dev-scenario-drawer";
import skyTrackUiLogo from "@/assets/skytrack-logo-outline.svg?raw";
import type { StudioMission } from "@/domain/mission-model";

export default function DevScenarioTool({ mission }: { mission: StudioMission }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      {createPortal(
        <Button
          className="fixed right-0 bottom-0 z-2147483646 max-sm:right-0.5 max-sm:bottom-0.5"
          size="icon"
          variant="ghost"
          aria-label="Open Dev Tool"
          aria-haspopup="dialog"
          aria-expanded={open}
          title="Dev Tool"
          onClick={() => setOpen(true)}
        >
          <span
            className="grid size-5 place-items-center [&>svg]:block [&>svg]:size-full"
            aria-hidden="true"
            dangerouslySetInnerHTML={{ __html: skyTrackUiLogo }}
          />
        </Button>,
        document.body,
      )}

      <Drawer open={open} onOpenChange={setOpen} swipeDirection="right">
        <DrawerPortal className="fixed inset-0 z-2147483647">
          <DrawerBackdrop className="z-2147483646" />
          <DrawerViewport side="right" className="z-2147483647 pointer-events-none">
            <DrawerPopup
              side="right"
              className="pointer-events-auto w-[min(36rem,calc(100vw-2rem))] max-w-[calc(100vw-2rem)]"
            >
              <DevScenarioDrawer mission={mission} />
            </DrawerPopup>
          </DrawerViewport>
        </DrawerPortal>
      </Drawer>
    </>
  );
}
