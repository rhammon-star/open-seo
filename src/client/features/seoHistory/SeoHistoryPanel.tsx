import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { reverse } from "remeda";
import { Line, LineChart } from "recharts";
import { QueryError } from "@/client/components/QueryState";
import {
  ChartGrid,
  ChartXAxis,
  ChartYAxis,
} from "@/client/components/ChartAxes";
import { Badge } from "@/client/components/ui/badge";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/client/components/ui/chart";
import { Input } from "@/client/components/ui/input";
import { Spinner } from "@/client/components/ui/spinner";
import type { ColumnDef } from "@tanstack/react-table";
import { DataTable, useDataTable } from "@/client/components/table/DataTable";
import { getSeoHistory } from "@/serverFunctions/seoHistory";
import {
  addDays,
  daysBetweenInclusive,
  type SeoHistoryRow,
  type SeoHistorySource,
  type SeoHistorySourceStatus,
} from "@/shared/seoHistory";
import { GSC_DEVICES } from "@/types/schemas/search-performance";
import {
  SEO_HISTORY_RANGES,
  type SeoHistoryInput,
} from "@/types/schemas/seoHistory";

const RANGE_LABELS: Record<(typeof SEO_HISTORY_RANGES)[number], string> = {
  last_28_days: "Últimos 28 dias",
  last_3_months: "Últimos 3 meses",
  last_6_months: "Últimos 6 meses",
  last_12_months: "Últimos 12 meses",
  last_16_months: "Últimos 16 meses",
};

const DEVICE_LABELS = {
  DESKTOP: "Desktop",
  MOBILE: "Celular",
  TABLET: "Tablet",
} as const;

const STATUS_LABELS: Record<SeoHistorySourceStatus, string> = {
  available: "Com dados",
  no_data: "Sem dados no período",
  not_connected: "Não conectado",
  needs_filter: "Requer filtro",
  not_applicable: "Não se aplica",
};

const SELECT_CLASS =
  "h-8 rounded-md border border-border bg-background px-2 text-sm";

const CHART_CONFIG: ChartConfig = {
  clicks: { label: "Cliques (GSC)", color: "var(--chart-1)" },
  position: { label: "Posição (rastreamento)", color: "var(--chart-2)" },
};

function formatDate(date: string): string {
  const [year, month, day] = date.split("-");
  return `${day}/${month}/${year}`;
}

/** Eixo contínuo do período: dias sem dado ficam nulos (lacuna), nunca zero. */
function buildChartData(
  rows: SeoHistoryRow[],
  range: { startDate: string; endDate: string },
) {
  const byDate = new Map(rows.map((row) => [row.date, row]));
  const total = daysBetweenInclusive(range.startDate, range.endDate);
  return Array.from({ length: total }, (_, i) => {
    const date = addDays(range.startDate, i);
    const row = byDate.get(date);
    return {
      date,
      clicks: row?.gsc?.clicks ?? null,
      position: row?.rank?.position ?? null,
    };
  });
}

function SourceCard({ source }: { source: SeoHistorySource }) {
  const { coverage } = source;
  return (
    <div className="space-y-1 rounded-lg border border-border p-3 text-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium">{source.label}</span>
        <Badge size="sm">{STATUS_LABELS[source.status]}</Badge>
      </div>
      {coverage && coverage.firstDate && coverage.lastDate ? (
        <>
          <p>
            Dados reais de {formatDate(coverage.firstDate)} a{" "}
            {formatDate(coverage.lastDate)}: {coverage.daysWithData} de{" "}
            {coverage.daysInRange} dias do período.
          </p>
          {coverage.daysBeforeFirstData > 0 ? (
            <p className="text-muted-foreground">
              {coverage.daysBeforeFirstData} dias antes da primeira coleta, sem
              dado (não são zeros).
            </p>
          ) : null}
          {coverage.gaps.length > 0 ? (
            <p className="text-muted-foreground">
              {coverage.gaps.length} lacunas, a maior com{" "}
              {Math.max(...coverage.gaps.map((gap) => gap.days))} dias.
            </p>
          ) : null}
        </>
      ) : null}
      {source.note ? (
        <p className="text-xs text-muted-foreground">{source.note}</p>
      ) : null}
    </div>
  );
}

const dash = "—";

const numberRight = {
  headerClassName: "text-right",
  cellClassName: "text-right",
};

const historyColumns: ColumnDef<SeoHistoryRow>[] = [
  {
    id: "date",
    header: "Data",
    accessorFn: (row) => row.date,
    cell: ({ row }) => formatDate(row.original.date),
    meta: { filter: { kind: "text" } },
  },
  {
    id: "clicks",
    header: "Cliques (GSC)",
    accessorFn: (row) => row.gsc?.clicks ?? null,
    cell: ({ row }) => row.original.gsc?.clicks ?? dash,
    meta: { ...numberRight, filter: { kind: "number" } },
  },
  {
    id: "impressions",
    header: "Impressões (GSC)",
    accessorFn: (row) => row.gsc?.impressions ?? null,
    cell: ({ row }) => row.original.gsc?.impressions ?? dash,
    meta: { ...numberRight, filter: { kind: "number" } },
  },
  {
    id: "gscPosition",
    header: "Posição média (GSC)",
    accessorFn: (row) => row.gsc?.position ?? null,
    cell: ({ row }) =>
      row.original.gsc ? row.original.gsc.position.toFixed(1) : dash,
    meta: { ...numberRight, filter: { kind: "number" } },
  },
  {
    id: "rankPosition",
    header: "Posição (rastreamento)",
    accessorFn: (row) => row.rank?.position ?? null,
    cell: ({ row: { original: row } }) =>
      row.rank ? (row.rank.position ?? "fora do topo verificado") : dash,
    meta: { ...numberRight, filter: { kind: "number" } },
  },
  {
    id: "audit",
    header: "Auditoria",
    accessorFn: (row) =>
      row.audit
        ? `HTTP ${row.audit.statusCode ?? "?"}, ${
            row.audit.isIndexable ? "indexável" : "não indexável"
          }, ${row.audit.wordCount} palavras`
        : null,
    cell: ({ getValue }) => getValue<string | null>() ?? dash,
  },
];

