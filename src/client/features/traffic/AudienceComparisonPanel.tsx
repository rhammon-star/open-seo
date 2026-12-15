import { useMemo } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { DataTable, useDataTable } from "@/client/components/table/DataTable";
import { AUDIENCE_METRICS } from "@/types/schemas/traffic";
import {
  AUDIENCE_CELL_STATUS_LABELS,
  AUDIENCE_METRIC_DEFINITIONS,
  AUDIENCE_METRIC_LABELS,
  AUDIENCE_UNAVAILABLE_NOTE,
  buildAudienceComparison,
  formatAudienceCell,
} from "@/shared/traffic";

type Props = { domain: string };

type AudienceRow = { metric: (typeof AUDIENCE_METRICS)[number]; index: number };

const AUDIENCE_ROWS: AudienceRow[] = AUDIENCE_METRICS.map((metric, index) => ({
  metric,
  index,
}));

/** No licensed multichannel source is wired yet, so every domain renders as
 * unavailable; the comparison logic already guards missing data, zeros, small
 * samples and mismatched source/period once rows are supplied. */
export function AudienceComparisonPanel({ domain }: Props) {
  const comparison = useMemo(
    () => buildAudienceComparison([domain], []),
    [domain],
  );
  const columns = useMemo<ColumnDef<AudienceRow>[]>(
    () => [
      {
        id: "metric",
        header: "Métrica",
        accessorFn: (row) => AUDIENCE_METRIC_LABELS[row.metric],
      },
      ...comparison.map(
        (entry): ColumnDef<AudienceRow> => ({
          id: `domain:${entry.domain}`,
          header: entry.domain,
          accessorFn: (row) => formatAudienceCell(entry.cells[row.index]),
          meta: { cellClassName: "tabular-nums" },
          cell: ({ row }) => (
            <span
              title={
                AUDIENCE_CELL_STATUS_LABELS[
                  entry.cells[row.original.index].status
                ]
              }
            >
              {formatAudienceCell(entry.cells[row.original.index])}
            </span>
          ),
        }),
      ),
      {
        id: "definition",
        header: "Definição",
        accessorFn: (row) => AUDIENCE_METRIC_DEFINITIONS[row.metric],
        meta: { cellClassName: "text-xs text-muted-foreground" },
      },
    ],
    [comparison],
  );
  const table = useDataTable({
    data: AUDIENCE_ROWS,
    columns,
    withSorting: true,
    withFilters: true,
    getRowId: (row) => row.metric,
  });

  return (
    <div className="w-full rounded-lg border border-border p-3 space-y-2">
      <span className="text-sm font-medium">
        Comportamento e sobreposição de audiência
      </span>
      <DataTable table={table} empty={{ title: "Sem métricas" }} />
      <p className="text-xs text-muted-foreground">
        {AUDIENCE_UNAVAILABLE_NOTE}
      </p>
    </div>
  );
}
