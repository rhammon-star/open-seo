import { useMemo, useState } from "react";
import type { ColumnDef, PaginationState } from "@tanstack/react-table";
import { Eye } from "lucide-react";
import { SafeExternalLink } from "@/client/components/SafeExternalLink";
import { TablePagination } from "@/client/components/table/TablePagination";
import { Button } from "@/client/components/ui/button";
import { DataTable, useDataTable } from "@/client/components/table/DataTable";
import {
  CaseStatusBadge,
  CaseTrendBadge,
  ClassificationBadge,
  ConfidenceBadge,
  HypothesisBadge,
  PageRoleBadge,
  SeverityBadge,
} from "@/client/features/cannibalization/CannibalizationBadges";
import {
  CLASSIFICATION_LABELS,
  DEVICE_LABELS,
  formatMarketLabel,
} from "@/shared/cannibalization";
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
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 25,
  });

  const columns = useMemo<ColumnDef<CannibalizationQueryDiagnostic>[]>(
    () => [
      {
        id: "query",
        header: "Consulta e mercado",
        accessorFn: (item) =>
          `${item.query} ${formatMarketLabel(item.market)} ${DEVICE_LABELS[item.device]}`,
        meta: {
          label: "Consulta e mercado",
          filter: { kind: "text" },
          cellClassName: "max-w-xs align-top",
        },
        cell: ({ row: { original: item } }) => (
          <>
            <div className="font-medium">{item.query}</div>
            <div className="text-xs text-muted-foreground">
              {formatMarketLabel(item.market)} · {DEVICE_LABELS[item.device]}
            </div>
          </>
        ),
      },
      {
        id: "urls",
        header: "URLs envolvidas",
        accessorFn: (item) => item.urls.length,
        meta: {
          label: "URLs envolvidas",
          filter: { kind: "number" },
          cellClassName: "max-w-md align-top",
        },
        cell: ({ row: { original: item } }) => {
          const inlineUrls = item.urls.slice(0, MAX_INLINE_URLS);
          const hiddenCount = Math.max(0, item.urls.length - inlineUrls.length);
          return (
            <>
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
            </>
          );
        },
      },
      {
        id: "classification",
        header: "Classificação e status",
        accessorFn: (item) => CLASSIFICATION_LABELS[item.classification],
        meta: {
          label: "Classificação",
          filter: { kind: "select" },
          cellClassName: "align-top",
        },
        cell: ({ row: { original: item } }) => (
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <ClassificationBadge classification={item.classification} />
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
                    · {item.caseState.interventionsCount} intervenção(ões)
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
        ),
      },
      {
        id: "gscImpressions",
        header: "Métricas GSC",
        accessorFn: (item) => item.metrics.gscTotalImpressions,
        meta: {
          label: "Impressões GSC",
          filter: { kind: "number" },
          headerClassName: "text-right",
          cellClassName: "text-right align-top tabular-nums",
        },
        cell: ({ row: { original: item } }) => (
          <>
            {item.metrics.gscTotalImpressions !== null ? (
              <div>
                <div>
                  {formatPct(item.metrics.secondaryUrlShare)} secundárias
                </div>
                <div className="text-xs text-muted-foreground">
                  {item.metrics.gscTotalImpressions.toLocaleString("pt-BR")} imp
                  · {(item.metrics.gscTotalClicks ?? 0).toLocaleString("pt-BR")}{" "}
                  cliques
                </div>
              </div>
            ) : (
              <span className="text-xs text-muted-foreground">
                Sem GSC (hipótese)
              </span>
            )}
          </>
        ),
      },
      {
        id: "switches",
        header: `Alternância (${lookbackDays}d)`,
        accessorFn: (item) =>
          item.metrics.rankTrackingSnapshotCount > 0
            ? item.metrics.rankTrackingSwitchCount
            : null,
        meta: {
          label: "Trocas de URL",
          filter: { kind: "number" },
          headerClassName: "text-right",
          cellClassName: "text-right align-top tabular-nums",
        },
        cell: ({ row: { original: item } }) => (
          <>
            {item.metrics.rankTrackingSnapshotCount > 0 ? (
              <div>
                <div>{item.metrics.rankTrackingSwitchCount} troca(s)</div>
                <div className="text-xs text-muted-foreground">
                  {formatPosition(item.metrics.rankTrackingLatestPosition)} em{" "}
                  {item.metrics.rankTrackingSnapshotCount} coleta(s)
                </div>
              </div>
            ) : (
              <span className="text-xs text-muted-foreground">
                Sem rank-tracking
              </span>
            )}
          </>
        ),
      },
      {
        id: "actions",
        header: "Ações",
        enableSorting: false,
        enableColumnFilter: false,
        meta: {
          headerClassName: "text-right",
          cellClassName: "text-right align-top",
        },
        cell: ({ row: { original: item } }) => (
          <Button
            variant="outline"
            size="xs"
            onClick={() => onSelectItem(item)}
          >
            <Eye />
            {item.caseState ? "Revisar / Histórico" : "Ver evidências"}
          </Button>
        ),
      },
    ],
    [lookbackDays, onSelectItem],
  );

  const table = useDataTable({
    data: items,
    columns,
    state: { pagination },
    onPaginationChange: setPagination,
    withSorting: true,
    withFilters: true,
    withPagination: true,
  });

  const totalCount = table.getFilteredRowModel().rows.length;
  const { pageIndex, pageSize } = pagination;

  return (
    <DataTable
      table={table}
      searchPlaceholder="Buscar consulta ou classificação"
      empty={{ title: "Nenhum caso de canibalização" }}
      footer={
        items.length > PAGE_SIZES[0] ? (
          <TablePagination
            page={pageIndex + 1}
            pageSize={pageSize}
            pageSizes={PAGE_SIZES}
            totalCount={totalCount}
            onPageChange={(page) => table.setPageIndex(page - 1)}
            onPageSizeChange={(size) => table.setPageSize(size)}
          />
        ) : null
      }
    />
  );
}
