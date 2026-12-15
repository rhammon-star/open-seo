import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Info, TriangleAlert } from "lucide-react";
import { cn } from "cn";
import { SegmentedToggle } from "@/client/components/SegmentedToggle";
import { Skeleton } from "@/client/components/ui/skeleton";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import type { ColumnDef } from "@tanstack/react-table";
import { DataTable, useDataTable } from "@/client/components/table/DataTable";
import type { AiEngine, AiTrend, AiTrendMetric } from "@/shared/ai-visibility";
import { EngineLabel } from "./EngineLabel";
import { trendSeries, VisibilityTrendChart } from "./VisibilityTrendChart";
import {
  AiQueryError,
  aiEngineLabelPt,
  aiTrendQueryOptions,
  DEFAULT_AI_TREND_DAYS,
} from "./shared";

const periods = [
  { value: "7", icon: null, label: "7d" },
  { value: "28", icon: null, label: "28d" },
  { value: "90", icon: null, label: "90d" },
];

const rate = (value: number | null) =>
  value === null ? "—" : `${Math.round(value)}%`;

function notice(trend: AiTrend, collecting: boolean) {
  const { days } = trend;
  switch (trend.comparison) {
    case "incomplete":
      return `Menos de 90% das respostas planejadas foram coletadas em um dos períodos, portanto nenhuma variação é exibida. Coletas com falha nunca contam como perda de visibilidade.`;
    case "scope_changed":
      return `Nenhum prompt e mecanismo tem respostas para o mesmo mercado e marca em ambos os períodos. O escopo monitorado foi alterado, portanto os períodos não podem ser comparados.`;
    case "no_data":
      return collecting
        ? "Coletando respostas. A visibilidade aparece aqui quando a execução terminar."
        : `Não há execuções concluídas nos últimos ${days} dias.`;
    default:
      return null;
  }
}

/** The trend panel inside the Prompt tracking card, laid out like rank tracking's overview. */
export function VisibilityTrend({
  projectId,
  collecting,
}: {
  projectId: string;
  collecting: boolean;
}) {
  const [days, setDays] = useState(DEFAULT_AI_TREND_DAYS);
  const query = useQuery(aiTrendQueryOptions(projectId, days));
  const trend = query.data;
  const message = trend && notice(trend, collecting);
  // Incomplete collection and a changed scope need attention; missing history does not.
  const warning =
    trend?.comparison === "incomplete" || trend?.comparison === "scope_changed";
  return (
    <div className="px-4 pt-2 pb-6">
      <section className="space-y-3 rounded-lg border border-border p-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-medium">
            Visibilidade ao longo do tempo
          </h2>
          <SegmentedToggle
            showLabels
            items={periods}
            value={String(days)}
            onChange={(next) =>
              setDays(next === "90" ? 90 : next === "28" ? 28 : 7)
            }
          />
        </div>
        {query.isError && (
          <AiQueryError
            error={query.error}
            retry={() => {
              void query.refetch();
            }}
          />
        )}
        {query.isPending && <Skeleton className="h-[220px] w-full" />}
        {trend && (
          <>
            {trend.current.coverage.runs > 0 && (
              <>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap gap-x-3 gap-y-1">
                    {trendSeries.map((series) => (
                      <span
                        key={series.key}
                        className="inline-flex items-center gap-1 text-[11px] text-muted-foreground"
                      >
                        <span
                          className="size-2 rounded-sm"
                          style={{ backgroundColor: series.color }}
                        />
                        {series.label}
                      </span>
                    ))}
                  </div>
                  <VisibilityTrendChart trend={trend} />
                </div>
                <TrendSummary trend={trend} />
              </>
            )}
            {message && (
              <Alert variant={warning ? "warning" : "info"}>
                {warning ? <TriangleAlert /> : <Info />}
                <AlertDescription>{message}</AlertDescription>
              </Alert>
            )}
          </>
        )}
      </section>
    </div>
  );
}

function Change({ metric }: { metric: AiTrendMetric }) {
  if (metric.change === null) return null;
  const up = metric.change > 0;
  const down = metric.change < 0;
  return (
    <span
      className={cn(
        "text-sm whitespace-nowrap tabular-nums",
        up && "text-success",
        down && "text-destructive",
        !up && !down && "text-muted-foreground",
      )}
    >
      {up ? "▲ " : down ? "▼ " : ""}
      {Math.abs(metric.change).toFixed(1)}%
    </span>
  );
}

/**
 * Rates under the chart in the shared table, as on the Competitors page: all
 * engines first, then one row per engine.
 */
type SummaryRow = {
  key: string;
  name: string;
  engine: AiEngine | null;
  mentions: AiTrendMetric;
  citations: AiTrendMetric;
};

function metricColumn(
  key: "mentions" | "citations",
  header: string,
): ColumnDef<SummaryRow> {
  return {
    id: key,
    header,
    accessorFn: (row) => row[key].current,
    meta: { filter: { kind: "number" } },
    cell: ({ row: { original: row } }) => (
      <span className="flex items-baseline gap-2 tabular-nums">
        <span
          className={cn(
            row.key === "all" ? "text-lg font-semibold" : "font-medium",
          )}
        >
          {rate(row[key].current)}
        </span>
        <Change metric={row[key]} />
      </span>
    ),
  };
}

const summaryColumns: ColumnDef<SummaryRow>[] = [
  {
    accessorKey: "name",
    header: "Mecanismo",
    cell: ({ row: { original: row } }) =>
      row.engine ? (
        <EngineLabel engine={row.engine} />
      ) : (
        <span className="font-medium">{row.name}</span>
      ),
  },
  metricColumn("mentions", "Menções à marca"),
  metricColumn("citations", "Citações próprias"),
];

/**
 * Rates under the chart in the shared table, as on the Competitors page: all
 * engines first, then one row per engine.
 */
function TrendSummary({ trend }: { trend: AiTrend }) {
  const rows: SummaryRow[] = [
    {
      key: "all",
      name: "Todos os mecanismos",
      engine: null,
      mentions: trend.mentions,
      citations: trend.citations,
    },
    ...(trend.engines.length > 1
      ? trend.engines.map((row) => ({
          key: row.engine,
          name: aiEngineLabelPt(row.engine),
          engine: row.engine,
          mentions: row.mentions,
          citations: row.citations,
        }))
      : []),
  ];
  const table = useDataTable({
    data: rows,
    columns: summaryColumns,
    withSorting: true,
    withFilters: true,
    getRowId: (row) => row.key,
  });
  return (
    <DataTable
      table={table}
      searchPlaceholder="Buscar mecanismo"
      empty={{ title: "Sem dados" }}
    />
  );
}
