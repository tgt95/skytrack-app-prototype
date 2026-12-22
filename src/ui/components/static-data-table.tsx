import { DataTable, type DataTableColumnDef, type DataTableProps } from "skytrack-ui/data-table";
import type { RowData } from "@tanstack/react-table";

export type { DataTableColumnDef } from "skytrack-ui/data-table";

type StaticDataTableProps<TData extends RowData> = Omit<
  DataTableProps<TData>,
  "columns" | "data" | "pageSize" | "renderSearch" | "renderColumnVisibility" | "renderPagination"
> & {
  columns: DataTableColumnDef<TData>[];
  data: TData[];
  pageSize?: number;
  minPageSize?: number;
  fixedLayout?: boolean;
  wrapCells?: boolean;
  columnWidths?: ReadonlyArray<string | undefined>;
};

export function StaticDataTable<TData extends RowData>({
  columns,
  data,
  pageSize,
  minPageSize,
  fixedLayout = false,
  wrapCells,
  columnWidths,
  tableContainerClassName,
  ...props
}: StaticDataTableProps<TData>) {
  const sizedColumns =
    columnWidths || wrapCells !== undefined
      ? columns.map((column, index) => {
          const width = columnWidths?.[index];
          if (width === undefined && wrapCells === undefined) return column;
          return {
            ...column,
            meta: {
              ...column.meta,
              ...(width === undefined ? {} : { width }),
              ...(wrapCells === undefined ? {} : { wrap: wrapCells }),
            },
          };
        })
      : columns;

  return (
    <DataTable
      {...props}
      columns={sizedColumns}
      data={data}
      pageSize={pageSize ?? Math.max(data.length, minPageSize ?? 1)}
      renderSearch={() => null}
      renderColumnVisibility={() => null}
      renderPagination={() => null}
      tableContainerClassName={
        fixedLayout
          ? ` [&>table]:!w-full [&>table]:table-fixed ${tableContainerClassName ?? ""}`.trim()
          : tableContainerClassName
      }
    />
  );
}
