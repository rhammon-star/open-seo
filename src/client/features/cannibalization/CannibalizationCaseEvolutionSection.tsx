import { Badge } from "@/client/components/ui/badge";
import type { ColumnDef } from "@tanstack/react-table";
import { DataTable, useDataTable } from "@/client/components/table/DataTable";
import { SafeExternalLink } from "@/client/components/SafeExternalLink";
import {
  CaseStatusBadge,
  ClassificationBadge,
  SeverityBadge,
} from "@/client/features/cannibalization/CannibalizationBadges";
import {
  CANNIBALIZATION_DATE_RANGE_LABELS,
  CASE_STATUS_LABELS,
  CLASSIFICATION_LABELS,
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

const SNAPSHOT_COLUMNS: ColumnDef<CannibalizationPeriodEvolutionPoint>[] = [
  {
    id: "window",
    header: "Janela e período",
    accessorFn: (snap) =>
      `${snap.windowStart} a ${snap.windowEnd} ${CANNIBALIZATION_DATE_RANGE_LABELS[snap.dateRange]}`,
    meta: { label: "Janela e período", cellClassName: "text-xs" },
    cell: ({ row: { original: snap } }) => (
      <>
        <div className="font-medium">
          {snap.windowStart} a {snap.windowEnd}
        </div>
        <div className="text-muted-foreground">
          {CANNIBALIZATION_DATE_RANGE_LABELS[snap.dateRange]}
        </div>
      </>
    ),
  },
  {
    id: "classification",
    header: "Classificação",
    accessorFn: (snap) => CLASSIFICATION_LABELS[snap.classification],
    meta: { filter: { kind: "select" } },
    cell: ({ row: { original: snap } }) => (
      <div className="flex flex-wrap items-center gap-1">
        <ClassificationBadge classification={snap.classification} />
        <SeverityBadge severity={snap.severity} />
      </div>
    ),
  },
  {
    id: "urlCount",
    header: "URLs",
    accessorFn: (snap) => snap.urlCount,
    meta: {
      filter: { kind: "number" },
      headerClassName: "text-right",
      cellClassName: "text-right tabular-nums",
    },
  },
  {
    id: "secondary",
    header: "Secundárias",
    accessorFn: (snap) =>
      snap.secondaryUrlShare === null ? null : snap.secondaryUrlShare * 100,
    meta: {
      label: "Secundárias (%)",
      filter: { kind: "number" },
      headerClassName: "text-right",
      cellClassName: "text-right tabular-nums",
    },
    cell: ({ row: { original: snap } }) => formatPct(snap.secondaryUrlShare),
  },
  {
    id: "switches",
    header: "Trocas",
    accessorFn: (snap) => snap.rankTrackingSwitchCount,
    meta: {
      filter: { kind: "number" },
      headerClassName: "text-right",
      cellClassName: "text-right tabular-nums",
    },
  },
  {
    id: "evaluatedAt",
    header: "Atualizado em",
    accessorFn: (snap) => Date.parse(snap.evaluatedAt) || null,
    enableColumnFilter: false,
    meta: {
      headerClassName: "text-right",
      cellClassName: "text-right text-xs text-muted-foreground tabular-nums",
    },
    cell: ({ row: { original: snap } }) => formatDateTime(snap.evaluatedAt),
  },
];

function SnapshotsTable({
  snapshots,
}: {
  snapshots: CannibalizationPeriodEvolutionPoint[];
}) {
  const table = useDataTable({
    data: snapshots,
    columns: SNAPSHOT_COLUMNS,
    withSorting: true,
    withFilters: true,
  });
  return (
    <DataTable
      table={table}
      searchPlaceholder="Buscar janela ou classificação"
      empty={{ title: "Nenhum snapshot de período" }}
    />
  );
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
          <SnapshotsTable snapshots={snapshots} />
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
