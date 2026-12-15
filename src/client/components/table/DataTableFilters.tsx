import type { Column, Table as TanStackTable } from "@tanstack/react-table";
import { RotateCcw, Search } from "lucide-react";
import { useState } from "react";
import { Button } from "@/client/components/ui/button";
import { Input } from "@/client/components/ui/input";
import {
  getColumnFilterKind,
  cellText,
  getSelectOptions,
  readRange,
  readSelected,
  type NumberRange,
} from "./columnFilters";
import {
  DataTableFilterGroup,
  DataTableFilterPanel,
  DataTableFilterToggle,
} from "./DataTableToolbar";

/** The name of a column in the filter panel and its sort button. */
export function columnLabel<TData>(column: Column<TData>): string {
  const header = column.columnDef.header;
  return (
    column.columnDef.meta?.label ??
    (typeof header === "string" ? header : column.id)
  );
}

export function hasActiveFilters<TData>(table: TanStackTable<TData>) {
  const state = table.getState();
  return state.columnFilters.length > 0 || Boolean(state.globalFilter);
}

export function clearFilters<TData>(table: TanStackTable<TData>) {
  table.resetColumnFilters(true);
  table.resetGlobalFilter(true);
}

/**
 * The search, the "Filtros" button and the panel generated from the columns
 * of a `useDataTable({ withFilters: true })` table. The table keeps the state.
 */
export function DataTableFilters<TData>({
  table,
  searchPlaceholder,
}: {
  table: TanStackTable<TData>;
  searchPlaceholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const rows = table.getCoreRowModel().rows;
  const filterable = table
    .getAllLeafColumns()
    .filter((column) => column.getCanFilter())
    .map((column) => ({ column, kind: getColumnFilterKind(column, rows) }))
    .filter((entry) => entry.kind !== null);
  const activeCount = table.getState().columnFilters.length;
  const filtered = hasActiveFilters(table);
  const shown = table.getFilteredRowModel().rows.length;

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-2.5">
        {searchPlaceholder ? (
          <div className="relative w-full max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={String(table.getState().globalFilter ?? "")}
              onChange={(event) => table.setGlobalFilter(event.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="h-8 pl-8"
            />
          </div>
        ) : null}
        {filterable.length > 0 ? (
          <DataTableFilterToggle
            open={open}
            activeCount={activeCount}
            onToggle={() => setOpen((value) => !value)}
          />
        ) : null}
        {filtered ? (
          <>
            <span className="text-sm text-muted-foreground">
              {shown} de {rows.length} linhas
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => clearFilters(table)}
            >
              <RotateCcw data-icon="inline-start" />
              Limpar filtros
            </Button>
          </>
        ) : null}
      </div>
      {open && filterable.length > 0 ? (
        <DataTableFilterPanel
          activeCount={activeCount}
          onReset={() => table.resetColumnFilters(true)}
        >
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {filterable.map(({ column, kind }) => (
              <DataTableFilterGroup key={column.id} label={columnLabel(column)}>
                {kind === "number" ? (
                  <NumberFilter column={column} />
                ) : kind === "select" ? (
                  <SelectFilter
                    column={column}
                    options={getSelectOptions(column, rows)}
                  />
                ) : (
                  <Input
                    value={cellText(column.getFilterValue())}
                    onChange={(event) =>
                      column.setFilterValue(event.target.value)
                    }
                    placeholder="Contém…"
                    aria-label={`${columnLabel(column)} contém`}
                    className="h-7"
                  />
                )}
              </DataTableFilterGroup>
            ))}
          </div>
        </DataTableFilterPanel>
      ) : null}
    </>
  );
}

function NumberFilter<TData>({ column }: { column: Column<TData> }) {
  const range = readRange(column.getFilterValue());
  const label = columnLabel(column);
  const update = (key: keyof NumberRange, raw: string) => {
    const number = raw === "" ? undefined : Number(raw);
    column.setFilterValue({
      ...range,
      [key]: Number.isFinite(number) ? number : undefined,
    });
  };
  return (
    <div className="grid grid-cols-2 gap-2">
      <Input
        type="number"
        placeholder="Mín."
        aria-label={`${label} mín.`}
        className="h-7"
        value={range.min ?? ""}
        onChange={(event) => update("min", event.target.value)}
      />
      <Input
        type="number"
        placeholder="Máx."
        aria-label={`${label} máx.`}
        className="h-7"
        value={range.max ?? ""}
        onChange={(event) => update("max", event.target.value)}
      />
    </div>
  );
}

function SelectFilter<TData>({
  column,
  options,
}: {
  column: Column<TData>;
  options: { value: string; label: string }[];
}) {
  const selected = readSelected(column.getFilterValue());
  return (
    <div className="flex flex-wrap gap-1">
      {options.map((option) => {
        const active = selected.includes(option.value);
        return (
          <Button
            key={option.value}
            variant={active ? "default" : "outline"}
            size="xs"
            aria-pressed={active}
            onClick={() =>
              column.setFilterValue(
                active
                  ? selected.filter((value) => value !== option.value)
                  : [...selected, option.value],
              )
            }
          >
            {option.label}
          </Button>
        );
      })}
    </div>
  );
}
