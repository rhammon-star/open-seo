import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/client/components/ui/alert";
import { Badge } from "@/client/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/client/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/client/components/ui/table";
import { SafeExternalLink } from "@/client/components/SafeExternalLink";
import {
  ClassificationBadge,
  ConfidenceBadge,
  HypothesisBadge,
  PageRoleBadge,
  SeverityBadge,
} from "@/client/features/cannibalization/CannibalizationBadges";
import {
  AXIS_LABELS,
  DEVICE_LABELS,
  formatMarketLabel,
} from "@/shared/cannibalization";
import type { CannibalizationQueryDiagnostic } from "@/types/schemas/cannibalization";

function formatPct(value: number | null): string {
  if (value === null) return "—";
  return `${Math.round(value * 100)}%`;
}

function formatPosition(value: number | null): string {
  if (value === null) return "—";
  return Number.isInteger(value) ? `#${value}` : `#${value.toFixed(1)}`;
}

export function CannibalizationDetailDialog({
  item,
  open,
  onOpenChange,
}: {
  item: CannibalizationQueryDiagnostic | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  if (!item) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2 pr-8">
            <DialogTitle className="text-lg">{item.query}</DialogTitle>
            <ClassificationBadge classification={item.classification} />
            <SeverityBadge severity={item.severity} />
            <ConfidenceBadge
              level={item.confidence.level}
              score={item.confidence.score}
            />
            {item.isHypothesis ? <HypothesisBadge /> : null}
          </div>
          <DialogDescription>
            {formatMarketLabel(item.market)} · {DEVICE_LABELS[item.device]} ·{" "}
            {item.confidence.reason}
          </DialogDescription>
        </DialogHeader>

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
                            {urlItem.rankTracking?.isLatestWinner ? (
                              <Badge variant="soft" size="sm">
                                Atual no SERP
                              </Badge>
                            ) : null}
                            {urlItem.variantAttributes.colors.map((color) => (
                              <Badge
                                key={`c-${color}`}
                                variant="outline"
                                size="sm"
                              >
                                cor: {color}
                              </Badge>
                            ))}
                            {urlItem.variantAttributes.sizes.map((size) => (
                              <Badge
                                key={`s-${size}`}
                                variant="outline"
                                size="sm"
                              >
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
                        {urlItem.gsc
                          ? formatPosition(urlItem.gsc.position)
                          : "—"}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {urlItem.rankTracking ? (
                          <div>
                            <div>
                              {formatPosition(
                                urlItem.rankTracking.currentPosition,
                              )}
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
      </DialogContent>
    </Dialog>
  );
}