function HistoryTable({ rows }: { rows: SeoHistoryRow[] }) {
  // Newest first until a column is sorted.
  const data = useMemo(() => reverse(rows), [rows]);
  const table = useDataTable({
    data,
    columns: historyColumns,
    withSorting: true,
    withFilters: true,
    getRowId: (row) => row.date,
  });
  if (rows.length === 0) {
    return (
      <p className="p-4 text-sm text-muted-foreground">
        Nenhum dado coletado para estes filtros no período.
      </p>
    );
  }
  return (
    <DataTable
      table={table}
      searchPlaceholder="Buscar auditoria"
      empty={{ title: "Nenhum dado" }}
    />
  );
}

export function SeoHistoryPanel({ projectId }: { projectId: string }) {
  const [url, setUrl] = useState("");
  const [term, setTerm] = useState("");
  const [dateRange, setDateRange] =
    useState<(typeof SEO_HISTORY_RANGES)[number]>("last_3_months");
  const [device, setDevice] = useState<SeoHistoryInput["device"]>();
  const [country, setCountry] = useState("");

  const normalizedCountry = country.trim().toLowerCase();
  const filters = {
    dateRange,
    ...(url.trim() ? { url: url.trim() } : {}),
    ...(term.trim() ? { term: term.trim() } : {}),
    ...(device ? { device } : {}),
    ...(normalizedCountry.length === 3 ? { country: normalizedCountry } : {}),
  };
  const query = useQuery({
    queryKey: ["seoHistory", projectId, filters],
    queryFn: () => getSeoHistory({ data: { projectId, ...filters } }),
  });
  const data = query.data;

  return (
    <div className="space-y-4 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          className="w-72"
          placeholder="URL exata da página"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
        />
        <Input
          className="w-56"
          placeholder="Termo (consulta) exato"
          value={term}
          onChange={(event) => setTerm(event.target.value)}
        />
        <select
          className={SELECT_CLASS}
          aria-label="Período"
          value={dateRange}
          onChange={(event) => {
            const next = SEO_HISTORY_RANGES.find(
              (range) => range === event.target.value,
            );
            if (next) setDateRange(next);
          }}
        >
          {SEO_HISTORY_RANGES.map((range) => (
            <option key={range} value={range}>
              {RANGE_LABELS[range]}
            </option>
          ))}
        </select>
        <select
          className={SELECT_CLASS}
          aria-label="Dispositivo"
          value={device ?? ""}
          onChange={(event) =>
            setDevice(GSC_DEVICES.find((d) => d === event.target.value))
          }
        >
          <option value="">Todos os dispositivos</option>
          {GSC_DEVICES.map((d) => (
            <option key={d} value={d}>
              {DEVICE_LABELS[d]}
            </option>
          ))}
        </select>
        <Input
          className="w-36"
          placeholder="País (ex.: bra)"
          maxLength={3}
          value={country}
          onChange={(event) => setCountry(event.target.value)}
        />
        {query.isFetching ? (
          <Spinner className="size-4 text-muted-foreground" />
        ) : null}
      </div>

      {query.isError ? (
        <QueryError
          error={query.error}
          fallback="Falha ao carregar o histórico de SEO"
          onRetry={() => void query.refetch()}
          isRetrying={query.isFetching}
        />
      ) : null}

      {data ? (
        <>
          <div className="grid gap-3 md:grid-cols-3">
            {data.sources.map((source) => (
              <SourceCard key={source.key} source={source} />
            ))}
          </div>
          <ChartContainer config={CHART_CONFIG} className="h-56">
            <LineChart
              data={buildChartData(data.rows, data.range)}
              margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
            >
              <ChartGrid />
              <ChartXAxis dataKey="date" tickFormatter={formatDate} />
              <ChartYAxis yAxisId="clicks" allowDecimals={false} />
              <ChartYAxis
                yAxisId="position"
                orientation="right"
                reversed
                allowDecimals={false}
              />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Line
                yAxisId="clicks"
                dataKey="clicks"
                stroke="var(--color-clicks)"
                strokeWidth={2}
                dot={{ r: 2 }}
                connectNulls={false}
                isAnimationActive={false}
              />
              <Line
                yAxisId="position"
                dataKey="position"
                stroke="var(--color-position)"
                strokeWidth={2}
                dot={{ r: 2 }}
                connectNulls={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ChartContainer>
          <HistoryTable rows={data.rows} />
        </>
      ) : null}
    </div>
  );
}
