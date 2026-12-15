import { useQuery } from "@tanstack/react-query";
import { Info } from "lucide-react";
import type { ColumnDef } from "@tanstack/react-table";
import { useState } from "react";
import { Bar, BarChart, ReferenceLine } from "recharts";
import { CardShell } from "@/client/components/CardShell";
import {
  ChartGrid,
  ChartXAxis,
  ChartYAxis,
} from "@/client/components/ChartAxes";
import { QueryState } from "@/client/components/QueryState";
import { SafeExternalLink } from "@/client/components/SafeExternalLink";
import { SkeletonTableRows } from "@/client/components/SkeletonPresets";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/client/components/ui/chart";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/client/components/ui/dialog";
import { DataTable, useDataTable } from "@/client/components/table/DataTable";
import { getContentDecay } from "@/serverFunctions/contentDecay";
import type { DecayCause, DecayPage } from "@/types/schemas/contentDecay";

const CAUSE_LABELS: Record<DecayCause, string> = {
  lost_position: "Perdeu posição",
  ctr_dropped: "CTR caiu",
  less_demand: "Menos buscas (sazonal/demanda)",
};
const chartConfig: ChartConfig = {
  clicks: { label: "Cliques", color: "#2563eb" },
};
const fmtDate = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("pt-BR");

/** Pages losing clicks for weeks, with the size of the loss and its likely cause. */
export function ContentDecayPage({ projectId }: { projectId: string }) {
  const [selected, setSelected] = useState<DecayPage | null>(null);
  const query = useQuery({
    queryKey: ["contentDecay", projectId],
    queryFn: () => getContentDecay({ data: { projectId } }),
    staleTime: 10 * 60_000,
    retry: false,
  });
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-5 p-4 md:p-6">
      <div>
        <h1 className="text-xl font-semibold">Conteúdo em queda</h1>
        <p className="text-sm text-muted-foreground">
          Páginas que perderam pelo menos 20% dos cliques (e 20 cliques) nos
          últimos 90 dias em relação aos 90 anteriores, com queda sustentada por
          2 semanas ou mais. Dados do Search Console.
        </p>
      </div>
      <QueryState
        query={query}
        loading={<SkeletonTableRows rows={6} columns={7} />}
        errorFallback="Não foi possível carregar o conteúdo em queda"
      >
        {(data) => (
          <>
            {data.status !== "ready" && (
              <Alert variant="info">
                <Info />
                <AlertDescription className="text-foreground">
                  {data.status === "not_connected"
                    ? "Search Console não conectado: conecte-o para detectar páginas em queda."
                    : "Não foi possível consultar o Search Console agora."}
                </AlertDescription>
              </Alert>
            )}
            {data.status === "ready" && (
              <CardShell
                title={`Páginas em queda (${fmtDate(data.period.start)} a ${fmtDate(data.period.end)})`}
              >
                {data.pages.length ? (
                  <DecayTable pages={data.pages} onOpen={setSelected} />
                ) : (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    Nenhuma página com queda sustentada neste período.
                  </p>
                )}
              </CardShell>
            )}
          </>
        )}
      </QueryState>
      <DecayDetail page={selected} onClose={() => setSelected(null)} />
    </div>
  );
}

const num = "text-right tabular-nums";
const right = { headerClassName: "text-right", cellClassName: num };
const columns: ColumnDef<DecayPage>[] = [
  {
    accessorKey: "url",
    header: "Página",
    meta: { filter: { kind: "text" }, cellClassName: "max-w-xs truncate" },
    cell: ({ row }) => <span title={row.original.url}>{row.original.url}</span>,
  },
  {
    accessorKey: "clicksNow",
    header: "Cliques",
    meta: { filter: { kind: "number" }, ...right },
    cell: ({ row }) =>
      `${row.original.clicksBefore} → ${row.original.clicksNow}`,
  },
  {
    accessorKey: "changePercent",
    header: "Variação",
    meta: {
      filter: { kind: "number" },
      headerClassName: "text-right",
      cellClassName: `${num} text-destructive`,
    },
    cell: ({ row }) => `${row.original.changePercent}%`,
  },
  {
    accessorKey: "clicksLost",
    header: "Perdidos",
    meta: { filter: { kind: "number" }, ...right },
  },
  {
    accessorKey: "positionNow",
    header: "Posição",
    meta: { filter: { kind: "number" }, ...right },
    cell: ({ row }) =>
      `${row.original.positionBefore} → ${row.original.positionNow}`,
  },
  {
    id: "cause",
    header: "Causa",
    // Sorts and filters by the label the user sees.
    accessorFn: (page) => CAUSE_LABELS[page.cause],
    meta: {
      filter: {
        kind: "select",
        options: Object.values(CAUSE_LABELS).map((label) => ({
          value: label,
          label,
        })),
      },
    },
  },
  {
    accessorKey: "startedAt",
    header: "Início",
    enableColumnFilter: false,
    cell: ({ row }) => fmtDate(row.original.startedAt),
  },
];

function DecayTable({
  pages,
  onOpen,
}: {
  pages: DecayPage[];
  onOpen: (page: DecayPage) => void;
}) {
  const table = useDataTable({
    data: pages,
    columns,
    getRowId: (page) => page.url,
    withSorting: true,
    withFilters: true,
  });
  return (
    <DataTable
      table={table}
      searchPlaceholder="Buscar página"
      onRowClick={(row) => onOpen(row.original)}
      empty={{ title: "Nenhuma página com queda sustentada neste período." }}
    />
  );
}

function DecayDetail({
  page,
  onClose,
}: {
  page: DecayPage | null;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={page !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-w-2xl">
        {page && (
          <>
            <DialogHeader>
              <DialogTitle className="break-all text-base">
                {page.url}
              </DialogTitle>
              <DialogDescription>
                {CAUSE_LABELS[page.cause]} · queda desde{" "}
                {fmtDate(page.startedAt)}
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-4 text-sm">
              <div>
                <p className="mb-1 text-xs font-medium text-muted-foreground">
                  Cliques por semana (linha: média semanal anterior)
                </p>
                <ChartContainer
                  config={chartConfig}
                  className="h-[200px]"
                  aria-label="Cliques por semana"
                >
                  <BarChart
                    data={page.weekly}
                    margin={{ left: 0, right: 12, top: 8, bottom: 0 }}
                  >
                    <ChartGrid />
                    <ChartXAxis
                      dataKey="weekStart"
                      tickFormatter={(v: string) => fmtDate(v).slice(0, 5)}
                    />
                    <ChartYAxis />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <ReferenceLine
                      y={page.baselineWeekly}
                      strokeDasharray="4 4"
                    />
                    <Bar dataKey="clicks" fill="var(--color-clicks)" />
                  </BarChart>
                </ChartContainer>
              </div>
              <div>
                <p className="mb-1 text-xs font-medium text-muted-foreground">
                  Consultas que mais perderam cliques
                </p>
                {page.topLostQueries.length ? (
                  <ul className="space-y-1">
                    {page.topLostQueries.map((q) => (
                      <li key={q.query} className="flex justify-between gap-3">
                        <span>{q.query}</span>
                        <span className="tabular-nums text-muted-foreground">
                          {q.clicksBefore} → {q.clicksNow}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-muted-foreground">
                    Sem dados por consulta.
                  </p>
                )}
              </div>
              <SafeExternalLink
                url={page.url}
                label="Abrir página"
                className="text-primary underline"
              />
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
