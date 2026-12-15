import { useMemo } from "react";
import { CircleSlash } from "lucide-react";
import { sort } from "remeda";
import type { RankPositionMatrixCell } from "@/serverFunctions/rank-tracking";
import { EmptyState } from "@/client/components/EmptyState";
import { Button } from "@/client/components/ui/button";
import type { ColumnDef } from "@tanstack/react-table";
import { DataTable, useDataTable } from "@/client/components/table/DataTable";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/client/components/ui/tooltip";
import { parseDbTimestamp } from "@/client/lib/db-timestamp";

/**
 * "By date" view: keyword rows × recent check columns, each cell the position
 * on that date with its change vs the previous check. This is the pivoted
 * history table users want for client reporting ("look — we won 5 positions").
 */
export function RankTrackingHistoryMatrix({
  cells,
  keywords,
  onClearFilters,
}: {
  cells: RankPositionMatrixCell[];
  keywords: { trackingKeywordId: string; keyword: string }[];
  onClearFilters: () => void;
}) {
  const { runs, cellByKeyword } = useMemo(() => buildMatrix(cells), [cells]);
  const columns = useMemo<ColumnDef<MatrixKeyword>[]>(
    () => [
      {
        id: "keyword",
        accessorKey: "keyword",
        header: "Palavra-chave",
        // Unconstrained keyword column absorbs the slack when only a few
        // check columns exist, so sparse history doesn't stretch oddly.
        meta: {
          headerClassName: "sticky left-0 z-10 w-full bg-card",
          cellClassName:
            "sticky left-0 z-10 bg-card font-medium whitespace-nowrap",
        },
      },
      ...runs.map((r, i): ColumnDef<MatrixKeyword> => {
        const cellOf = (kw: MatrixKeyword, runId: string) =>
          cellByKeyword.get(kw.trackingKeywordId)?.get(runId);
        return {
          id: r.runId,
          header: formatDate(r.checkedAt),
          // A keyword that wasn't checked has no position to sort or filter by.
          accessorFn: (kw) => cellOf(kw, r.runId)?.position ?? null,
          meta: {
            headerClassName: "w-24 text-right",
            cellClassName: "text-right",
            filter: { kind: "number" },
          },
          cell: ({ row }) => {
            // No cell at all means the keyword wasn't tracked yet.
            const cell = cellOf(row.original, r.runId);
            if (cell?.checked === false) return <NotCheckedCell />;
            const previous =
              i > 0
                ? (cellOf(row.original, runs[i - 1].runId)?.position ?? null)
                : undefined;
            return (
              <MatrixCell
                position={cell?.position ?? null}
                previous={previous}
              />
            );
          },
        };
      }),
    ],
    [runs, cellByKeyword],
  );
  const table = useDataTable({
    data: keywords,
    columns,
    withSorting: true,
    withFilters: true,
    getRowId: (kw) => kw.trackingKeywordId,
  });

  // The History view is only offered once the matrix has loaded at least two
  // runs, so only filters can leave this empty.
  if (keywords.length === 0) {
    return (
      <EmptyState
        kind="filtered"
        title="Nenhuma palavra-chave corresponde a estes filtros"
        description="Altere ou limpe os filtros para ver mais palavras-chave."
        action={
          <Button variant="outline" size="sm" onClick={onClearFilters}>
            Limpar filtros
          </Button>
        }
      />
    );
  }

  return (
    <DataTable
      table={table}
      searchPlaceholder="Buscar palavra-chave"
      empty={{ title: "Sem palavras-chave" }}
    />
  );
}

type MatrixKeyword = { trackingKeywordId: string; keyword: string };

function NotCheckedCell() {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          // An icon fits the numeric column.
          <span
            aria-label="Não verificado"
            className="inline-flex cursor-help align-middle text-muted-foreground"
          />
        }
      >
        <CircleSlash className="size-3.5" aria-hidden />
      </TooltipTrigger>
      <TooltipContent>
        Sem resultado do Google nesta verificação.
      </TooltipContent>
    </Tooltip>
  );
}

function MatrixCell({
  position,
  previous,
}: {
  position: number | null;
  previous: number | null | undefined;
}) {
  if (position === null) {
    return <span className="text-muted-foreground">—</span>;
  }
  // Only show a change arrow when both checks ranked (no subtracting through a
  // null, matching the rest of the rank-tracking UI).
  const change =
    previous != null && previous !== undefined ? previous - position : null;
  return (
    <span className="inline-flex items-center justify-end gap-1 font-mono text-xs">
      <span>{position}</span>
      {change != null && change > 0 && (
        <span className="text-success">▲{change}</span>
      )}
      {change != null && change < 0 && (
        <span className="text-warning">▼{-change}</span>
      )}
    </span>
  );
}

interface MatrixRun {
  runId: string;
  checkedAt: string;
}

/** Distinct completed runs in a matrix payload (= history columns). */
export function countMatrixRuns(cells: RankPositionMatrixCell[]): number {
  return new Set(cells.map((c) => c.runId)).size;
}

function buildMatrix(cells: RankPositionMatrixCell[]): {
  runs: MatrixRun[];
  cellByKeyword: Map<string, Map<string, RankPositionMatrixCell>>;
} {
  const runMap = new Map<string, string>(); // runId -> checkedAt
  const cellByKeyword = new Map<string, Map<string, RankPositionMatrixCell>>();
  for (const c of cells) {
    runMap.set(c.runId, c.checkedAt);
    let byRun = cellByKeyword.get(c.trackingKeywordId);
    if (!byRun) {
      byRun = new Map();
      cellByKeyword.set(c.trackingKeywordId, byRun);
    }
    byRun.set(c.runId, c);
  }
  const runs = sort(
    [...runMap.entries()].map(([runId, checkedAt]) => ({ runId, checkedAt })),
    (a, b) => a.checkedAt.localeCompare(b.checkedAt),
  );
  return { runs, cellByKeyword };
}

function formatDate(value: string): string {
  return parseDbTimestamp(value).toLocaleDateString("pt-BR", {
    month: "short",
    day: "numeric",
  });
}
