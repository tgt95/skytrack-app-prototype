import type { FormEvent, KeyboardEvent, ReactNode } from "react";

const INSPECTOR_CLASS = "ms-inspector box-border flex h-full min-h-0 w-full min-w-0 flex-col gap-0 overflow-hidden";
const HEADER_CLASS = "sticky top-0 z-2 w-full min-w-0 border-b border-border bg-card p-4";
const BODY_CLASS = "flex min-h-0 w-full min-w-0 flex-1 flex-col gap-4 overflow-x-hidden overflow-y-auto p-4";
const FOOTER_CLASS = "sticky bottom-0 flex w-full min-w-0 justify-end gap-2 border-t border-border bg-card p-3";

interface InspectorSubpageBaseProps {
  title?: ReactNode;
  headerStart?: ReactNode;
  headerEnd?: ReactNode;
  headerExtra?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  ariaLabel?: string;
  dataTestId?: string;
  headerTestId?: string;
  onCancel?: () => void;
}

type InspectorSubpageLayoutProps = InspectorSubpageBaseProps &
  ({ as: "form"; onSubmit: (event: FormEvent<HTMLFormElement>) => void } | { as?: "div"; onSubmit?: never });

function handleInspectorKeyDown(event: KeyboardEvent<HTMLElement>, onCancel?: () => void) {
  if (event.key === "Escape" && onCancel && !event.defaultPrevented && !event.nativeEvent.isComposing) {
    event.preventDefault();
    onCancel();
    return;
  }

  if (
    event.key === "Enter" &&
    event.currentTarget instanceof HTMLFormElement &&
    event.target instanceof HTMLElement &&
    event.target.getAttribute("role") === "slider"
  ) {
    event.preventDefault();
    event.currentTarget.requestSubmit();
  }
}

export function InspectorSubpageFooter({
  className = "",
  dataTestId,
  children,
}: {
  className?: string;
  dataTestId?: string;
  children: ReactNode;
}) {
  return (
    <footer className={[FOOTER_CLASS, className].filter(Boolean).join(" ")} data-testid={dataTestId}>
      {children}
    </footer>
  );
}

export function InspectorSubpageLayout(props: InspectorSubpageLayoutProps) {
  const {
    title,
    headerStart,
    headerEnd,
    headerExtra,
    footer,
    children,
    className,
    bodyClassName,
    ariaLabel,
    dataTestId,
    headerTestId,
  } = props;
  const containerClassName = [INSPECTOR_CLASS, className].filter(Boolean).join(" ");
  const header = (
    <header className={HEADER_CLASS} data-testid={headerTestId}>
      <div className="flex min-w-0 items-center gap-2">
        {headerStart}
        {title ? <div className="m-0 min-w-0 text-lg font-semibold">{title}</div> : null}
        {headerEnd}
      </div>
      {headerExtra}
    </header>
  );
  const body = <div className={[BODY_CLASS, bodyClassName].filter(Boolean).join(" ")}>{children}</div>;
  const footerRegion = footer;

  if (props.as === "form") {
    return (
      <form
        className={containerClassName}
        aria-label={ariaLabel}
        data-testid={dataTestId}
        onKeyDown={(event) => handleInspectorKeyDown(event, props.onCancel)}
        onSubmit={props.onSubmit}
      >
        {header}
        {body}
        {footerRegion}
      </form>
    );
  }

  return (
    <section
      className={containerClassName}
      aria-label={ariaLabel}
      data-testid={dataTestId}
      onKeyDown={(event) => handleInspectorKeyDown(event, props.onCancel)}
    >
      {header}
      {body}
      {footerRegion}
    </section>
  );
}
