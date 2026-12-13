import { Badge } from "@/client/components/ui/badge";
import {
  OPPORTUNITY_REVENUE_CONFIDENCE_LABELS,
  OPPORTUNITY_REVENUE_RATE_SOURCE_LABELS,
  formatOpportunityCurrency,
} from "@/shared/opportunities";
import type {
  OpportunityRevenue,
  OpportunityRevenueConfidence,
} from "@/types/schemas/opportunities";

const CONFIDENCE_VARIANT: Record<
  OpportunityRevenueConfidence,
  "success" | "warning" | "outline"
> = {
  high: "success",
  medium: "warning",
  low: "outline",
};

export function OpportunityRevenueCell({
  revenue,
}: {
  revenue: OpportunityRevenue | null;
}) {
  if (!revenue) {
    return (
      <span className="text-xs text-muted-foreground">
        Sem histórico GA4 de vendas nesta URL
      </span>
    );
  }

  const { estimate, observed, deduplication, currencyCode } = revenue;

  return (
    <div className="flex flex-col gap-1.5 text-xs">
      {deduplication?.isDuplicate ? (
        <div className="rounded-md border border-border bg-muted/40 px-2 py-1">
          <Badge variant="outline" size="sm">
            Vendas não duplicadas
          </Badge>
          {deduplication.reason ? (
            <p className="mt-1 text-[11px] text-muted-foreground">
              {deduplication.reason}
            </p>
          ) : null}
        </div>
      ) : estimate ? (
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-semibold tabular-nums text-foreground">
              +{formatOpportunityCurrency(estimate.revenue.base, currencyCode)}
              /mês
            </span>
            <Badge variant={CONFIDENCE_VARIANT[estimate.confidence]} size="sm">
              Confiança{" "}
              {OPPORTUNITY_REVENUE_CONFIDENCE_LABELS[estimate.confidence]}
            </Badge>
          </div>
          <span className="text-[11px] tabular-nums text-muted-foreground">
            Faixa estimada:{" "}
            {formatOpportunityCurrency(estimate.revenue.min, currencyCode)} –{" "}
            {formatOpportunityCurrency(estimate.revenue.max, currencyCode)} ·{" "}
            {currencyCode}
          </span>
          <span className="text-[11px] text-muted-foreground">
            Premissas (
            {OPPORTUNITY_REVENUE_RATE_SOURCE_LABELS[estimate.rateSource]}
            ): +{estimate.incrementalClicks.min.toLocaleString("pt-BR")} a +
            {estimate.incrementalClicks.max.toLocaleString("pt-BR")} cliques/mês
            · CVR {(estimate.conversionRate * 100).toFixed(1).replace(".", ",")}
            % · Ticket{" "}
            {formatOpportunityCurrency(estimate.averageTicket, currencyCode)}
          </span>
        </div>
      ) : (
        <span className="text-muted-foreground">
          Sem projeção incremental (sem transações suficientes na página)
        </span>
      )}

      {observed ? (
        <div className="border-t border-border/60 pt-1 text-[11px] text-muted-foreground">
          <span className="font-medium text-foreground/80">
            Observado ({observed.periodStart} a {observed.periodEnd}):
          </span>{" "}
          {formatOpportunityCurrency(observed.revenue, currencyCode)} ·{" "}
          {observed.transactions} trans. ·{" "}
          {observed.sessions.toLocaleString("pt-BR")} sessões
          {observed.gscClicks !== null && observed.gscImpressions !== null
            ? ` · GSC ${observed.gscClicks.toLocaleString("pt-BR")} cl. / ${observed.gscImpressions.toLocaleString("pt-BR")} impr.`
            : ""}
        </div>
      ) : null}
    </div>
  );
}
