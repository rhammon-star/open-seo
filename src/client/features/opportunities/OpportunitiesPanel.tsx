import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowUpDown, Info, Package, Sparkles } from "lucide-react";
import { CardShell } from "@/client/components/CardShell";
import { QueryState } from "@/client/components/QueryState";
import { SkeletonTableRows } from "@/client/components/SkeletonPresets";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Button } from "@/client/components/ui/button";
import {
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
} from "@/client/components/ui/table";
import { OpportunityRow } from "@/client/features/opportunities/OpportunityRow";
import { getProjectOpportunities } from "@/serverFunctions/opportunities";
import {
  OPPORTUNITY_ACTION_LABELS,
  OPPORTUNITY_SORT_LABELS,
  filterOpportunityItems,
  formatOpportunityCurrency,
  sortOpportunityItems,
  type OpportunityActionFilter,
} from "@/shared/opportunities";
import {
  OPPORTUNITY_ACTIONS,
  OPPORTUNITY_SORT_MODES,
  type OpportunityRevenueSummary,
  type OpportunitySortBy,
} from "@/types/schemas/opportunities";

function RevenueSummaryBanner({
  summary,
}: {
  summary: OpportunityRevenueSummary;
}) {
  if (summary.status !== "ready" || !summary.currencyCode) return null;
  const currency = summary.currencyCode;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/30 px-3 py-2 text-xs">
      <div className="flex flex-wrap items-center gap-3">
        <span>
          <strong className="text-foreground">Estimativa incremental:</strong>{" "}
          {summary.totalEstimatedRevenue ? (
            <span className="tabular-nums font-medium text-foreground">
              +
              {formatOpportunityCurrency(
                summary.totalEstimatedRevenue.min,
                currency,
              )}{" "}
              a +
              {formatOpportunityCurrency(
                summary.totalEstimatedRevenue.max,
                currency,
              )}
              /mês (base +
              {formatOpportunityCurrency(
                summary.totalEstimatedRevenue.base,
                currency,
              )}
              )
            </span>
          ) : (
            <span className="text-muted-foreground">Sem projeção ativa</span>
          )}
        </span>
        <span className="text-muted-foreground">
          <strong className="text-foreground/80">
            Observado no período ({summary.periodStart} a {summary.periodEnd}):
          </strong>{" "}
          {summary.totalObservedRevenue !== null
            ? formatOpportunityCurrency(summary.totalObservedRevenue, currency)
            : "—"}
        </span>
      </div>
      <span className="text-muted-foreground">
        Moeda: {currency} · {summary.ga4MatchedOpportunities} URL(s) GA4
        {summary.deduplicatedCount > 0
          ? ` · ${summary.deduplicatedCount} duplicidade(s) evitada(s)`
          : ""}
      </span>
    </div>
  );
}

