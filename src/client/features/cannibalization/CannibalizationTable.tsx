import { useState } from "react";
import { Eye } from "lucide-react";
import { SafeExternalLink } from "@/client/components/SafeExternalLink";
import { TablePagination } from "@/client/components/table/TablePagination";
import { Button } from "@/client/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/client/components/ui/table";
import {
  CaseStatusBadge,
  CaseTrendBadge,
  ClassificationBadge,
  ConfidenceBadge,
  HypothesisBadge,
  PageRoleBadge,
  SeverityBadge,
} from "@/client/features/cannibalization/CannibalizationBadges";
import { DEVICE_LABELS, formatMarketLabel } from "@/shared/cannibalization";
import type {
  CannibalizationQueryDiagnostic,
  CannibalizationUrlDetail,
} from "@/types/schemas/cannibalization";

const PAGE_SIZES = [25, 50, 100] as const;
const MAX_INLINE_URLS = 3;

function formatPct(value: number | null): string {
  if (value === null) return "—";
  return `${Math.round(value * 100)}%`;
}

function formatPosition(value: number | null): string {
  if (value === null) return "—";
  return Number.isInteger(value) ? `#${value}` : `#${value.toFixed(1)}`;
}

function formatCompactUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    const pathAndQuery = `${parsed.pathname}${parsed.search}`;
    return pathAndQuery === "/" ? parsed.hostname : pathAndQuery;
  } catch {
    return rawUrl;
  }
}

function formatUrlMetrics(urlItem: CannibalizationUrlDetail): string {
  const parts: string[] = [];
  if (urlItem.gsc) {
    parts.push(
      `${urlItem.gsc.impressions.toLocaleString("pt-BR")} imp`,
      `${urlItem.gsc.clicks.toLocaleString("pt-BR")} cl`,
      `GSC ${formatPosition(urlItem.gsc.position)}`,
    );
  }
  if (urlItem.rankTracking) {
    parts.push(
      `Rank ${formatPosition(urlItem.rankTracking.currentPosition)} (${urlItem.rankTracking.appearances}×)`,
    );
  }
  return parts.join(" · ");
}

