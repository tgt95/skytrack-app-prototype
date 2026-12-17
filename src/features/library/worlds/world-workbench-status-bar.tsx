import { useState } from "react";
import { DiscordLogoIcon, GithubLogoIcon } from "@phosphor-icons/react";
import { Badge } from "skytrack-ui/badge";
import { Button, buttonVariants } from "skytrack-ui/button";
import {
  Dialog,
  DialogBackdrop,
  DialogFooter,
  DialogHeader,
  DialogPopup,
  DialogPortal,
  DialogTitle,
} from "skytrack-ui/dialog";
import { WorkbenchStatusBar } from "@/ui/layout/workbench-chrome";

function ShortcutRow({ keys, action }: { keys: string; action: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span>{action}</span>
      <Badge count={keys} variant="outline" />
    </div>
  );
}

export function WorldWorkbenchStatusBar({
  panelOpen,
  onTogglePanel,
  onAnnounce,
  dataTestId = "world-statusbar",
  gestureHint,
}: {
  panelOpen: boolean;
  onTogglePanel: () => void;
  onAnnounce?: (message: string) => void;
  dataTestId?: string;
  gestureHint?: string;
}) {
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  return (
    <>
      <WorkbenchStatusBar
        height="fixed"
        ariaLabel="World status bar"
        dataTestId={dataTestId}
        panelOpen={panelOpen}
        panelToggleAriaLabel={panelOpen ? "Hide inspector panel" : "Show inspector panel"}
        shortcutsLabel="Keyboard shortcuts"
        gestureItemGap="sm"
        onTogglePanel={onTogglePanel}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        gestureHint={gestureHint ? <span className="border-l border-border pl-3">{gestureHint}</span> : null}
        rightContent={
          <div className="flex flex-[0_0_auto] items-center gap-1" data-testid="world-status-actions">
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="Discord community"
              title="Join Discord"
              onClick={() => onAnnounce?.("Discord community")}
            >
              <DiscordLogoIcon aria-hidden="true" weight="fill" />
            </Button>
            <a
              href="https://github.com/tgt95/skytrack-app-prototype"
              target="_blank"
              rel="noreferrer"
              aria-label="GitHub repository"
              title="GitHub repository"
              className={buttonVariants({ size: "icon-sm", variant: "ghost" })}
            >
              <GithubLogoIcon aria-hidden="true" weight="fill" />
            </a>
            <span className="mx-1 h-5 shrink-0 border-l border-border" aria-hidden="true" />
            <span
              className="inline-flex shrink-0 items-center text-muted-foreground whitespace-nowrap"
              aria-label="App version"
            >
              v1.2.59
            </span>
          </div>
        }
      />
      <Dialog open={shortcutsOpen} onOpenChange={setShortcutsOpen}>
        <DialogPortal>
          <DialogBackdrop />
          <DialogPopup aria-label="World keyboard shortcuts">
            <DialogHeader>
              <DialogTitle>Keyboard shortcuts</DialogTitle>
            </DialogHeader>
            <div className="flex flex-col gap-3 p-4 text-sm">
              <ShortcutRow keys="\" action="Show or hide the inspector panel." />
              <ShortcutRow keys="Esc" action="Close the open dialog or menu." />
            </div>
            <DialogFooter>
              <Button onClick={() => setShortcutsOpen(false)}>Done</Button>
            </DialogFooter>
          </DialogPopup>
        </DialogPortal>
      </Dialog>
    </>
  );
}
