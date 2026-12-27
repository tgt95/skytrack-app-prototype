import { useEffect, useState } from "react";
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

export function DroneWorkbenchStatusBar({ onToggleInspector }: { onToggleInspector: () => void }) {
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.matches("input,textarea,select,[contenteditable=true]")) return;
      if (!event.metaKey && !event.ctrlKey && !event.altKey && event.key === "\\") {
        event.preventDefault();
        onToggleInspector();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onToggleInspector]);
  return (
    <>
      <WorkbenchStatusBar
        height="fixed"
        ariaLabel="Drone workbench status bar"
        dataTestId="drone-workbench-statusbar"
        shortcutsLabel="Keyboard shortcuts"
        gestureItemGap="sm"
        onOpenShortcuts={() => setShortcutsOpen(true)}
        rightContent={
          <div className="flex flex-[0_0_auto] items-center gap-1" data-testid="drone-workbench-status-actions">
            <Button size="icon-sm" variant="ghost" aria-label="Discord community" title="Join Discord">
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
              className="inline-flex shrink-0 items-center whitespace-nowrap text-muted-foreground"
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
          <DialogPopup aria-label="Drone workbench keyboard shortcuts">
            <DialogHeader>
              <DialogTitle>Keyboard shortcuts</DialogTitle>
            </DialogHeader>
            <div className="flex flex-col gap-3 p-4 text-sm">
              <ShortcutRow keys="\\" action="Show or hide the inspector panel." />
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
