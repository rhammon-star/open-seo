import type { ColumnDef } from "@tanstack/react-table";
import { Badge } from "@/client/components/ui/badge";
import { DataTable, useDataTable } from "@/client/components/table/DataTable";
import type { getGoogleAiSearchReport } from "@/serverFunctions/googleAiSearch";

export type Report = Extract<
  Awaited<ReturnType<typeof getGoogleAiSearchReport>>,
  { connected: true }
>;
export type Split = Report["totals"];
type PageRow = Report["pages"][number];

export const number = (value: number) =>
  Math.round(value).toLocaleString("pt-BR");
export const percent = (value: number) =>
  `${(value * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;

function pathOf(url: string) {
  try {
    return new URL(url).pathname;
  } catch {
    return url;
  }
}

export function Empty({ children }: { children: string }) {
  return (
    <p className="py-6 text-center text-sm text-muted-foreground">{children}</p>
  );
}

const right = {
  filter: { kind: "number" },
  headerClassName: "text-right",
  cellClassName: "text-right",
} as const;

function pageColumn<
  T extends { key: string; nonCommercial: boolean },
>(): ColumnDef<T> {
  return {
    accessorKey: "key",
    header: "Página",
    meta: { filter: { kind: "text" }, cellClassName: "max-w-80 truncate" },
    cell: ({ row }) => (
      <>
        <a
          href={row.original.key}
          target="_blank"
          rel="noreferrer"
          className="hover:underline"
        >
          {pathOf(row.original.key)}
        </a>
        {row.original.nonCommercial && (
          <Badge variant="outline" className="ml-2">
            não comercial
          </Badge>
        )}
      </>
    ),
  };
}

function numberColumn<T>(
  accessorKey: keyof T & string,
  header: string,
  format: (value: number) => string,
): ColumnDef<T> {
  return {
    accessorKey,
    header,
    meta: right,
    cell: ({ getValue }) => format(getValue<number>()),
  };
}

const pagesColumns: ColumnDef<PageRow>[] = [
  pageColumn<PageRow>(),
  numberColumn("clicks", "Cliques", number),
  numberColumn("aiClicks", "Cliques IA", number),
  numberColumn("aiClickShare", "% IA", percent),
  numberColumn("impressions", "Impressões", number),
  numberColumn("aiCtr", "CTR IA", percent),
  numberColumn("restCtr", "CTR restante", percent),
];

export function PagesTable({ pages }: { pages: PageRow[] }) {
  const table = useDataTable({
    data: pages,
    columns: pagesColumns,
    getRowId: (page) => page.key,
    withSorting: true,
    withFilters: true,
  });
  return (
    <DataTable
      table={table}
      searchPlaceholder="Buscar página"
      empty={{ title: "Sem páginas no período." }}
    />
  );
}

type GapRow = Report["lowCtrInAi"][number];

const gapColumns: ColumnDef<GapRow>[] = [
  pageColumn<GapRow>(),
  numberColumn("aiImpressions", "Impressões IA", number),
  numberColumn("aiImpressionShare", "% impressões IA", percent),
  numberColumn("aiCtr", "CTR IA", percent),
  numberColumn("restCtr", "CTR restante", percent),
  numberColumn(
    "ctrGapPoints",
    "Gap",
    (value) =>
      `${value.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} p.p.`,
  ),
];

export function GapTable({ pages }: { pages: GapRow[] }) {
  const table = useDataTable({
    data: pages,
    columns: gapColumns,
    getRowId: (page) => page.key,
    withSorting: true,
    withFilters: true,
  });
  return (
    <DataTable
      table={table}
      searchPlaceholder="Buscar página"
      empty={{ title: "Sem páginas no período." }}
    />
  );
}

type SplitRow = Split & { key: string };

const splitColumns = (label: string): ColumnDef<SplitRow>[] => [
  {
    accessorKey: "key",
    header: label,
    meta: { filter: { kind: "text" } },
  },
  numberColumn("clicks", "Cliques", number),
  numberColumn("aiClicks", "Cliques IA", number),
  numberColumn("aiClickShare", "% IA", percent),
  numberColumn("aiCtr", "CTR IA", percent),
  numberColumn("restCtr", "CTR restante", percent),
];

export function SplitTable({
  label,
  rows,
}: {
  label: string;
  rows: SplitRow[];
}) {
  const table = useDataTable({
    data: rows,
    columns: splitColumns(label),
    getRowId: (row) => row.key,
    withSorting: true,
    withFilters: true,
  });
  return (
    <DataTable
      table={table}
      searchPlaceholder={`Buscar ${label.toLowerCase()}`}
      empty={{ title: "Sem dados no período." }}
    />
  );
}
