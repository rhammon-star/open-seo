import type { Column, Row } from "@tanstack/react-table";

/**
 * Client-side column filters for `DataTable`. A column declares its filter in
 * `meta.filter`; without it the kind is inferred from the first non-blank
 * value. Values: text → string, number → `{ min?, max? }`, select → string[].
 */
export type ColumnFilterSpec =
  | { kind: "text" }
  | { kind: "number" }
  | { kind: "select"; options?: { value: string; label: string }[] };

type ColumnFilterKind = ColumnFilterSpec["kind"];

export type NumberRange = { min?: number; max?: number };

/** A cell or filter value as text; objects and blanks read as "". */
export function cellText(value: unknown): string {
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return String(value);
  }
  return "";
}

/** A number filter value, or an empty range for anything else. */
export function readRange(value: unknown): NumberRange {
  if (typeof value !== "object" || value === null) return {};
  const min = "min" in value ? value.min : undefined;
  const max = "max" in value ? value.max : undefined;
  return {
    min: typeof min === "number" ? min : undefined,
    max: typeof max === "number" ? max : undefined,
  };
}

/** A select filter value, or no choices for anything else. */
export function readSelected(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

/** Lowercase and strip accents, so "Jaleco" matches "jalécos". */
function normalizeText(value: unknown): string {
  return cellText(value)
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

function firstValue<TData>(column: Column<TData>, rows: Row<TData>[]) {
  for (const row of rows) {
    const value = row.getValue(column.id);
    if (value != null && value !== "") return value;
  }
  return undefined;
}

/** The filter kind of a column, or null when it has no data to filter. */
export function getColumnFilterKind<TData>(
  column: Column<TData>,
  rows: Row<TData>[],
): ColumnFilterKind | null {
  const declared = column.columnDef.meta?.filter;
  if (declared) return declared.kind;
  if (!column.accessorFn) return null;
  const value = firstValue(column, rows);
  if (typeof value === "number") return "number";
  if (typeof value === "boolean") return "select";
  if (typeof value === "string") return "text";
  return null;
}

/** The choices of a select filter: declared, or the distinct values. */
export function getSelectOptions<TData>(
  column: Column<TData>,
  rows: Row<TData>[],
): { value: string; label: string }[] {
  const declared = column.columnDef.meta?.filter;
  if (declared?.kind === "select" && declared.options) return declared.options;
  const values = new Set<string>();
  for (const row of rows) {
    const value = row.getValue(column.id);
    const text = cellText(value);
    if (text) values.add(text);
  }
  const sorted = [...values];
  sorted.sort((a, b) => a.localeCompare(b, "pt-BR"));
  return sorted.map((value) => ({ value, label: value }));
}

function isEmptyFilter(value: unknown): boolean {
  if (value == null || value === "") return true;
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === "object") {
    const range = readRange(value);
    return range.min == null && range.max == null;
  }
  return false;
}

/**
 * The filter for every column of a filterable `DataTable`. The filter value's
 * shape picks the test, so it follows the kind the panel wrote.
 */
export function columnFilterFn<TData>(
  row: Row<TData>,
  columnId: string,
  filter: unknown,
): boolean {
  const value = row.getValue(columnId);
  if (Array.isArray(filter))
    return readSelected(filter).includes(cellText(value));
  if (typeof filter === "object" && filter !== null) {
    const { min, max } = readRange(filter);
    if (typeof value !== "number") return false;
    if (min != null && value < min) return false;
    if (max != null && value > max) return false;
    return true;
  }
  return normalizeText(value).includes(normalizeText(filter));
}
columnFilterFn.autoRemove = isEmptyFilter;

/** The general search: any text or number cell contains the query. */
export function globalTextFilterFn<TData>(
  row: Row<TData>,
  columnId: string,
  query: unknown,
): boolean {
  const value = row.getValue(columnId);
  if (typeof value !== "string" && typeof value !== "number") return false;
  return normalizeText(value).includes(normalizeText(query));
}
globalTextFilterFn.autoRemove = isEmptyFilter;
