import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  ExternalLink,
  Info,
  Package,
  Sparkles,
} from "lucide-react";
import { CardShell } from "@/client/components/CardShell";
import { QueryState } from "@/client/components/QueryState";
import { SkeletonTableRows } from "@/client/components/SkeletonPresets";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/client/components/ui/table";
import { getProjectOpportunities } from "@/serverFunctions/opportunities";
import {
  OPPORTUNITY_ACTION_LABELS,
  OPPORTUNITY_FACTOR_LABELS,
  OPPORTUNITY_PRODUCT_SOURCE_LABELS,
  OPPORTUNITY_SOURCE_LABELS,
  filterOpportunityItems,
  type OpportunityActionFilter,
} from "@/shared/opportunities";
import {
  OPPORTUNITY_ACTIONS,
  type OpportunityAction,
  type OpportunityItem,
} from "@/types/schemas/opportunities";

const ACTION_BADGE_VARIANT: Record<
  OpportunityAction,
  "info" | "warning" | "destructive"
> = {
  create: "info",
  improve: "warning",
  consolidate: "destructive",
};

function isHttpUrl(value: string): boolean {
  return value.startsWith("https://") || value.startsWith("http://");
}

function formatCompactUrl(rawUrl: string): string {
  if (!isHttpUrl(rawUrl)) return rawUrl;
  try {
    const parsed = new URL(rawUrl);
    const pathAndQuery = `${parsed.pathname}${parsed.search}`;
    return pathAndQuery === "/" ? parsed.hostname : pathAndQuery;
  } catch {
    return rawUrl;
  }
}

function OpportunityUrlDisplay({ url }: { url: string }) {
  const label = formatCompactUrl(url);
  if (isHttpUrl(url)) {
    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        title={url}
        className="inline-flex max-w-full items-center gap-1 break-all font-mono text-xs text-primary hover:underline"
      >
        <span>{label}</span>
        <ExternalLink className="size-3 shrink-0" />
      </a>
    );
  }
  return (
    <span
      title={url}
      className="break-all font-mono text-xs text-foreground"
    >
      {label}
    </span>
  );
}

