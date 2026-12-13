import { Eye } from "lucide-react";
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
  ClassificationBadge,
  ConfidenceBadge,
  HypothesisBadge,
} from "@/client/features/cannibalization/CannibalizationBadges";
import { DEVICE_LABELS, formatMarketLabel } from "@/shared/cannibalization";
import type { CannibalizationQueryDiagnostic } from "@/types/schemas/cannibalization";

function formatPct(value: number | null): string {
  if (value === null) return "—";
  return `${Math.round(value * 100)}%`;
}

function formatPosition(value: number | null): string {
  if (value === null) return "—";
  return Number.isInteger(value) ? `#${value}` : `#${value.toFixed(1)}`;
}

export function CannibalizationTable({
  items,
  onSelectItem,
}: {
  items: CannibalizationQueryDiagnostic[];
  onSelectItem: (item: CannibalizationQueryDiagnostic) => void;
}) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Consulta e mercado</TableHead>
            <TableHead>Classificação</TableHead>
            <TableHead>Confiança</TableHead>
            <TableHead className="text-right">Divisão de impressões</TableHead>
            <TableHead className="text-right">Alternância (90d)</TableHead>
            <TableHead className="text-right">URLs</TableHead>
            <TableHead className="text-right">Ações</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((item) => (
            <TableRow key={item.id}>
              <TableCell className="max-w-xs">
                <div className="font-medium">{item.query}</div>
                <div className="text-xs text-muted-foreground">
                  {formatMarketLabel(item.market)} ·{" "}
                  {DEVICE_LABELS[item.device]}
                </div>
              </TableCell>
              <TableCell>
                <div className="flex flex-wrap items-center gap-1.5">
                  <ClassificationBadge classification={item.classification} />
                  {item.isHypothesis ? <HypothesisBadge /> : null}
                </div>
              </TableCell>
              <TableCell>
                <ConfidenceBadge
                  level={item.confidence.level}
                  score={item.confidence.score}
                />
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {item.metrics.gscTotalImpressions !== null ? (
                  <div>
                    <div>
                      {formatPct(item.metrics.secondaryUrlShare)} secundárias
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {item.metrics.gscTotalImpressions.toLocaleString("pt-BR")}{" "}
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
              <TableCell className="text-right tabular-nums">
                {item.metrics.rankTrackingSnapshotCount > 0 ? (
                  <div>
                    <div>{item.metrics.rankTrackingSwitchCount} troca(s)</div>
                    <div className="text-xs text-muted-foreground">
                      {formatPosition(item.metrics.rankTrackingLatestPosition)}{" "}
                      em {item.metrics.rankTrackingSnapshotCount} coleta(s)
                    </div>
                  </div>
                ) : (
                  <span className="text-xs text-muted-foreground">
                    Sem rank-tracking
                  </span>
                )}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {item.metrics.urlCount}
              </TableCell>
              <TableCell className="text-right">
                <Button
                  variant="outline"
                  size="xs"
                  onClick={() => onSelectItem(item)}
                >
                  <Eye />
                  Ver evidências
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
