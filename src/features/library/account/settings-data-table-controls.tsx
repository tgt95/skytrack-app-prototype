import type { ReactNode } from "react";
import type { RowData } from "@tanstack/react-table";
import { Search } from "skytrack-ui/search";
import type { DataTableRenderProps } from "skytrack-ui/data-table";

export function SettingsDataTableToolbar<T extends RowData>({
  table,
  ariaLabel,
  action,
}: {
  table: DataTableRenderProps<T>["table"];
  ariaLabel: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex w-full flex-col justify-between gap-3 md:flex-row md:items-center">
      <Search
        aria-label={ariaLabel}
        placeholder="Search"
        value={String(table.state.globalFilter ?? "")}
        onValueChange={(value) => table.setGlobalFilter(value)}
        className="w-full min-w-0 md:max-w-70"
      />
      {action}
    </div>
  );
}
