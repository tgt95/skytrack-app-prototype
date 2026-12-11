import { type DragEvent, type MouseEvent, type ReactNode } from "react";
import { DotsThreeIcon, StarIcon } from "@phosphor-icons/react";
import { Button } from "skytrack-ui/button";
import { Card } from "skytrack-ui/card";
import {
  ContextMenu,
  ContextMenuItem,
  ContextMenuPopup,
  ContextMenuPortal,
  ContextMenuPositioner,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "skytrack-ui/context-menu";
import {
  Menu,
  MenuItem,
  MenuPopup,
  MenuPortal,
  MenuPositioner,
  MenuSeparator,
  MenuTrigger,
} from "skytrack-ui/menu";
import { SkyTooltip } from "@/ui/components/sky-tooltip";

export type LibraryCardAction = {
  id: string;
  label: string;
  onSelect: () => void;
  group: "primary" | "common" | "destructive";
  destructive?: boolean;
};

function renderLibraryCardActions(
  actions: LibraryCardAction[],
  contextMenu = false,
) {
  return actions.flatMap((action, index) => {
    const previousAction = actions[index - 1];
    const separator =
      previousAction && previousAction.group !== action.group ? (
        contextMenu ? (
          <ContextMenuSeparator key={`separator-${action.id}`} />
        ) : (
          <MenuSeparator key={`separator-${action.id}`} />
        )
      ) : null;
    const item = contextMenu ? (
      <ContextMenuItem
        key={action.id}
        variant={action.destructive ? "destructive" : "default"}
        onClick={action.onSelect}
      >
        {action.label}
      </ContextMenuItem>
    ) : (
      <MenuItem
        key={action.id}
        variant={action.destructive ? "destructive" : "default"}
        onClick={action.onSelect}
      >
        {action.label}
      </MenuItem>
    );
    return separator ? [separator, item] : [item];
  });
}

export function LibraryCardFrame({
  label,
  className,
  bodyClassName,
  headerClassName,
  titleClassName,
  titleSize = "base",
  titleBefore,
  titleAfter,
  metadataClassName,
  footerClassName,
  thumbnail,
  title,
  titleAside,
  metadata,
  footer,
  children,
  actions,
  testId,
  starred,
  onToggleStar,
  onOpen,
  draggable,
  onDragStart,
  onDragEnd,
  ariaDisabled,
  dragging,
}: {
  label: string;
  className?: string;
  bodyClassName?: string;
  headerClassName?: string;
  titleClassName?: string;
  titleSize?: "sm" | "base";
  titleBefore?: ReactNode;
  titleAfter?: ReactNode;
  metadataClassName?: string;
  footerClassName?: string;
  thumbnail?: ReactNode;
  title?: ReactNode;
  titleAside?: ReactNode;
  metadata?: ReactNode;
  footer?: ReactNode;
  children?: ReactNode;
  actions: LibraryCardAction[];
  testId?: string;
  starred?: boolean;
  onToggleStar?: () => void;
  onOpen?: () => void;
  draggable?: boolean;
  onDragStart?: (event: DragEvent<HTMLElement>) => void;
  onDragEnd?: (event: DragEvent<HTMLElement>) => void;
  ariaDisabled?: boolean;
  dragging?: boolean;
}) {
  const hasStructuredContent =
    title != null ||
    titleAside != null ||
    titleAfter != null ||
    metadata != null ||
    footer != null;
  const hasHeaderContent =
    title != null || titleAside != null || titleAfter != null || metadata != null;
  const content = (
    <>
      {thumbnail}
      {hasStructuredContent ? (
        <div
          className={
            bodyClassName ??
            "ms-lib-card-body flex min-w-0 flex-1 flex-col gap-4 p-6"
          }
        >
          {hasHeaderContent ? (
            <div
              className={
                headerClassName ??
                "ms-lib-card-header flex min-w-0 flex-col gap-1"
              }
            >
              {titleBefore}
              {title != null ? (
                <div
                  className={
                    titleClassName ??
                    `ms-lib-card-title flex min-w-0 items-start justify-between gap-2 ${titleSize === "base" ? "text-base" : "text-sm"} font-medium`
                  }
                >
                  <span className="min-w-0">{title}</span>
                  {titleAside}
                </div>
              ) : null}
              {titleAfter}
            </div>
          ) : null}
          {metadata != null ? (
            <div
              className={
                metadataClassName ??
                "ms-lib-card-metadata text-sm text-muted-foreground"
              }
            >
              {metadata}
            </div>
          ) : null}
          {children}
          {footer != null ? (
            <div className={footerClassName ?? "ms-lib-card-footer"}>
              {footer}
            </div>
          ) : null}
        </div>
      ) : (
        children
      )}
    </>
  );
  const isInteractive = Boolean(onOpen || onToggleStar || actions.length > 0);
  const cardClassName = [
    "ms-lib-card relative isolate flex flex-col w-full gap-0 p-0 border border-border rounded-(--radius) bg-card text-foreground text-left overflow-hidden shadow-xs",
    isInteractive
      ? "cursor-pointer hover:border-(--primary) focus-visible:outline-2 focus-visible:outline-(--sidebar-ring) focus-visible:outline-offset-1"
      : "cursor-default",
    className,
  ]
    .filter(Boolean)
    .join(" ");
  const handleCardClick = (event: MouseEvent<HTMLElement>) => {
    if (!onOpen) return;
    const target = event.target as Element;
    if (
      target.closest(
        'button, a, input, textarea, select, [role="button"], [role="checkbox"]',
      )
    )
      return;
    onOpen();
  };

  if (!isInteractive) {
    return (
      <Card
        as="article"
        className={cardClassName}
        aria-label={label}
        data-testid={testId}
        aria-disabled={ariaDisabled}
        draggable={draggable}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        data-dragging={dragging || undefined}
      >
        {content}
      </Card>
    );
  }

  return (
    <ContextMenu>
      <ContextMenuTrigger
        render={
          <Card
            as="article"
            className={cardClassName}
            aria-label={label}
            data-testid={testId}
            aria-disabled={ariaDisabled}
            draggable={draggable}
            onDragStart={onDragStart}
            onDragEnd={onDragEnd}
            data-dragging={dragging || undefined}
            onClick={handleCardClick}
          />
        }
      >
        <span
          className={
            " absolute top-1 right-1 z-10 inline-flex gap-1 opacity-[0] pointer-events-none [transition:opacity_120ms_ease] [.ms-lib-card:hover_&]:opacity-[1] [.ms-lib-card:hover_&]:pointer-events-auto [.ms-lib-card:focus-within_&]:opacity-[1] [.ms-lib-card:focus-within_&]:pointer-events-auto [@media_(hover:_none)]:opacity-[1] [@media_(hover:_none)]:pointer-events-auto motion-reduce:[transition:none]"
          }
          onClick={(event) => event.stopPropagation()}
          data-testid="ms-lib-card-overlay-actions"
        >
          {onToggleStar ? (
            <SkyTooltip>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                className="bg-card dark:bg-card dark:hover:bg-card"
                data-testid={testId ? `${testId}-star` : undefined}
                aria-label={`${starred ? "Unstar" : "Star"} ${label}`}
                aria-pressed={starred}
                onClick={onToggleStar}
              >
                <StarIcon
                  aria-hidden="true"
                  className={starred ? "text-(--favorite)" : undefined}
                  weight={starred ? "fill" : "regular"}
                />
              </Button>
            </SkyTooltip>
          ) : null}
          {actions.length > 0 ? (
            <Menu>
              <SkyTooltip>
                <MenuTrigger
                  aria-label={`More actions for ${label}`}
                  data-testid={testId ? `${testId}-more` : undefined}
                  render={
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      className="bg-card dark:bg-card dark:hover:bg-card"
                    />
                  }
                >
                  <DotsThreeIcon aria-hidden="true" />
                </MenuTrigger>
              </SkyTooltip>
              <MenuPortal>
                <MenuPositioner side="bottom" align="end" sideOffset={4}>
                  <MenuPopup aria-label={`Actions for ${label}`}>
                    {renderLibraryCardActions(actions)}
                  </MenuPopup>
                </MenuPositioner>
              </MenuPortal>
            </Menu>
          ) : null}
        </span>
        {content}
      </ContextMenuTrigger>
      {actions.length > 0 ? (
        <ContextMenuPortal>
          <ContextMenuPositioner>
            <ContextMenuPopup aria-label={`Actions for ${label}`}>
              {renderLibraryCardActions(actions, true)}
            </ContextMenuPopup>
          </ContextMenuPositioner>
        </ContextMenuPortal>
      ) : null}
    </ContextMenu>
  );
}

export function LibraryPageLayout({
  titleId,
  header,
  children,
  sectionClassName,
}: {
  titleId: string;
  header: ReactNode;
  children: ReactNode;
  sectionClassName?: string;
}) {
  return (
    <>
      {header}
      <section
        aria-labelledby={titleId}
        className={["min-w-0 p-6", sectionClassName ?? ""]
          .filter(Boolean)
          .join(" ")}
      >
        {children}
      </section>
    </>
  );
}
