import type { ReactNode } from "react";
import {
  KeyboardIcon,
  MouseLeftClickIcon,
  MouseRightClickIcon,
  MouseScrollIcon,
  SidebarIcon,
} from "@phosphor-icons/react";
import { Avatar, AvatarFallback, AvatarImage } from "skytrack-ui/avatar";
import { Button } from "skytrack-ui/button";
import { Breadcrumb, BreadcrumbList } from "skytrack-ui/breadcrumb";
import { Separator } from "skytrack-ui/separator";
import { AccountMenu, type AccountMenuPanel, type AccountMenuProfile } from "@/ui/components/account-menu";
import { SkyTooltip } from "@/ui/components/sky-tooltip";
import { getNameInitials } from "@/shared/name-initials";
import { STORAGE_KEYS } from "@/shared/storage-keys";
import { DEFAULT_ACCOUNT_AVATAR, DEFAULT_ACCOUNT_NAME, getAccountAvatarSrc } from "@/shared/account-identity";
import { resolvePublicAssetUrl } from "@/shared/public-asset-url";
import type { ThemePreference } from "@/shared/theme-preference";

export interface WorkbenchTopBarAccount {
  profile: AccountMenuProfile;
  themePreference: ThemePreference;
  onOpenPanel: (panel: AccountMenuPanel) => void;
  onUpdateThemePreference: (preference: ThemePreference) => void;
}

function readStoredAccountName(): string {
  try {
    if (typeof window === "undefined") return DEFAULT_ACCOUNT_NAME;
    const raw = window.localStorage.getItem(STORAGE_KEYS.accountProfile);
    if (!raw) return DEFAULT_ACCOUNT_NAME;
    const parsed = JSON.parse(raw) as { name?: unknown };
    return typeof parsed?.name === "string" && parsed.name.trim() ? parsed.name.trim() : DEFAULT_ACCOUNT_NAME;
  } catch {
    return DEFAULT_ACCOUNT_NAME;
  }
}

export interface WorkbenchRightPaneControl {
  open: boolean;
  onToggle: () => void;
}

export function WorkbenchTopBar({
  breadcrumb,
  actions,
  account,
  rightPane,
  children,
  className,
  dataTestId,
  ariaLabel,
}: {
  breadcrumb?: ReactNode;
  actions?: ReactNode;
  account?: WorkbenchTopBarAccount;
  rightPane?: WorkbenchRightPaneControl;
  children?: ReactNode;
  className?: string;
  dataTestId?: string;
  ariaLabel?: string;
}) {
  const fallbackName = account?.profile.name ?? readStoredAccountName();
  return (
    <header
      className={[
        "flex h-14 min-h-14 shrink-0 items-center justify-between gap-3 border-b border-border bg-card pr-4 pl-5.5",
        className ?? "",
      ]
        .filter(Boolean)
        .join(" ")}
      data-testid={dataTestId}
      aria-label={ariaLabel}
    >
      {breadcrumb}
      {children}
      <div className="flex shrink-0 items-center gap-3">
        {actions}
        <Separator orientation="vertical" className="h-5 shrink-0" />
        {account ? (
          <AccountMenu
            profile={account.profile}
            themePreference={account.themePreference}
            onOpenPanel={account.onOpenPanel}
            onUpdateThemePreference={account.onUpdateThemePreference}
            variant="studio"
            menuSide="bottom"
          />
        ) : (
          <Avatar size="sm" aria-label={`${fallbackName} account`} data-testid="workbench-topbar-avatar">
            {getAccountAvatarSrc(fallbackName) ? (
              <AvatarImage
                src={resolvePublicAssetUrl(getAccountAvatarSrc(fallbackName) ?? DEFAULT_ACCOUNT_AVATAR)}
                alt=""
              />
            ) : null}
            <AvatarFallback>{getNameInitials(fallbackName)}</AvatarFallback>
          </Avatar>
        )}
        {rightPane ? (
          <SkyTooltip side="bottom" content={rightPane.open ? "Hide panel (\\)" : "Show panel (\\)"}>
            <Button
              size="icon"
              variant="ghost"
              onClick={rightPane.onToggle}
              aria-label={rightPane.open ? "Hide inspector panel" : "Show inspector panel"}
              aria-expanded={rightPane.open}
              data-testid="workbench-panel-toggle"
            >
              <SidebarIcon className="rotate-180" aria-hidden="true" weight={rightPane.open ? "fill" : "regular"} />
            </Button>
          </SkyTooltip>
        ) : null}
      </div>
    </header>
  );
}

