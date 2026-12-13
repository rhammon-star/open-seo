import { useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { AlertTriangle, RefreshCw, Search } from "lucide-react";
import { EmptyState } from "@/client/components/EmptyState";
import { PageHeader } from "@/client/components/PageHeader";
import { QueryState } from "@/client/components/QueryState";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/client/components/ui/alert";
import { Button } from "@/client/components/ui/button";
import { Input } from "@/client/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/client/components/ui/select";
import { CannibalizationDetailDialog } from "@/client/features/cannibalization/CannibalizationDetailDialog";
import { CannibalizationSummaryCards } from "@/client/features/cannibalization/CannibalizationSummaryCards";
import { CannibalizationTable } from "@/client/features/cannibalization/CannibalizationTable";
import { getCannibalizationReport } from "@/serverFunctions/cannibalization";
import {
  CLASSIFICATION_LABELS,
  DEVICE_LABELS,
  formatMarketLabel,
} from "@/shared/cannibalization";
import {
  CANNIBALIZATION_CLASSIFICATIONS,
  CANNIBALIZATION_DEVICES,
  type CannibalizationClassification,
  type CannibalizationDeviceFilter,
  type CannibalizationQueryDiagnostic,
} from "@/types/schemas/cannibalization";

const ALL_VALUE = "ALL";

export function CannibalizationPage({
  projectId,
  initialConfigId,
}: {
  projectId: string;
  initialConfigId?: string;
}) {
  const [configId, setConfigId] = useState<string>(
    initialConfigId ?? ALL_VALUE,
  );
  const [device, setDevice] = useState<CannibalizationDeviceFilter>("all");
  const [classification, setClassification] = useState<
    CannibalizationClassification | typeof ALL_VALUE
  >(ALL_VALUE);
  const [queryInput, setQueryInput] = useState("");
  const [selectedItem, setSelectedItem] =
    useState<CannibalizationQueryDiagnostic | null>(null);

  const trimmedQuery = queryInput.trim();
  const requestInput = useMemo(
    () => ({
      projectId,
      configId: configId === ALL_VALUE ? undefined : configId,
      device,
      classification: classification === ALL_VALUE ? undefined : classification,
      queryFilter: trimmedQuery.length > 0 ? trimmedQuery : undefined,
      limit: 100,
    }),
    [projectId, configId, device, classification, trimmedQuery],
  );

  const reportQuery = useQuery({
    queryKey: ["cannibalizationReport", requestInput],
    queryFn: () => getCannibalizationReport({ data: requestInput }),
    placeholderData: keepPreviousData,
  });

  const deviceOptions = CANNIBALIZATION_DEVICES.map((value) => ({
    value,
    label: DEVICE_LABELS[value],
  }));

  const classificationOptions = [
    { value: ALL_VALUE, label: "Todas as classificações" },
    ...CANNIBALIZATION_CLASSIFICATIONS.map((value) => ({
      value,
      label: CLASSIFICATION_LABELS[value],
    })),
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Conflitos entre URLs (Canibalização)"
        description="Cruzamento dos últimos 90 dias do Google Search Console (query × page) com posições e alternância de URLs do rank-tracking por mercado e dispositivo."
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

      <QueryState
        query={reportQuery}
        errorFallback="Não foi possível carregar a análise de conflitos entre URLs."
      >
        {(report) => {
          const marketOptions = [
            { value: ALL_VALUE, label: "Todos os mercados" },
            ...report.markets
              .filter((m): m is typeof m & { configId: string } =>
                Boolean(m.configId),
              )
              .map((market) => ({
                value: market.configId,
                label: `${market.domain} · ${formatMarketLabel(market)}`,
              })),
          ];

          return (
            <div className="space-y-5">
              {!report.gscStatus.connected ? (
                <Alert variant="warning">
                  <AlertTriangle />
                  <AlertTitle>
                    Google Search Console não conectado — modo hipótese ativo
                  </AlertTitle>
                  <AlertDescription>
                    Sem dados do GSC, os diagnósticos usam apenas URLs e trocas
                    de posição do rank-tracking nos últimos 90 dias. Cliques e
                    impressões não são estimados nem inventados.
                  </AlertDescription>
                </Alert>
              ) : null}

              <CannibalizationSummaryCards
                summary={report.summary}
                activeClassification={classification}
                onSelectClassification={setClassification}
              />

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-56 flex-1">
                  <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
                  <Input
                    value={queryInput}
                    onChange={(event) => setQueryInput(event.target.value)}
                    placeholder="Filtrar consulta (ex.: jaleco feminino)..."
                    className="pl-8"
                    aria-label="Filtrar consulta"
                  />
                </div>

                {marketOptions.length > 1 ? (
                  <Select
                    items={marketOptions}
                    value={configId}
                    onValueChange={(value) => {
                      if (value != null) setConfigId(value);
                    }}
                  >
                    <SelectTrigger
                      size="sm"
                      className="w-64"
                      aria-label="Mercado do rank-tracking"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {marketOptions.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : null}

                <Select
                  items={deviceOptions}
                  value={device}
                  onValueChange={(value) => {
                    if (
                      value === "all" ||
                      value === "desktop" ||
                      value === "mobile"
                    ) {
                      setDevice(value);
                    }
                  }}
                >
                  <SelectTrigger
                    size="sm"
                    className="w-44"
                    aria-label="Dispositivo"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {deviceOptions.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select
                  items={classificationOptions}
                  value={classification}
                  onValueChange={(value) => {
                    if (value != null) setClassification(value);
                  }}
                >
                  <SelectTrigger
                    size="sm"
                    className="w-48"
                    aria-label="Classificação"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {classificationOptions.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {report.items.length === 0 ? (
                <EmptyState
                  kind={
                    trimmedQuery ||
                    classification !== ALL_VALUE ||
                    device !== "all"
                      ? "filtered"
                      : "no-data"
                  }
                  title="Nenhuma consulta encontrada para os filtros atuais"
                  description={
                    report.markets.length === 0 && !report.gscStatus.connected
                      ? "Configure palavras-chave no rank-tracking ou conecte o Google Search Console para iniciar a detecção de conflitos entre URLs."
                      : "Tente limpar o filtro de consulta, dispositivo ou classificação."
                  }
                />
              ) : (
                <CannibalizationTable
                  items={report.items}
                  onSelectItem={setSelectedItem}
                />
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
          );
        }}
      </QueryState>

      <CannibalizationDetailDialog
        item={selectedItem}
        open={selectedItem !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedItem(null);
        }}
      />
    </div>
  );
}