function OpportunityRow({ item }: { item: OpportunityItem }) {
  return (
    <TableRow className="align-top">
      <TableCell className="w-32 whitespace-normal">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-1.5">
            <span className="text-base font-semibold tabular-nums">
              {item.priority}
            </span>
            <span className="text-xs text-muted-foreground">/100</span>
          </div>
          <Badge variant={ACTION_BADGE_VARIANT[item.action]}>
            {OPPORTUNITY_ACTION_LABELS[item.action]}
          </Badge>
          <div className="flex flex-wrap gap-1 pt-0.5">
            {item.sources.map((source) => (
              <Badge key={source} variant="outline" size="sm">
                {OPPORTUNITY_SOURCE_LABELS[source]}
              </Badge>
            ))}
          </div>
        </div>
      </TableCell>

      <TableCell className="min-w-44 whitespace-normal">
        <div className="flex flex-col gap-1">
          <span className="font-medium text-foreground">{item.keyword}</span>
          {item.relatedKeywords.length > 0 ? (
            <span
              className="text-xs text-muted-foreground"
              title={`Termos agrupados na mesma oportunidade: ${item.relatedKeywords.join(", ")}`}
            >
              +{item.relatedKeywords.length}{" "}
              {item.relatedKeywords.length === 1
                ? "termo agrupado"
                : "termos agrupados"}
              : {item.relatedKeywords.slice(0, 2).join(", ")}
              {item.relatedKeywords.length > 2 ? "…" : ""}
            </span>
          ) : null}
          {item.product ? (
            <div className="pt-0.5">
              <Badge
                variant="soft"
                size="sm"
                title={`Identificador de produto via ${OPPORTUNITY_PRODUCT_SOURCE_LABELS[item.product.source]}`}
              >
                <Package className="size-3" />
                Produto: {item.product.id}
              </Badge>
            </div>
          ) : null}
          {item.targetPosition !== null ? (
            <span className="text-xs text-muted-foreground">
              Posição atual: #{item.targetPosition}
            </span>
          ) : null}
        </div>
      </TableCell>

      <TableCell className="min-w-56 whitespace-normal">
        <ul className="space-y-1 text-xs">
          {item.factors.map((factor) => (
            <li key={factor.key} className="leading-snug">
              <span className="font-medium text-foreground">
                {OPPORTUNITY_FACTOR_LABELS[factor.key]} (
                {Math.round(factor.weight * 100)}%):
              </span>{" "}
              <span className="tabular-nums font-medium">
                {factor.score !== null ? `${factor.score}/100` : "Neutro (50)"}
              </span>{" "}
              <span className="text-muted-foreground">— {factor.detail}</span>
            </li>
          ))}
        </ul>
      </TableCell>

      <TableCell className="min-w-56 whitespace-normal">
        <div className="flex flex-col gap-1.5">
          {item.suggestedUrl ? (
            <OpportunityUrlDisplay url={item.suggestedUrl} />
          ) : (
            <span className="text-xs text-muted-foreground">
              Sem URL definida
            </span>
          )}
          <p className="text-xs text-muted-foreground">
            {item.suggestedUrlReason}
          </p>
          {item.conflictUrls.length > 0 ? (
            <div className="rounded-md border border-destructive/20 bg-destructive/5 px-2 py-1 text-xs">
              <span className="font-medium text-destructive">
                URLs em conflito ({item.conflictUrls.length}):
              </span>
              <ul className="mt-0.5 space-y-0.5 font-mono text-[11px] text-muted-foreground">
                {item.conflictUrls.slice(0, 3).map((url) => (
                  <li key={url} className="break-all" title={url}>
                    {formatCompactUrl(url)}
                  </li>
                ))}
                {item.conflictUrls.length > 3 ? (
                  <li>+{item.conflictUrls.length - 3} outras</li>
                ) : null}
              </ul>
            </div>
          ) : null}
          {item.auditGaps.length > 0 ? (
            <div className="rounded-md border border-warning/30 bg-warning/10 px-2 py-1 text-xs">
              <span className="inline-flex items-center gap-1 font-medium text-warning-foreground dark:text-warning">
                <AlertTriangle className="size-3" />
                Auditoria on-page ({item.auditGaps.length})
              </span>
              <ul className="mt-0.5 space-y-0.5 text-[11px] text-muted-foreground">
                {item.auditGaps.slice(0, 3).map((gap) => (
                  <li key={gap}>{gap}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </TableCell>

      <TableCell className="min-w-44 whitespace-normal">
        {item.competitor ? (
          <div className="flex flex-col gap-1 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="font-medium text-foreground">
                {item.competitor.domain}
              </span>
              {item.competitor.position !== null ? (
                <Badge variant="outline" size="sm">
                  #{item.competitor.position}
                </Badge>
              ) : null}
            </div>
            {item.competitor.url ? (
              <OpportunityUrlDisplay url={item.competitor.url} />
            ) : null}
          </div>
        ) : (
          <span className="text-xs text-muted-foreground">
            Sem concorrente em cache
          </span>
        )}
      </TableCell>
    </TableRow>
  );
}

export function OpportunitiesPanel({ projectId }: { projectId: string }) {
  const [actionFilter, setActionFilter] =
    useState<OpportunityActionFilter>("all");
  const [onlyWithProduct, setOnlyWithProduct] = useState(false);

  const query = useQuery({
    queryKey: ["projectOpportunities", projectId],
    queryFn: () =>
      getProjectOpportunities({
        data: { projectId, limit: 30 },
      }),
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
        loading={<SkeletonTableRows rows={4} columns={5} />}
        errorFallback="Não foi possível carregar as oportunidades priorizadas"
      >
        {(report) => {
          const totalCount = report.items.length;
          const productCount = report.items.filter(
            (i) => i.product !== null,
          ).length;
          const visibleItems = filterOpportunityItems(report.items, {
            action: actionFilter,
            onlyWithProduct,
          });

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
