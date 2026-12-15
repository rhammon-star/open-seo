import type { SortingState, ColumnDef } from "@tanstack/react-table";
import { useEffect, type ComponentProps, type ReactNode } from "react";
import { DataTable, useDataTable } from "@/client/components/table/DataTable";
import { TablePagination } from "@/client/components/table/TablePagination";

export function DashboardDataTable<T>({
  rows,
  columns,
  initialSorting,
  tabs,
  searchPlaceholder,
  resetKey,
  isLoading,
  error,
  empty = { title: "Nenhum resultado ainda" },
}: {
  rows: T[];
  columns: ColumnDef<T>[];
  initialSorting?: SortingState;
  searchPlaceholder?: string;
  /** A `DataTableTabs` row that switches what the table shows. */
  tabs?: ReactNode;
  /** Changing it restores the initial sorting, filters and page, e.g. on a tab switch. */
  resetKey?: string;
  isLoading?: boolean;
  error?: ReactNode;
  empty?: ComponentProps<typeof DataTable>["empty"];
}) {
  const table = useDataTable({
    data: rows,
    columns,
    withSorting: true,
    withFilters: true,
    withPagination: true,
    initialState: {
      pagination: { pageIndex: 0, pageSize: 25 },
      sorting: initialSorting,
    },
  });
  // Reset in place rather than remounting with `key`, which would drop
  // keyboard focus from the tabs rendered inside the table card.
  useEffect(() => {
    table.setSorting(initialSorting ?? []);
    table.resetColumnFilters();
    table.resetGlobalFilter();
    table.setPageIndex(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset only when the key changes
  }, [resetKey]);
  return (
    <DataTable
      table={table}
      searchPlaceholder={searchPlaceholder}
      isLoading={isLoading}
      error={error}
      empty={empty}
      toolbar={tabs}
      footer={
        table.getFilteredRowModel().rows.length > 25 ? (
          <TablePagination
            page={table.getState().pagination.pageIndex + 1}
            pageSize={25}
            totalCount={table.getFilteredRowModel().rows.length}
            onPageChange={(page) => table.setPageIndex(page - 1)}
          />
        ) : undefined
      }
    />
  );
}
