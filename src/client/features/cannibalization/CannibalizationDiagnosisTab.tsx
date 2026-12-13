import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/client/components/ui/alert";
import { Badge } from "@/client/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/client/components/ui/table";
import { SafeExternalLink } from "@/client/components/SafeExternalLink";
import { PageRoleBadge } from "@/client/features/cannibalization/CannibalizationBadges";
import { AXIS_LABELS } from "@/shared/cannibalization";
import type {
  CannibalizationCaseDetail,
  CannibalizationQueryDiagnostic,
} from "@/types/schemas/cannibalization";

function formatPct(value: number | null): string {
  if (value === null) return "—";
  return `${Math.round(value * 100)}%`;
}

function formatPosition(value: number | null): string {
  if (value === null) return "—";
  return Number.isInteger(value) ? `#${value}` : `#${value.toFixed(1)}`;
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
        <div className="overflow-x-auto rounded-lg border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>URL e papel</TableHead>
                <TableHead className="text-right">Impressões</TableHead>
                <TableHead className="text-right">Cliques</TableHead>
                <TableHead className="text-right">Pos. GSC</TableHead>
                <TableHead className="text-right">Rank-tracking</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {item.urls.map((urlItem) => (
                <TableRow key={urlItem.url}>
                  <TableCell className="max-w-xs">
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
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {urlItem.gsc ? (
                      <div>
                        <div>
                          {urlItem.gsc.impressions.toLocaleString("pt-BR")}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {formatPct(urlItem.gsc.impressionShare)}
                        </div>
                      </div>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {urlItem.gsc
                      ? urlItem.gsc.clicks.toLocaleString("pt-BR")
                      : "—"}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {urlItem.gsc ? formatPosition(urlItem.gsc.position) : "—"}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {urlItem.rankTracking ? (
                      <div>
                        <div>
                          {formatPosition(urlItem.rankTracking.currentPosition)}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {urlItem.rankTracking.appearances} coleta(s)
                        </div>
                      </div>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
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
      <div className="overflow-x-auto rounded-lg border border-border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>URL observada</TableHead>
              <TableHead className="text-right">Impressões</TableHead>
              <TableHead className="text-right">Cliques</TableHead>
              <TableHead className="text-right">Rank</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {detail.urls.map((u) => (
              <TableRow key={u.url}>
                <TableCell className="max-w-sm">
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
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {u.latestGscImpressions !== null
                    ? u.latestGscImpressions.toLocaleString("pt-BR")
                    : "—"}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {u.latestGscClicks !== null
                    ? u.latestGscClicks.toLocaleString("pt-BR")
                    : "—"}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatPosition(u.latestRankPosition)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
