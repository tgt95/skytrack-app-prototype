import type { ReactNode } from "react";
import type { RowData } from "@tanstack/react-table";
import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react";
import { Button } from "skytrack-ui/button";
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

export function SettingsDataTablePagination<T extends RowData>({
  table,
  rowCount,
  firstRow,
  lastRow,
}: DataTableRenderProps<T>) {
  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-3">
      <span className="text-sm text-muted-foreground">
        Showing {rowCount === 0 ? 0 : firstRow}–{lastRow} of {rowCount} rows
      </span>
      <div className="flex items-center gap-3">
        <span className="whitespace-nowrap text-sm text-muted-foreground">
          Page {Math.min(table.state.pagination.pageIndex + 1, Math.max(table.getPageCount(), 1))} of{" "}
          {Math.max(table.getPageCount(), 1)}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Previous page"
          disabled={!table.getCanPreviousPage()}
          onClick={() => table.previousPage()}
        >
          <CaretLeftIcon aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Next page"
          disabled={!table.getCanNextPage()}
          onClick={() => table.nextPage()}
        >
          <CaretRightIcon aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
