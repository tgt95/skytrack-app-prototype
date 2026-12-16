import { DiscordLogoIcon, GithubLogoIcon } from "@phosphor-icons/react";
import { Button, buttonVariants } from "skytrack-ui/button";
import type { StudioUiState } from "@/features/studio/use-studio-ui-state";
import { WorkbenchStatusBar } from "@/ui/layout/workbench-chrome";

type FooterUiState = Pick<StudioUiState, "stage" | "selection" | "rightOpen">;
export interface MissionStatusBarProps {
  ui: FooterUiState;
  onAnnounce: (message: string) => void;
  onOpenShortcuts: () => void;
  onToggleInspector: () => void;
}

export function MissionStatusBar({ ui, onAnnounce, onOpenShortcuts, onToggleInspector }: MissionStatusBarProps) {
  return (
    <WorkbenchStatusBar
      panelOpen={ui.rightOpen}
      onTogglePanel={onToggleInspector}
      onOpenShortcuts={onOpenShortcuts}
      dataTestId="ms-status"
      panelToggleAriaLabel="Toggle inspector panel"
      shortcutsLabel="Keyboard Shortcuts"
      shortcutsAriaLabel="Keyboard shortcuts"
      rightContent={
        <div className="flex flex-[0_0_auto] items-center gap-1" data-testid="ms-status-actions">
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Discord community"
            title="Join Discord"
            onClick={() => onAnnounce("Discord community")}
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
  );
}