export function CannibalizationTable({
  items,
  lookbackDays,
  onSelectItem,
}: {
  items: CannibalizationQueryDiagnostic[];
  lookbackDays: number;
  onSelectItem: (item: CannibalizationQueryDiagnostic) => void;
}) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<(typeof PAGE_SIZES)[number]>(25);

  const totalCount = items.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const currentPage = Math.min(page, totalPages);
  const start = (currentPage - 1) * pageSize;
  const visibleItems = items.slice(start, start + pageSize);

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-card">
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Consulta e mercado</TableHead>
              <TableHead>
                URLs envolvidas ({items.length > 0 ? "links e métricas" : "0"})
              </TableHead>
              <TableHead>Classificação e status</TableHead>
              <TableHead className="text-right">Métricas GSC</TableHead>
              <TableHead className="text-right">
                Alternância ({lookbackDays}d)
              </TableHead>
              <TableHead className="text-right">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibleItems.map((item) => {
              const inlineUrls = item.urls.slice(0, MAX_INLINE_URLS);
              const hiddenCount = Math.max(
                0,
                item.urls.length - inlineUrls.length,
              );

              return (
                <TableRow key={item.id}>
                  <TableCell className="max-w-xs align-top">
                    <div className="font-medium">{item.query}</div>
                    <div className="text-xs text-muted-foreground">
                      {formatMarketLabel(item.market)} ·{" "}
                      {DEVICE_LABELS[item.device]}
                    </div>
                  </TableCell>
                  <TableCell className="max-w-md align-top">
                    {item.urls.length === 0 ? (
                      <span className="text-xs text-muted-foreground">
                        Sem URL observada no período
                      </span>
                    ) : (
                      <div className="space-y-1.5">
                        {inlineUrls.map((urlItem) => {
                          const metricSummary = formatUrlMetrics(urlItem);
                          return (
                            <div key={urlItem.url} className="space-y-0.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <SafeExternalLink
                                  url={urlItem.url}
                                  label={formatCompactUrl(urlItem.url)}
                                  className="max-w-64 truncate font-mono text-xs text-primary hover:underline"
                                />
                                <PageRoleBadge role={urlItem.pageRole} />
                              </div>
                              {metricSummary ? (
                                <div className="text-[11px] text-muted-foreground tabular-nums">
                                  {metricSummary}
                                </div>
                              ) : null}
                            </div>
                          );
                        })}
                        {hiddenCount > 0 ? (
                          <button
                            type="button"
                            onClick={() => onSelectItem(item)}
                            className="text-xs font-medium text-primary hover:underline"
                          >
                            +{hiddenCount} URL(s)
                          </button>
                        ) : null}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="align-top">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <ClassificationBadge
                          classification={item.classification}
                        />
                        <SeverityBadge severity={item.severity} />
                        <ConfidenceBadge
                          level={item.confidence.level}
                          score={item.confidence.score}
                        />
                        {item.isHypothesis ? <HypothesisBadge /> : null}
                      </div>
                      {item.caseState ? (
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          <CaseStatusBadge
                            status={item.caseState.status}
                            reopenedCount={item.caseState.reopenedCount}
                          />
                          <CaseTrendBadge trend={item.caseState.trend} />
                          {item.caseState.responsible ? (
                            <span className="text-muted-foreground">
                              Resp.: {item.caseState.responsible}
                            </span>
                          ) : null}
                          {item.caseState.interventionsCount > 0 ? (
                            <span className="text-muted-foreground">
                              · {item.caseState.interventionsCount}{" "}
                              intervenção(ões)
                            </span>
                          ) : null}
                        </div>
                      ) : null}
                      {item.caseState?.primaryUrl ? (
                        <div className="max-w-xs truncate text-[11px] text-muted-foreground">
                          Principal:{" "}
                          <span className="font-mono text-foreground">
                            {formatCompactUrl(item.caseState.primaryUrl)}
                          </span>
                        </div>
                      ) : null}
                    </div>
                  </TableCell>
                  <TableCell className="text-right align-top tabular-nums">
                    {item.metrics.gscTotalImpressions !== null ? (
                      <div>
                        <div>
                          {formatPct(item.metrics.secondaryUrlShare)}{" "}
                          secundárias
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {item.metrics.gscTotalImpressions.toLocaleString(
                            "pt-BR",
                          )}{" "}
                          imp ·{" "}
                          {(item.metrics.gscTotalClicks ?? 0).toLocaleString(
                            "pt-BR",
                          )}{" "}
                          cliques
                        </div>
                      </div>
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        Sem GSC (hipótese)
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-right align-top tabular-nums">
                    {item.metrics.rankTrackingSnapshotCount > 0 ? (
                      <div>
                        <div>
                          {item.metrics.rankTrackingSwitchCount} troca(s)
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {formatPosition(
                            item.metrics.rankTrackingLatestPosition,
                          )}{" "}
                          em {item.metrics.rankTrackingSnapshotCount} coleta(s)
                        </div>
                      </div>
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        Sem rank-tracking
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-right align-top">
                    <Button
                      variant="outline"
                      size="xs"
                      onClick={() => onSelectItem(item)}
                    >
                      <Eye />
                      {item.caseState ? "Revisar / Histórico" : "Ver evidências"}
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      {totalCount > PAGE_SIZES[0] ? (
        <TablePagination
          page={currentPage}
          pageSize={pageSize}
          pageSizes={PAGE_SIZES}
          totalCount={totalCount}
          hasNextPage={currentPage < totalPages}
          onPageChange={setPage}
          onPageSizeChange={(nextSize) => {
            setPageSize(nextSize);
            setPage(1);
          }}
        />
      ) : null}
    </div>
  );
}