export function WorkbenchBreadcrumb({
  children,
  className,
  listClassName,
}: {
  children: ReactNode;
  className?: string;
  listClassName?: string;
}) {
  return (
    <Breadcrumb
      className={["flex min-w-0 flex-[1_1_auto] overflow-hidden text-[0.8125rem]", className ?? ""]
        .filter(Boolean)
        .join(" ")}
      aria-label="Breadcrumb"
    >
      <BreadcrumbList
        className={["m-0 min-w-0 list-none flex-nowrap gap-2 p-0 text-inherit", listClassName ?? ""]
          .filter(Boolean)
          .join(" ")}
      >
        {children}
      </BreadcrumbList>
    </Breadcrumb>
  );
}

export function railWidthProps(
  width: number | string | undefined,
  varName: string,
  defaultClass = "w-[var(--workbench-shell-rail-width,3.5rem)] min-w-[var(--workbench-shell-rail-width,3.5rem)]",
) {
  if (width == null) return { widthClass: defaultClass, widthStyle: undefined };
  const resolved = typeof width === "number" ? `${width}px` : width;
  return {
    widthClass: `w-[var(${varName})] min-w-[var(${varName})]`,
    widthStyle: { [varName]: resolved } as React.CSSProperties,
  };
}

export function WorkbenchLeftRail({
  children,
  className,
  width,
  ariaLabel,
  dataTestId,
}: {
  children: ReactNode;
  className?: string;
  width?: number | string;
  ariaLabel?: string;
  dataTestId?: string;
}) {
  const { widthClass, widthStyle } = railWidthProps(width, "--workbench-left-rail-width");
  return (
    <aside
      className={[
        "flex h-full min-h-0 shrink-0 flex-col overflow-y-auto border-r border-border bg-card px-0 py-2",
        widthClass,
        className ?? "",
      ]
        .filter(Boolean)
        .join(" ")}
      style={widthStyle}
      aria-label={ariaLabel}
      data-testid={dataTestId}
    >
      {children}
    </aside>
  );
}

export interface WorkbenchStatusBarProps {
  onOpenShortcuts: () => void;
  shortcutsLabel?: string;
  shortcutsAriaLabel?: string;
  gestureHint?: ReactNode;
  gestureItemGap?: "sm" | "md";
  rightContent?: ReactNode;
  ariaLabel?: string;
  dataTestId?: string;
  className?: string;
  height?: "fill" | "fixed";
}

export function WorkbenchStatusBar({
  onOpenShortcuts,
  shortcutsLabel = "Keyboard Shortcuts",
  shortcutsAriaLabel = "Keyboard shortcuts",
  gestureHint,
  gestureItemGap = "md",
  rightContent,
  ariaLabel,
  dataTestId,
  className,
  height = "fill",
}: WorkbenchStatusBarProps) {
  return (
    <footer
      className={[
        height === "fixed"
          ? "flex h-[41px] shrink-0 items-center justify-between gap-2.5 border-t border-border bg-card px-3"
          : "flex h-full shrink-0 items-center justify-between gap-2.5 border-t border-border bg-card px-3 py-1",
        className ?? "",
      ]
        .filter(Boolean)
        .join(" ")}
      data-testid={dataTestId}
      aria-label={ariaLabel}
    >
      <div className="flex min-w-0 items-center gap-3 text-muted-foreground">
        <Button size="sm" variant="ghost" onClick={onOpenShortcuts} aria-label={shortcutsAriaLabel}>
          <KeyboardIcon aria-hidden="true" /> {shortcutsLabel}
        </Button>
        <div className="hidden items-center gap-3 border-l border-border pl-3 sm:flex" aria-label="Canvas gestures">
          <span
            className={`inline-flex items-center whitespace-nowrap ${gestureItemGap === "sm" ? "gap-1" : "gap-1.5"}`}
          >
            <MouseLeftClickIcon aria-hidden="true" className="size-4" weight="fill" /> Rotate
          </span>
          <span
            className={`inline-flex items-center whitespace-nowrap ${gestureItemGap === "sm" ? "gap-1" : "gap-1.5"}`}
          >
            <MouseScrollIcon aria-hidden="true" className="size-4" /> Zoom
          </span>
          <span
            className={`inline-flex items-center whitespace-nowrap ${gestureItemGap === "sm" ? "gap-1" : "gap-1.5"}`}
          >
            <MouseRightClickIcon aria-hidden="true" className="size-4" weight="fill" /> Pan
          </span>
          {gestureHint}
        </div>
      </div>
      {rightContent}
    </footer>
  );
}
