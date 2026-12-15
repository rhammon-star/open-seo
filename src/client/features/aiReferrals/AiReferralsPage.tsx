import { useQuery } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Info, TriangleAlert } from "lucide-react";
import { CardShell } from "@/client/components/CardShell";
import { QueryState } from "@/client/components/QueryState";
import { SkeletonTableRows } from "@/client/components/SkeletonPresets";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { DataTable, useDataTable } from "@/client/components/table/DataTable";
import { getAiReferrals } from "@/serverFunctions/aiReferrals";

type Report = Extract<
  Awaited<ReturnType<typeof getAiReferrals>>,
  { connected: true }
>["report"];
type Row = Report["assistants"][number];

const ALERT_TEXT = {
  no_purchase_event: {
    title: "O evento purchase não foi registrado no período",
    todo: "Confira se a loja dispara o evento purchase (GTM ou plugin de e-commerce) na página de pedido concluído e se ele aparece no DebugView do GA4.",
  },
  key_events_without_transactions: {
    title: "Há eventos-chave, mas nenhuma transação",
    todo: "Verifique se o evento de compra está marcado como evento-chave e se envia transaction_id, value e currency.",
  },
  transactions_without_revenue: {
    title: "Há transações, mas a receita está zerada",
    todo: "Confira se o evento purchase envia o parâmetro value (valor do pedido) com a moeda correta.",
  },
} as const;

const number = new Intl.NumberFormat("pt-BR");

function delta(current: number, previous: number): string {
  if (previous === 0) return current > 0 ? "novo" : "sem variação";
  const change = ((current - previous) / previous) * 100;
  return `${change > 0 ? "+" : ""}${change.toFixed(0)}% vs. período anterior`;
}

/** Sessions from AI assistants (by assistant and landing page) and the health of GA4 e-commerce measurement. */
export function AiReferralsPage({ projectId }: { projectId: string }) {
  const query = useQuery({
    queryKey: ["aiReferrals", projectId],
    queryFn: () => getAiReferrals({ data: { projectId } }),
    retry: false,
  });

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-5 p-4 md:p-6">
      <div>
        <h1 className="text-xl font-semibold">Tráfego de IA</h1>
        <p className="text-sm text-muted-foreground">
          Visitas vindas de assistentes de IA (últimos 28 dias completos) e a
          saúde da medição do e-commerce no GA4.
        </p>
      </div>
      <QueryState
        query={query}
        loading={<SkeletonTableRows rows={6} columns={5} />}
        errorFallback="Não foi possível carregar o tráfego de IA"
      >
        {(data) =>
          data.connected ? (
            <ReportView report={data.report} />
          ) : (
            <p className="py-6 text-sm text-muted-foreground">
              Conecte o Google Analytics ao projeto para ver o tráfego de IA.
            </p>
          )
        }
      </QueryState>
    </div>
  );
}

function ReportView({ report }: { report: Report }) {
  const { totals, health } = report;
  const money = new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: report.currencyCode || "BRL",
  });
  const aiRevenue = report.assistants.reduce(
    (sum, a) => sum + a.purchaseRevenue,
    0,
  );
  return (
    <>
      <Alert variant="info">
        <Info />
        <AlertDescription className="text-foreground text-xs">
          O tráfego dos AI Overviews e do AI Mode do Google chega como google /
          organic e não aparece aqui.
        </AlertDescription>
      </Alert>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Sessões de IA"
          value={number.format(totals.sessions)}
          hint={delta(totals.sessions, totals.previousSessions)}
        />
        <Stat
          label="% do total de sessões"
          value={`${(totals.shareOfSessions * 100).toFixed(2)}%`}
          hint={`${number.format(totals.siteSessions)} sessões no site`}
        />
        <Stat label="Eventos-chave" value={number.format(totals.keyEvents)} />
        <Stat label="Receita" value={money.format(aiRevenue)} />
      </div>

      <CardShell title="Por assistente">
        <UsageTable
          firstColumn="Assistente"
          rows={report.assistants}
          money={money}
        />
      </CardShell>
      <CardShell title="Por página de entrada">
        <UsageTable
          firstColumn="Página"
          rows={report.landingPages}
          money={money}
        />
      </CardShell>
      <CardShell title="Saúde da medição">
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">
            Site todo no período: {number.format(health.keyEvents)}{" "}
            eventos-chave, {number.format(health.transactions)} transações,{" "}
            {number.format(health.purchaseEvents)} eventos purchase e{" "}
            {money.format(health.purchaseRevenue)} de receita.
          </p>
          {health.alerts.length === 0 ? (
            <p className="text-sm">
              Nenhum problema encontrado na medição de compras.
            </p>
          ) : (
            health.alerts.map((code) => (
              <Alert key={code} variant="warning">
                <TriangleAlert />
                <AlertDescription className="text-foreground">
                  <p className="text-sm font-medium">
                    {ALERT_TEXT[code].title}
                  </p>
                  <p className="text-xs">
                    O que verificar: {ALERT_TEXT[code].todo}
                  </p>
                </AlertDescription>
              </Alert>
            ))
          )}
        </div>
      </CardShell>
    </>
  );
}

function Stat({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
      {hint ? (
        <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

function UsageTable({
  firstColumn,
  rows,
  money,
}: {
  firstColumn: string;
  rows: Row[];
  money: Intl.NumberFormat;
}) {
  const right = {
    filter: { kind: "number" },
    headerClassName: "text-right",
    cellClassName: "text-right tabular-nums",
  } as const;
  const columns: ColumnDef<Row>[] = [
    {
      accessorKey: "name",
      header: firstColumn,
      meta: { filter: { kind: "text" }, cellClassName: "max-w-md truncate" },
    },
    {
      accessorKey: "sessions",
      header: "Sessões",
      meta: right,
      cell: ({ row }) => number.format(row.original.sessions),
    },
    {
      id: "engagement",
      header: "Engajamento",
      accessorFn: (row) =>
        row.sessions > 0 ? (row.engagedSessions / row.sessions) * 100 : null,
      meta: right,
      cell: ({ getValue }) => {
        const value = getValue<number | null>();
        return value === null ? "-" : `${value.toFixed(0)}%`;
      },
    },
    {
      accessorKey: "keyEvents",
      header: "Eventos-chave",
      meta: right,
      cell: ({ row }) => number.format(row.original.keyEvents),
    },
    {
      accessorKey: "purchaseRevenue",
      header: "Receita",
      meta: right,
      cell: ({ row }) => money.format(row.original.purchaseRevenue),
    },
  ];
  const table = useDataTable({
    data: rows,
    columns,
    getRowId: (row) => row.name,
    withSorting: true,
    withFilters: true,
  });
  return (
    <DataTable
      table={table}
      searchPlaceholder={`Buscar ${firstColumn.toLowerCase()}`}
      empty={{ title: "Nenhuma sessão vinda de assistentes de IA no período." }}
    />
  );
}
