import type { ReactNode } from "react";
import { Empty, EmptyContent, EmptyDescription, EmptyMedia, EmptyTitle } from "skytrack-ui/empty";
import { PageHeader } from "skytrack-ui/page-header";

export function ContentPageHeader({
  title,
  titleId,
  context,
  description,
  actions,
  children,
  className,
  variant = "default",
  testId = "ms-lib-page-header-row",
  titleTestId = "ms-lib-page-header-copy",
  actionsTestId = "ms-lib-page-header-actions",
}: {
  title: ReactNode;
  titleId: string;
  context?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
  variant?: "default" | "tabs";
  testId?: string;
  titleTestId?: string;
  actionsTestId?: string;
}) {
  if (description || context) {
    return (
      <div className="sticky top-0 z-20 border-b border-border bg-card" data-testid={testId}>
        {context}
        <PageHeader
          className={[
            "ms-lib-page-header flex flex-col gap-2 px-6 pb-0 border-b-0",
            context ? "pt-0" : "pt-5",
            className ?? "",
          ]
            .filter(Boolean)
            .join(" ")}
          title={
            <span id={titleId} data-testid={titleTestId}>
              {title}
            </span>
          }
          toolbar={actions ? <div data-testid={actionsTestId}>{actions}</div> : undefined}
        >
          {children}
        </PageHeader>
        {description ? (
          <div className="px-6 pb-4" data-testid="ms-lib-page-header-description">
            {description}
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <PageHeader
      className={[
        variant === "tabs"
          ? "sticky top-0 z-20 ms-lib-page-header flex flex-col gap-2 px-6 pb-0 pt-5 has-tabs border-b"
          : "sticky top-0 z-20 ms-lib-page-header flex flex-col gap-2 p-6",
        className ?? "",
      ]
        .filter(Boolean)
        .join(" ")}
      data-testid={testId}
      title={
        <span id={titleId} data-testid={titleTestId}>
          {title}
        </span>
      }
      toolbar={actions ? <div data-testid={actionsTestId}>{actions}</div> : undefined}
    >
      {children}
    </PageHeader>
  );
}

export function ContentCardGrid({
  children,
  ariaLabel,
  className,
  testId,
  role,
}: {
  children: ReactNode;
  ariaLabel?: string;
  className?: string;
  testId?: string;
  role?: "list" | "grid";
}) {
  return (
    <div
      className={[
        "grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5",
        className ?? "",
      ]
        .filter(Boolean)
        .join(" ")}
      aria-label={ariaLabel}
      data-testid={testId}
      role={role}
    >
      {children}
    </div>
  );
}

export function ContentEmptyState({
  title,
  description,
  media,
  action,
  className,
  titleTestId = "ms-lib-empty-title",
  titleId,
  ariaLabel,
  titleAriaLabel,
}: {
  title: ReactNode;
  description: ReactNode;
  media?: ReactNode;
  action?: ReactNode;
  className?: string;
  titleTestId?: string;
  titleId?: string;
  ariaLabel?: string;
  titleAriaLabel?: string;
}) {
  return (
    <Empty className={className} aria-label={ariaLabel}>
      {media ? <EmptyMedia className="w-full max-w-[400px] bg-transparent p-0">{media}</EmptyMedia> : null}
      <EmptyTitle id={titleId} data-testid={titleTestId} role="heading" aria-level={2} aria-label={titleAriaLabel}>
        {title}
      </EmptyTitle>
      <EmptyDescription>{description}</EmptyDescription>
      {action ? <EmptyContent>{action}</EmptyContent> : null}
    </Empty>
  );
}

export function ContentPageLayout({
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
      <section aria-labelledby={titleId} className={["min-w-0 p-6", sectionClassName ?? ""].filter(Boolean).join(" ")}>
        {children}
      </section>
    </>
  );
}
