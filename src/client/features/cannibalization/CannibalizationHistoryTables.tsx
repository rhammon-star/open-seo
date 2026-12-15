import type { ColumnDef } from "@tanstack/react-table";
import { History } from "lucide-react";
import { SafeExternalLink } from "@/client/components/SafeExternalLink";
import { DataTable, useDataTable } from "@/client/components/table/DataTable";
import { Button } from "@/client/components/ui/button";
import {
  CaseStatusBadge,
  CaseTrendBadge,
  ClassificationBadge,
} from "@/client/features/cannibalization/CannibalizationBadges";
import {
  CANNIBALIZATION_DATE_RANGE_LABELS,
  CASE_STATUS_LABELS,
  CASE_TREND_LABELS,
  CLASSIFICATION_LABELS,
  DEVICE_LABELS,
  HUMAN_DECISION_LABELS,
  formatMarketLabel,
} from "@/shared/cannibalization";
import type {
  CannibalizationCaseListItem,
  CannibalizationPeriodSummaryRow,
} from "@/types/schemas/cannibalization";

const RIGHT = {
  headerClassName: "text-right",
  cellClassName: "text-right tabular-nums",
} as const;

function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  });
}

const PERIOD_COLUMNS: ColumnDef<CannibalizationPeriodSummaryRow>[] = [
  {
    id: "window",
    header: "Janela analisada",
    accessorFn: (period) => `${period.windowStart} a ${period.windowEnd}`,
    meta: { cellClassName: "font-medium tabular-nums" },
    cell: ({ row: { original: period } }) =>
      `${period.windowStart} a ${period.windowEnd}`,
  },
  {
    id: "range",
    header: "Período",
    accessorFn: (period) => CANNIBALIZATION_DATE_RANGE_LABELS[period.dateRange],
    meta: {
      filter: { kind: "select" },
      cellClassName: "text-xs text-muted-foreground",
    },
  },
  {
    id: "cases",
    header: "Casos",
    accessorFn: (period) => period.casesCount,
    meta: { ...RIGHT, filter: { kind: "number" } },
  },
  {
    id: "probableConflict",
    header: "Conflito provável",
    accessorFn: (period) => period.probableConflictCount,
    meta: { ...RIGHT, filter: { kind: "number" } },
  },
  {
    id: "duplication",
    header: "Duplicação",
    accessorFn: (period) => period.duplicationCount,
    meta: { ...RIGHT, filter: { kind: "number" } },
  },
  {
    id: "legitimateVariant",
    header: "Variante legítima",
    accessorFn: (period) => period.legitimateVariantCount,
    meta: { ...RIGHT, filter: { kind: "number" } },
  },
  {
    id: "confidence",
    header: "Confiança média",
    accessorFn: (period) => period.avgConfidenceScore,
    meta: {
      ...RIGHT,
      label: "Confiança média (%)",
      filter: { kind: "number" },
    },
    cell: ({ row: { original: period } }) =>
      period.avgConfidenceScore !== null
        ? `${period.avgConfidenceScore}%`
        : "—",
  },
];

export function PeriodEvolutionTable({
  periods,
}: {
  periods: CannibalizationPeriodSummaryRow[];
}) {
  const table = useDataTable({
    data: periods,
    columns: PERIOD_COLUMNS,
    withSorting: true,
    withFilters: true,
  });
  return (
    <DataTable
      table={table}
      searchPlaceholder="Buscar janela ou período"
      empty={{ title: "Nenhuma janela registrada" }}
    />
  );
}

export function HistoryCasesTable({
  cases,
  onSelectCaseId,
}: {
  cases: CannibalizationCaseListItem[];
  onSelectCaseId: (caseId: string) => void;
}) {
  const columns: ColumnDef<CannibalizationCaseListItem>[] = [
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
          <div className="mt-1 flex flex-wrap gap-1">
            <ClassificationBadge classification={item.latestClassification} />
          </div>
        </>
      ),
    },
    {
      id: "classification",
      header: "Classificação",
      accessorFn: (item) => CLASSIFICATION_LABELS[item.latestClassification],
      meta: { filter: { kind: "select" } },
    },
    {
      id: "status",
      header: "Status e evolução",
      accessorFn: (item) => CASE_STATUS_LABELS[item.status],
      meta: {
        label: "Status",
        filter: { kind: "select" },
        cellClassName: "align-top",
      },
      cell: ({ row: { original: item } }) => (
        <>
          <div className="flex flex-wrap items-center gap-1.5">
            <CaseStatusBadge
              status={item.status}
              reopenedCount={item.reopenedCount}
            />
            <CaseTrendBadge trend={item.trend} />
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            Última revisão: {formatDateTime(item.lastReviewedAt)}
          </div>
        </>
      ),
    },
    {
      id: "trend",
      header: "Evolução",
      accessorFn: (item) => CASE_TREND_LABELS[item.trend],
      meta: { filter: { kind: "select" } },
    },
    {
      id: "primaryUrl",
      header: "URL principal e responsável",
      accessorFn: (item) =>
        `${item.primaryUrl ?? ""} ${item.responsible ?? "Não atribuído"}`.trim(),
      meta: {
        label: "URL principal e responsável",
        filter: { kind: "text" },
        cellClassName: "max-w-xs align-top text-xs",
      },
      cell: ({ row: { original: item } }) => (
        <>
          {item.primaryUrl ? (
            <SafeExternalLink
              url={item.primaryUrl}
              label={item.primaryUrl}
              className="block max-w-60 truncate font-mono text-primary hover:underline"
            />
          ) : (
            <span className="text-muted-foreground">Sem URL principal</span>
          )}
          <div className="mt-1 text-muted-foreground">
            Resp.: {item.responsible ?? "Não atribuído"}
          </div>
        </>
      ),
    },
    {
      id: "decision",
      header: "Decisão / ação sugerida",
      accessorFn: (item) =>
        `${item.latestHumanDecision ? HUMAN_DECISION_LABELS[item.latestHumanDecision] : ""} ${item.suggestedAction ?? ""}`.trim(),
      meta: {
        label: "Decisão / ação sugerida",
        filter: { kind: "text" },
        cellClassName: "max-w-sm align-top text-xs",
      },
      cell: ({ row: { original: item } }) => (
        <>
          {item.latestHumanDecision ? (
            <div className="font-medium text-foreground">
              {HUMAN_DECISION_LABELS[item.latestHumanDecision]}
            </div>
          ) : null}
          <p className="line-clamp-2 text-muted-foreground">
            {item.suggestedAction ?? "—"}
          </p>
        </>
      ),
    },
    {
      id: "snapshots",
      header: "Histórico",
      accessorFn: (item) => item.snapshotsCount,
      meta: {
        ...RIGHT,
        label: "Janelas",
        filter: { kind: "number" },
        cellClassName: "text-right align-top text-xs tabular-nums",
      },
      cell: ({ row: { original: item } }) => (
        <>
          <div>{item.snapshotsCount} janela(s)</div>
          <div className="text-muted-foreground">
            {item.interventionsCount} intervenção(ões)
          </div>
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
          onClick={() => onSelectCaseId(item.id)}
        >
          <History />
          Abrir histórico
        </Button>
      ),
    },
  ];
  const table = useDataTable({
    data: cases,
    columns,
    state: { columnVisibility: { classification: false, trend: false } },
    withSorting: true,
    withFilters: true,
  });
  return (
    <DataTable
      table={table}
      searchPlaceholder="Buscar consulta, URL ou decisão"
      empty={{ title: "Nenhum caso persistido encontrado" }}
    />
  );
}
