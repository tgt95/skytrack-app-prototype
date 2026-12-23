import type { ReactNode } from "react";
import { BreadcrumbLink } from "skytrack-ui/breadcrumb";

export const WORKBENCH_CRUMB_BTN_CLASS =
  "ms-crumb-btn bg-transparent [border:0] [font:inherit] cursor-pointer rounded-(--radius) hover:text-(--primary) focus-visible:outline-2 focus-visible:outline-(--primary) focus-visible:outline-offset-1";
export const WORKBENCH_CRUMB_DIM_CLASS = "ms-crumb-dim text-muted-foreground";

interface WorkbenchCrumbProps {
  onClick: () => void;
  ariaLabel?: string;
  title?: string;
  dataTestId?: string;
}

export function WorkbenchCrumbHomeButton({
  onClick,
  ariaLabel,
  title,
  dataTestId,
  logo,
}: WorkbenchCrumbProps & { logo?: ReactNode }) {
  return (
    <BreadcrumbLink
      render={
        <button
          type="button"
          className={`${WORKBENCH_CRUMB_BTN_CLASS} ms-crumb-home inline-flex items-center text-inherit`}
        />
      }
      data-testid={dataTestId}
      onClick={onClick}
      aria-label={ariaLabel}
      title={title}
    >
      {logo}
    </BreadcrumbLink>
  );
}

export function WorkbenchCrumbDimLink({
  onClick,
  ariaLabel,
  title,
  dataTestId,
  children,
}: WorkbenchCrumbProps & { children: ReactNode }) {
  return (
    <BreadcrumbLink
      render={<button type="button" className={`${WORKBENCH_CRUMB_BTN_CLASS} ${WORKBENCH_CRUMB_DIM_CLASS}`} />}
      data-testid={dataTestId}
      onClick={onClick}
      aria-label={ariaLabel}
      title={title}
    >
      {children}
    </BreadcrumbLink>
  );
}
