import { useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/client/components/EmptyState";
import { PageHeader } from "@/client/components/PageHeader";
import { QueryState } from "@/client/components/QueryState";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/client/components/ui/alert";
import { Button } from "@/client/components/ui/button";
import { CannibalizationDetailDialog } from "@/client/features/cannibalization/CannibalizationDetailDialog";
import { CannibalizationFiltersBar } from "@/client/features/cannibalization/CannibalizationFiltersBar";
import { CannibalizationHealthCard } from "@/client/features/cannibalization/CannibalizationHealthCard";
import { CannibalizationHistoryTab } from "@/client/features/cannibalization/CannibalizationHistoryTab";
import { CannibalizationSummaryCards } from "@/client/features/cannibalization/CannibalizationSummaryCards";
import { CannibalizationTable } from "@/client/features/cannibalization/CannibalizationTable";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/client/components/ui/tabs";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { exportRows, type ExportFormat } from "@/client/lib/exportRows";
import { getCannibalizationReport } from "@/serverFunctions/cannibalization";
import {
  CASE_STATUS_LABELS,
  CLASSIFICATION_LABELS,
  DEVICE_LABELS,
  SEVERITY_LABELS,
  formatMarketLabel,
} from "@/shared/cannibalization";
import type {
  CannibalizationCaseStatus,
  CannibalizationClassification,
  CannibalizationDateRange,
  CannibalizationDeviceFilter,
  CannibalizationQueryDiagnostic,
  CannibalizationReport,
  CannibalizationSeverity,
} from "@/types/schemas/cannibalization";

const ALL_VALUE = "ALL";

async function exportCannibalizationReport(
  report: CannibalizationReport,
  format: ExportFormat,
): Promise<void> {
  await exportRows({
    format,
    feature: "cannibalization",
    filename: `cannibalization-${report.dateRange}`,
    headers: [
      "Consulta",
      "Mercado",
      "Dispositivo",
      "Classificação",
      "Gravidade",
      "Confiança (%)",
      "Hipótese",
      "URLs",
      "Impressões GSC",
      "Cliques GSC",
      "Parcela secundárias (%)",
      "Trocas (rank-tracking)",
      "Coletas",
      "Posição atual",
      "Status do caso",
      "URL principal",
      "Responsável",
      "Reaberturas",
      "Intervenções",
      "Recomendação / ação",
    ],
    rows: report.items.map((item) => [
      item.query,
      formatMarketLabel(item.market),
      DEVICE_LABELS[item.device],
      CLASSIFICATION_LABELS[item.classification],
      SEVERITY_LABELS[item.severity],
      item.confidence.score,
      item.isHypothesis ? "Sim" : "Não",
      item.urls.map((u) => u.url).join(" | "),
      item.metrics.gscTotalImpressions ?? "",
      item.metrics.gscTotalClicks ?? "",
      item.metrics.secondaryUrlShare !== null
        ? Math.round(item.metrics.secondaryUrlShare * 100)
        : "",
      item.metrics.rankTrackingSwitchCount,
      item.metrics.rankTrackingSnapshotCount,
      item.metrics.rankTrackingLatestPosition ?? "",
      item.caseState ? CASE_STATUS_LABELS[item.caseState.status] : "",
      item.caseState?.primaryUrl ?? "",
      item.caseState?.responsible ?? "",
      item.caseState?.reopenedCount ?? 0,
      item.caseState?.interventionsCount ?? 0,
      item.caseState?.suggestedAction ?? item.recommendation,
    ]),
  });
}

export function CannibalizationPage({
  projectId,
  initialConfigId,
  embedded = false,
  dateRange: controlledDateRange,
  onDateRangeChange,
}: {
  projectId: string;
  initialConfigId?: string;
  embedded?: boolean;
  dateRange?: CannibalizationDateRange;
  onDateRangeChange?: (next: CannibalizationDateRange) => void;
}) {
  const [configId, setConfigId] = useState<string>(
    initialConfigId ?? ALL_VALUE,
  );
  const [device, setDevice] = useState<CannibalizationDeviceFilter>("all");
  const [internalDateRange, setInternalDateRange] =
    useState<CannibalizationDateRange>("last_3_months");
  const [classification, setClassification] = useState<
    CannibalizationClassification | typeof ALL_VALUE
  >(ALL_VALUE);
  const [severity, setSeverity] = useState<
    CannibalizationSeverity | typeof ALL_VALUE
  >(ALL_VALUE);
  const [caseStatus, setCaseStatus] = useState<
    CannibalizationCaseStatus | typeof ALL_VALUE
  >(ALL_VALUE);
  const [activeView, setActiveView] = useState<"report" | "history">("report");
  const [queryInput, setQueryInput] = useState("");
  const [urlInput, setUrlInput] = useState("");
  const [selectedItem, setSelectedItem] =
    useState<CannibalizationQueryDiagnostic | null>(null);
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  const dateRange = controlledDateRange ?? internalDateRange;
  const setDateRange = (next: CannibalizationDateRange) => {
    if (onDateRangeChange) {
      onDateRangeChange(next);
    } else {
      setInternalDateRange(next);
    }
  };

  const trimmedQuery = queryInput.trim();
  const trimmedUrl = urlInput.trim();
  const requestInput = useMemo(
    () => ({
      projectId,
      configId: configId === ALL_VALUE ? undefined : configId,
      device,
      dateRange,
      classification: classification === ALL_VALUE ? undefined : classification,
      severity: severity === ALL_VALUE ? undefined : severity,
      caseStatus: caseStatus === ALL_VALUE ? undefined : caseStatus,
      queryFilter: trimmedQuery.length > 0 ? trimmedQuery : undefined,
      urlFilter: trimmedUrl.length > 0 ? trimmedUrl : undefined,
      limit: 200,
    }),
    [
      projectId,
      configId,
      device,
      dateRange,
      classification,
      severity,
      caseStatus,
      trimmedQuery,
      trimmedUrl,
    ],
  );

  const reportQuery = useQuery({
    queryKey: ["cannibalizationReport", requestInput],
    queryFn: () => getCannibalizationReport({ data: requestInput }),
    placeholderData: keepPreviousData,
  });

  const hasActiveFilters =
    trimmedQuery.length > 0 ||
    trimmedUrl.length > 0 ||
    classification !== ALL_VALUE ||
    severity !== ALL_VALUE ||
    caseStatus !== ALL_VALUE ||
    device !== "all" ||
    configId !== ALL_VALUE ||
    dateRange !== "last_3_months";

  const clearFilters = () => {
    setQueryInput("");
    setUrlInput("");
    setClassification(ALL_VALUE);
    setSeverity(ALL_VALUE);
    setCaseStatus(ALL_VALUE);
    setDevice("all");
    setConfigId(ALL_VALUE);
    setDateRange("last_3_months");
  };

  const handleExport = async (
    report: CannibalizationReport,
    format: ExportFormat,
  ) => {
    if (isExporting || reportQuery.isPlaceholderData) return;
    setIsExporting(true);
    try {
      await exportCannibalizationReport(report, format);
    } catch (error) {
      toast.error(getStandardErrorMessage(error, "Falha na exportação"));
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className={embedded ? "space-y-4 p-4" : "space-y-6"}>
      {!embedded ? (
        <PageHeader
          title="Conflitos entre URLs (Canibalização)"
          description="Cruzamento do Google Search Console (query × page) com posições e alternância de URLs do rank-tracking por mercado, dispositivo e período."
          actions={
            <Button
              variant="outline"
              size="sm"
              onClick={() => void reportQuery.refetch()}
              disabled={reportQuery.isFetching}
            >
              <RefreshCw
                className={reportQuery.isFetching ? "animate-spin" : undefined}
              />
              Atualizar análise
            </Button>
          }
        />
      ) : null}

      <Tabs
        value={activeView}
        onValueChange={(value: unknown) => {
          if (value === "report" || value === "history") setActiveView(value);
        }}
      >
        <TabsList>
          <TabsTrigger value="report">Relatório de conflitos</TabsTrigger>
          <TabsTrigger value="history">
            Histórico e evolução dos casos
          </TabsTrigger>
        </TabsList>

        <TabsContent value="report" className="mt-4">
          <QueryState
            query={reportQuery}
            errorFallback="Não foi possível carregar a análise de conflitos entre URLs."
          >
            {(report) => (
              <div className="space-y-5">
                {!report.gscStatus.connected ? (
                  <Alert variant="warning">
                    <AlertTriangle />
                    <AlertTitle>
                      Google Search Console não conectado — modo hipótese ativo
                    </AlertTitle>
                    <AlertDescription>
                      Sem dados do GSC, os diagnósticos usam apenas URLs e
                      trocas de posição do rank-tracking nos últimos{" "}
                      {report.lookbackDays} dias. Cliques e impressões não são
                      estimados nem inventados.
                    </AlertDescription>
                  </Alert>
                ) : null}

                <CannibalizationHealthCard
                  health={report.health}
                  coverage={report.coverage}
                  lookbackDays={report.lookbackDays}
                  gscConnected={report.gscStatus.connected}
                />

                <CannibalizationSummaryCards
                  summary={report.summary}
                  activeClassification={classification}
                  onSelectClassification={setClassification}
                />

                <CannibalizationFiltersBar
                  markets={report.markets}
                  configId={configId}
                  onConfigIdChange={setConfigId}
                  device={device}
                  onDeviceChange={setDevice}
                  dateRange={dateRange}
                  onDateRangeChange={setDateRange}
                  classification={classification}
                  onClassificationChange={setClassification}
                  severity={severity}
                  onSeverityChange={setSeverity}
                  caseStatus={caseStatus}
                  onCaseStatusChange={setCaseStatus}
                  queryInput={queryInput}
                  onQueryInputChange={setQueryInput}
                  urlInput={urlInput}
                  onUrlInputChange={setUrlInput}
                  hasActiveFilters={hasActiveFilters}
                  onClearFilters={clearFilters}
                  embedded={embedded}
                  isFetching={reportQuery.isFetching}
                  onRefresh={() => void reportQuery.refetch()}
                  isExporting={isExporting}
                  canExport={
                    !reportQuery.isPlaceholderData && report.items.length > 0
                  }
                  onExport={(format) => void handleExport(report, format)}
                />

                {report.items.length === 0 ? (
                  <EmptyState
                    kind={hasActiveFilters ? "filtered" : "no-data"}
                    title="Nenhuma consulta encontrada para os filtros atuais"
                    description={
                      report.markets.length === 0 && !report.gscStatus.connected
                        ? "Configure palavras-chave no rank-tracking ou conecte o Google Search Console para iniciar a detecção de conflitos entre URLs."
                        : "Tente limpar ou ajustar os filtros de termo, URL, gravidade, classificação, status ou período."
                    }
                  />
                ) : (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span>
                        Exibindo {report.items.length.toLocaleString("pt-BR")}{" "}
                        de {report.totalMatchingCount.toLocaleString("pt-BR")}{" "}
                        combinação(ões) correspondente(s)
                        {report.totalMatchingCount !==
                        report.summary.totalAnalyzed
                          ? ` (${report.summary.totalAnalyzed.toLocaleString("pt-BR")} na análise completa)`
                          : ""}
                      </span>
                      {report.gscStatus.range ? (
                        <span>
                          Janela GSC: {report.gscStatus.range.startDate} a{" "}
                          {report.gscStatus.range.endDate}
                        </span>
                      ) : null}
                    </div>
                    <CannibalizationTable
                      items={report.items}
                      lookbackDays={report.lookbackDays}
                      onSelectItem={(item) => {
                        setSelectedCaseId(null);
                        setSelectedItem(item);
                      }}
                    />
                  </div>
                )}

                {report.limitations.length > 0 ? (
                  <div className="rounded-lg border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
                    <div className="mb-1 font-medium text-foreground">
                      Limitações e cobertura da análise
                    </div>
                    <ul className="list-disc space-y-1 pl-4">
                      {report.limitations.map((limitation) => (
                        <li key={limitation}>{limitation}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            )}
          </QueryState>
        </TabsContent>

        <TabsContent value="history" className="mt-4">
          <CannibalizationHistoryTab
            projectId={projectId}
            configId={configId === ALL_VALUE ? undefined : configId}
            onSelectCaseId={(caseId) => {
              setSelectedItem(null);
              setSelectedCaseId(caseId);
            }}
          />
        </TabsContent>
      </Tabs>

      <CannibalizationDetailDialog
        key={selectedItem?.id ?? selectedCaseId ?? "closed"}
        projectId={projectId}
        item={selectedItem}
        caseId={selectedCaseId}
        open={selectedItem !== null || selectedCaseId !== null}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedItem(null);
            setSelectedCaseId(null);
          }
        }}
      />
    </div>
  );
}
