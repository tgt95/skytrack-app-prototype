import type { ReactNode } from "react";

export function FormSection({
  title,
  titleId,
  description,
  action,
  grid = true,
  className,
  headingTestId,
  children,
}: {
  title: ReactNode;
  titleId: string;
  description?: ReactNode;
  action?: ReactNode;
  grid?: boolean;
  className?: string;
  headingTestId?: string;
  children: ReactNode;
}) {
  return (
    <section className={`ms-drone-form-section flex flex-col gap-3 ${className ?? ""}`} aria-labelledby={titleId}>
      <div
        className="ms-drone-section-heading flex flex-col gap-0.75 sm:flex-row sm:items-center sm:justify-between"
        data-testid={headingTestId}
      >
        <div className="min-w-0">
          <h2 id={titleId} className="heading m-0 text-sm font-semibold">
            {title}
          </h2>
          {description ? <p className="m-0 text-muted-foreground text-xs leading-[1.5]">{description}</p> : null}
        </div>
        {action}
      </div>
      {grid ? (
        <div className="ms-drone-form-grid grid grid-cols-2 gap-3 [@media_(max-width:_45rem)]:grid-cols-[minmax(0,1fr)]">
          {children}
        </div>
      ) : (
        children
      )}
    </section>
  );
}
