import {
  createTable,
  getCoreRowModel,
  getFilteredRowModel,
  type ColumnDef,
  type ColumnFiltersState,
} from "@tanstack/react-table";
import { describe, expect, it } from "vitest";
import {
  columnFilterFn,
  getColumnFilterKind,
  globalTextFilterFn,
} from "./columnFilters";

type TestRow = { id: string; page: string; clicks: number | null };

const rows: TestRow[] = [
  { id: "a", page: "/Jalécos-Brancos", clicks: 10 },
  { id: "b", page: "/scrubs", clicks: null },
  { id: "c", page: "/jaleco-preto", clicks: 3 },
];

function makeTable(columnFilters: ColumnFiltersState, globalFilter = "") {
  const columns: ColumnDef<TestRow>[] = [
    { accessorKey: "page" },
    { accessorKey: "clicks" },
    { id: "kind", accessorFn: () => "x", meta: { filter: { kind: "select" } } },
  ];
  return createTable<TestRow>({
    data: rows,
    columns,
    defaultColumn: { filterFn: columnFilterFn },
    globalFilterFn: globalTextFilterFn,
    state: { columnFilters, globalFilter },
    onStateChange: () => {},
    renderFallbackValue: null,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });
}

function filteredIds(columnFilters: ColumnFiltersState, globalFilter = "") {
  return makeTable(columnFilters, globalFilter)
    .getFilteredRowModel()
    .rows.map((row) => row.original.id);
}

describe("column filters", () => {
  it("infers the kind from the first non-blank value unless declared", () => {
    const table = makeTable([]);
    const coreRows = table.getCoreRowModel().rows;
    const kinds = ["page", "clicks", "kind"].map((id) =>
      getColumnFilterKind(table.getColumn(id)!, coreRows),
    );
    expect(kinds).toEqual(["text", "number", "select"]);
  });

  it("matches text ignoring case and accents", () => {
    expect(filteredIds([{ id: "page", value: "JALECO" }])).toEqual(["a", "c"]);
  });

  it("keeps numbers within min/max and drops blanks", () => {
    expect(filteredIds([{ id: "clicks", value: { min: 0 } }])).toEqual([
      "a",
      "c",
    ]);
    expect(filteredIds([{ id: "clicks", value: { max: 5 } }])).toEqual(["c"]);
  });

  it("searches every text cell without accents", () => {
    expect(filteredIds([], "jalecos")).toEqual(["a"]);
  });
});
