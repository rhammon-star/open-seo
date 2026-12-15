import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/client/components/ui/alert";
import { Badge } from "@/client/components/ui/badge";
import type { ColumnDef } from "@tanstack/react-table";
import { DataTable, useDataTable } from "@/client/components/table/DataTable";
import { SafeExternalLink } from "@/client/components/SafeExternalLink";
import { PageRoleBadge } from "@/client/features/cannibalization/CannibalizationBadges";
import { AXIS_LABELS, PAGE_ROLE_LABELS } from "@/shared/cannibalization";
import type {
  CannibalizationCaseDetail,
  CannibalizationQueryDiagnostic,
  CannibalizationUrlDetail,
} from "@/types/schemas/cannibalization";

function formatPct(value: number | null): string {
  if (value === null) return "—";
  return `${Math.round(value * 100)}%`;
}

function formatPosition(value: number | null): string {
  if (value === null) return "—";
  return Number.isInteger(value) ? `#${value}` : `#${value.toFixed(1)}`;
}

const RIGHT = {
  headerClassName: "text-right",
  cellClassName: "text-right tabular-nums",
} as const;

function LiveUrlsTable({
  urls,
  primaryUrl,
}: {
  urls: CannibalizationUrlDetail[];
  primaryUrl: string | null;
}) {
  const columns: ColumnDef<CannibalizationUrlDetail>[] = [
    {
      id: "url",
      header: "URL e papel",
      accessorFn: (urlItem) => urlItem.url,
      meta: {
        label: "URL",
        filter: { kind: "text" },
        cellClassName: "max-w-xs",
      },
      cell: ({ row: { original: urlItem } }) => (
        <div className="space-y-1">
          <SafeExternalLink
            url={urlItem.url}
            label={urlItem.url}
            className="inline-flex max-w-full items-center gap-1 truncate font-mono text-xs text-primary hover:underline"
          />
          <div className="flex flex-wrap items-center gap-1">
            <PageRoleBadge role={urlItem.pageRole} />
            {primaryUrl === urlItem.url ? (
              <Badge variant="success" size="sm">
                URL principal
              </Badge>
            ) : null}
            {urlItem.rankTracking?.isLatestWinner ? (
              <Badge variant="soft" size="sm">
                Atual no SERP
              </Badge>
            ) : null}
            {urlItem.variantAttributes.colors.map((color) => (
              <Badge key={`c-${color}`} variant="outline" size="sm">
                cor: {color}
              </Badge>
            ))}
            {urlItem.variantAttributes.sizes.map((size) => (
              <Badge key={`s-${size}`} variant="outline" size="sm">
                tam: {size}
              </Badge>
            ))}
          </div>
        </div>
      ),
    },
    {
      id: "role",
      header: "Papel", // só no painel de filtros; o papel aparece na coluna da URL
      accessorFn: (urlItem) => PAGE_ROLE_LABELS[urlItem.pageRole],
      meta: { filter: { kind: "select" } },
      cell: ({ row: { original: urlItem } }) => (
        <PageRoleBadge role={urlItem.pageRole} />
      ),
    },
    {
      id: "impressions",
      header: "Impressões",
      accessorFn: (urlItem) => urlItem.gsc?.impressions ?? null,
      meta: { ...RIGHT, filter: { kind: "number" } },
      cell: ({ row: { original: urlItem } }) =>
        urlItem.gsc ? (
          <div>
            <div>{urlItem.gsc.impressions.toLocaleString("pt-BR")}</div>
            <div className="text-xs text-muted-foreground">
              {formatPct(urlItem.gsc.impressionShare)}
            </div>
          </div>
        ) : (
          "—"
        ),
    },
    {
      id: "clicks",
      header: "Cliques",
      accessorFn: (urlItem) => urlItem.gsc?.clicks ?? null,
      meta: { ...RIGHT, filter: { kind: "number" } },
      cell: ({ row: { original: urlItem } }) =>
        urlItem.gsc ? urlItem.gsc.clicks.toLocaleString("pt-BR") : "—",
    },
    {
      id: "gscPosition",
      header: "Pos. GSC",
      accessorFn: (urlItem) => urlItem.gsc?.position ?? null,
      meta: { ...RIGHT, filter: { kind: "number" } },
      cell: ({ row: { original: urlItem } }) =>
        urlItem.gsc ? formatPosition(urlItem.gsc.position) : "—",
    },
    {
      id: "rank",
      header: "Rank-tracking",
      accessorFn: (urlItem) => urlItem.rankTracking?.currentPosition ?? null,
      meta: { ...RIGHT, filter: { kind: "number" } },
      cell: ({ row: { original: urlItem } }) =>
        urlItem.rankTracking ? (
          <div>
            <div>{formatPosition(urlItem.rankTracking.currentPosition)}</div>
            <div className="text-xs text-muted-foreground">
              {urlItem.rankTracking.appearances} coleta(s)
            </div>
          </div>
        ) : (
          "—"
        ),
    },
  ];
  const table = useDataTable({
    data: urls,
    columns,
    state: { columnVisibility: { role: false } },
    withSorting: true,
    withFilters: true,
  });
  return (
    <DataTable
      table={table}
      searchPlaceholder="Buscar URL"
      empty={{ title: "Nenhuma URL observada" }}
    />
  );
}

