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
import {
  CaseStatusBadge,
  ClassificationBadge,
  SeverityBadge,
} from "@/client/features/cannibalization/CannibalizationBadges";
import {
  CANNIBALIZATION_DATE_RANGE_LABELS,
  CASE_STATUS_LABELS,
  HUMAN_DECISION_LABELS,
  INTERVENTION_TYPE_LABELS,
} from "@/shared/cannibalization";
import type {
  CannibalizationCaseReviewEntry,
  CannibalizationPeriodEvolutionPoint,
} from "@/types/schemas/cannibalization";

function formatDateTime(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  });
}

function formatPct(value: number | null): string {
  if (value === null) return "—";
  return `${Math.round(value * 100)}%`;
}

export function CannibalizationCaseEvolutionSection({
  snapshots,
  reviews,
}: {
  snapshots: CannibalizationPeriodEvolutionPoint[];
  reviews: CannibalizationCaseReviewEntry[];
}) {
  return (
    <div className="space-y-5">
      <div>
        <h3 className="mb-2 text-sm font-medium">
          Evolução por período ({snapshots.length})
        </h3>
        {snapshots.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            Nenhum snapshot de período registrado ainda para este caso.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Janela e período</TableHead>
                  <TableHead>Classificação</TableHead>
                  <TableHead className="text-right">URLs</TableHead>
                  <TableHead className="text-right">Secundárias</TableHead>
                  <TableHead className="text-right">Trocas</TableHead>
                  <TableHead className="text-right">Atualizado em</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {snapshots.map((snap) => (
                  <TableRow key={snap.snapshotId}>
                    <TableCell className="text-xs">
                      <div className="font-medium">
                        {snap.windowStart} a {snap.windowEnd}
                      </div>
                      <div className="text-muted-foreground">
                        {CANNIBALIZATION_DATE_RANGE_LABELS[snap.dateRange]}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-1">
                        <ClassificationBadge
                          classification={snap.classification}
                        />
                        <SeverityBadge severity={snap.severity} />
                      </div>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {snap.urlCount}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatPct(snap.secondaryUrlShare)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {snap.rankTrackingSwitchCount}
                    </TableCell>
                    <TableCell className="text-right text-xs text-muted-foreground tabular-nums">
                      {formatDateTime(snap.evaluatedAt)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      <div>
        <h3 className="mb-2 text-sm font-medium">
          Revisões, intervenções e reaberturas ({reviews.length})
        </h3>
        {reviews.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            Nenhuma decisão humana ou reabertura registrada até o momento.
          </p>
        ) : (
          <div className="space-y-2">
            {reviews.map((review) => (
              <div
                key={review.id}
                className="space-y-1.5 rounded-lg border border-border bg-card p-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge
                      variant={
                        review.eventSource === "system_reopen"
                          ? "destructive"
                          : "secondary"
                      }
                      size="sm"
                    >
                      {review.eventSource === "system_reopen"
                        ? "Reabertura automática"
                        : HUMAN_DECISION_LABELS[review.humanDecision]}
                    </Badge>
                    {review.interventionType !== "none" ? (
                      <Badge variant="outline" size="sm">
                        {INTERVENTION_TYPE_LABELS[review.interventionType]}
                      </Badge>
                    ) : null}
                    <CaseStatusBadge status={review.nextStatus} />
                    {review.previousStatus ? (
                      <span className="text-muted-foreground">
                        (de {CASE_STATUS_LABELS[review.previousStatus]})
                      </span>
                    ) : null}
                  </div>
                  <span className="text-muted-foreground tabular-nums">
                    {formatDateTime(review.reviewedAt)}
                  </span>
                </div>

                <div className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
                  <span>
                    Responsável:{" "}
                    <strong className="font-medium text-foreground">
                      {review.responsible}
                    </strong>
                  </span>
                  {review.primaryUrl ? (
                    <span className="inline-flex items-center gap-1">
                      URL principal:{" "}
                      <SafeExternalLink
                        url={review.primaryUrl}
                        label={review.primaryUrl}
                        className="max-w-xs truncate font-mono text-primary hover:underline"
                      />
                    </span>
                  ) : null}
                </div>

                <p className="text-foreground">
                  <span className="font-medium">Ação:</span>{" "}
                  {review.suggestedAction}
                </p>

                {review.notes ? (
                  <p className="text-muted-foreground">{review.notes}</p>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