export function OpportunitiesPanel({ projectId }: { projectId: string }) {
  const [actionFilter, setActionFilter] =
    useState<OpportunityActionFilter>("all");
  const [onlyWithProduct, setOnlyWithProduct] = useState(false);
  const [sortBy, setSortBy] = useState<OpportunitySortBy>("seo_priority");

  const query = useQuery({
    queryKey: ["projectOpportunities", projectId, sortBy],
    queryFn: () =>
      getProjectOpportunities({
        data: { projectId, limit: 30, sortBy },
      }),
    placeholderData: keepPreviousData,
    staleTime: 5 * 60_000,
    retry: false,
  });

  return (
    <CardShell
      title="Oportunidades priorizadas por página e produto"
      icon={<Sparkles className="size-4 text-primary" />}
      action={
        <span className="text-xs text-muted-foreground">
          Demanda 45% · Chance 35% · Confiança 20%
        </span>
      }
    >
      <QueryState
        query={query}
        loading={<SkeletonTableRows rows={4} columns={6} />}
        errorFallback="Não foi possível carregar as oportunidades priorizadas"
      >
        {(report) => {
          const totalCount = report.items.length;
          const productCount = report.items.filter(
            (i) => i.product !== null,
          ).length;
          const filtered = filterOpportunityItems(report.items, {
            action: actionFilter,
            onlyWithProduct,
          });
          const visibleItems = sortOpportunityItems(filtered, sortBy);

          return (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    type="button"
                    size="xs"
                    variant={actionFilter === "all" ? "default" : "outline"}
                    onClick={() => setActionFilter("all")}
                  >
                    Todas ({totalCount})
                  </Button>
                  {OPPORTUNITY_ACTIONS.map((action) => (
                    <Button
                      key={action}
                      type="button"
                      size="xs"
                      variant={actionFilter === action ? "default" : "outline"}
                      onClick={() => setActionFilter(action)}
                    >
                      {OPPORTUNITY_ACTION_LABELS[action]} (
                      {report.counts[action]})
                    </Button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                    <ArrowUpDown className="size-3" />
                    Ordenar:
                  </span>
                  {OPPORTUNITY_SORT_MODES.map((mode) => (
                    <Button
                      key={mode}
                      type="button"
                      size="xs"
                      variant={sortBy === mode ? "secondary" : "outline"}
                      onClick={() => setSortBy(mode)}
                    >
                      {OPPORTUNITY_SORT_LABELS[mode]}
                    </Button>
                  ))}
                  {productCount > 0 ? (
                    <Button
                      type="button"
                      size="xs"
                      variant={onlyWithProduct ? "secondary" : "outline"}
                      onClick={() => setOnlyWithProduct((prev) => !prev)}
                    >
                      <Package className="size-3.5" />
                      Apenas com produto ({productCount})
                    </Button>
                  ) : null}
                </div>
              </div>

              <RevenueSummaryBanner summary={report.revenueSummary} />

              {report.limitations.length > 0 ? (
                <Alert variant="info">
                  <Info />
                  <AlertDescription className="text-foreground">
                    <ul className="list-disc space-y-0.5 pl-4 text-xs">
                      {report.limitations.map((limitation) => (
                        <li key={limitation}>{limitation}</li>
                      ))}
                    </ul>
                  </AlertDescription>
                </Alert>
              ) : null}

              {visibleItems.length > 0 ? (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Prioridade e ação</TableHead>
                        <TableHead>Termo e produto</TableHead>
                        <TableHead>Fatores da nota</TableHead>
                        <TableHead>Receita incremental e observada</TableHead>
                        <TableHead>Página sugerida e auditoria</TableHead>
                        <TableHead>Concorrente</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {visibleItems.map((item) => (
                        <OpportunityRow key={item.key} item={item} />
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : totalCount > 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  Nenhuma oportunidade corresponde aos filtros selecionados.
                </p>
              ) : (
                <div className="flex flex-col items-center justify-center gap-3 py-8 text-center">
                  <Sparkles className="size-7 text-muted-foreground" />
                  <div className="space-y-1">
                    <h3 className="font-medium">
                      Ainda sem oportunidades priorizadas em cache
                    </h3>
                    <p className="max-w-lg text-sm text-muted-foreground">
                      Este painel cruza sinais já coletados de lacunas de
                      palavras-chave, canibalização, dificuldade pessoal e
                      auditoria do site — sem disparar consultas pagas
                      automaticamente.
                    </p>
                  </div>
                  <div className="flex flex-wrap justify-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      nativeButton={false}
                      render={
                        <Link to="/p/$projectId/audit" params={{ projectId }} />
                      }
                    >
                      Abrir auditoria do site
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      nativeButton={false}
                      render={
                        <Link
                          to="/p/$projectId/domain"
                          params={{ projectId }}
                        />
                      }
                    >
                      Comparar concorrentes
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      nativeButton={false}
                      render={
                        <Link
                          to="/p/$projectId/settings"
                          params={{ projectId }}
                        />
                      }
                    >
                      Configurar concorrentes
                    </Button>
                  </div>
                </div>
              )}
            </div>
          );
        }}
      </QueryState>
    </CardShell>
  );
}