type PersistedUrl = CannibalizationCaseDetail["urls"][number];

const PERSISTED_URL_COLUMNS: ColumnDef<PersistedUrl>[] = [
  {
    id: "url",
    header: "URL observada",
    accessorFn: (u) => u.url,
    meta: { label: "URL", filter: { kind: "text" }, cellClassName: "max-w-sm" },
    cell: ({ row: { original: u } }) => (
      <div className="space-y-1">
        <SafeExternalLink
          url={u.url}
          label={u.url}
          className="inline-flex max-w-full truncate font-mono text-xs text-primary hover:underline"
        />
        <div className="flex flex-wrap items-center gap-1">
          <PageRoleBadge role={u.pageRole} />
          {u.isPrimary ? (
            <Badge variant="success" size="sm">
              URL principal
            </Badge>
          ) : null}
          {!u.isActiveInLatest ? (
            <Badge variant="outline" size="sm">
              Inativa na última janela
            </Badge>
          ) : null}
        </div>
      </div>
    ),
  },
  {
    id: "role",
    header: "Papel", // só no painel de filtros; o papel aparece na coluna da URL
    accessorFn: (u) => PAGE_ROLE_LABELS[u.pageRole],
    meta: { filter: { kind: "select" } },
    cell: ({ row: { original: u } }) => <PageRoleBadge role={u.pageRole} />,
  },
  {
    id: "impressions",
    header: "Impressões",
    accessorFn: (u) => u.latestGscImpressions,
    meta: { ...RIGHT, filter: { kind: "number" } },
    cell: ({ row: { original: u } }) =>
      u.latestGscImpressions !== null
        ? u.latestGscImpressions.toLocaleString("pt-BR")
        : "—",
  },
  {
    id: "clicks",
    header: "Cliques",
    accessorFn: (u) => u.latestGscClicks,
    meta: { ...RIGHT, filter: { kind: "number" } },
    cell: ({ row: { original: u } }) =>
      u.latestGscClicks !== null
        ? u.latestGscClicks.toLocaleString("pt-BR")
        : "—",
  },
  {
    id: "rank",
    header: "Rank",
    accessorFn: (u) => u.latestRankPosition,
    meta: { ...RIGHT, filter: { kind: "number" } },
    cell: ({ row: { original: u } }) => formatPosition(u.latestRankPosition),
  },
];

function PersistedUrlsTable({ urls }: { urls: PersistedUrl[] }) {
  const table = useDataTable({
    data: urls,
    columns: PERSISTED_URL_COLUMNS,
    state: { columnVisibility: { role: false } },
    withSorting: true,
    withFilters: true,
  });
  return (
    <DataTable
      table={table}
      searchPlaceholder="Buscar URL"
      empty={{ title: "Nenhuma URL observada" }}
    />
  );
}

export function LiveDiagnosisTabContent({
  item,
  primaryUrl,
}: {
  item: CannibalizationQueryDiagnostic;
  primaryUrl: string | null;
}) {
  return (
    <div className="space-y-4">
      <Alert
        variant={
          item.classification === "probable_conflict" ? "warning" : "info"
        }
      >
        <AlertTitle>Recomendação</AlertTitle>
        <AlertDescription>{item.recommendation}</AlertDescription>
      </Alert>

      <div>
        <h3 className="mb-2 text-sm font-medium">
          Evidências por eixo de análise
        </h3>
        <div className="grid gap-2 sm:grid-cols-2">
          {item.evidences.map((evidence, index) => (
            <div
              key={`${evidence.axis}-${index}`}
              className="rounded-lg border border-border bg-card p-3"
            >
              <div className="mb-1 flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground">
                  {AXIS_LABELS[evidence.axis]}
                </span>
                <Badge
                  size="sm"
                  variant={
                    evidence.severity === "high"
                      ? "destructive"
                      : evidence.severity === "medium"
                        ? "warning"
                        : "outline"
                  }
                >
                  {evidence.label}
                </Badge>
              </div>
              <p className="text-xs leading-relaxed text-foreground">
                {evidence.detail}
              </p>
            </div>
          ))}
        </div>
      </div>

      <div>
        <h3 className="mb-2 text-sm font-medium">
          URLs observadas ({item.urls.length})
        </h3>
        <LiveUrlsTable urls={item.urls} primaryUrl={primaryUrl} />
      </div>
    </div>
  );
}

export function PersistedUrlsTabContent({
  detail,
}: {
  detail: CannibalizationCaseDetail;
}) {
  return (
    <div className="space-y-4">
      {detail.suggestedAction ? (
        <Alert variant="info">
          <AlertTitle>Ação sugerida / registrada</AlertTitle>
          <AlertDescription>{detail.suggestedAction}</AlertDescription>
        </Alert>
      ) : null}
      <PersistedUrlsTable urls={detail.urls} />
    </div>
  );
}
