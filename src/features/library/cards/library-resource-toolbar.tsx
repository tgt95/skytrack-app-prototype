import type { ReactNode } from "react";
import { Search } from "skytrack-ui/search";
import type { SearchProps } from "skytrack-ui/search";

export function LibraryResourceToolbar({
  search,
  filters,
  endSlot,
  className,
}: {
  search?: SearchProps;
  filters?: ReactNode;
  endSlot?: ReactNode;
  className?: string;
}) {
  return (
    <div className={["flex min-w-0 flex-wrap items-center gap-3", className ?? ""].filter(Boolean).join(" ")}>
      {search ? <Search {...search} /> : null}
      {filters}
      {endSlot}
    </div>
  );
}
