import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { History, Link2, Search } from "lucide-react";
import { EmptyState } from "@/client/components/EmptyState";
import { QueryState } from "@/client/components/QueryState";
import { SafeExternalLink } from "@/client/components/SafeExternalLink";
import { Button } from "@/client/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/client/components/ui/card";
import { Input } from "@/client/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/client/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/client/components/ui/table";
import {
  CaseStatusBadge,
  CaseTrendBadge,
  ClassificationBadge,
} from "@/client/features/cannibalization/CannibalizationBadges";
import { getCannibalizationHistory } from "@/serverFunctions/cannibalization";
import {
  CANNIBALIZATION_DATE_RANGE_LABELS,
  CASE_STATUS_LABELS,
  DEVICE_LABELS,
  HUMAN_DECISION_LABELS,
  formatMarketLabel,
} from "@/shared/cannibalization";
import {
  CANNIBALIZATION_CASE_STATUSES,
  type CannibalizationCaseStatus,
} from "@/types/schemas/cannibalization";

const ALL_VALUE = "ALL";

function isCaseStatus(value: string): value is CannibalizationCaseStatus {
  return CANNIBALIZATION_CASE_STATUSES.some((item) => item === value);
}

function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  });
}

export function CannibalizationHistoryTab({
  projectId,
  configId,
  onSelectCaseId,
}: {
  projectId: string;
  configId?: string;
  onSelectCaseId: (caseId: string) => void;
}) {
  const [statusFilter, setStatusFilter] = useState<
    CannibalizationCaseStatus | typeof ALL_VALUE
  >(ALL_VALUE);
  const [queryInput, setQueryInput] = useState("");
  const [urlInput, setUrlInput] = useState("");

  const trimmedQuery = queryInput.trim();
  const trimmedUrl = urlInput.trim();

  const requestInput = useMemo(
    () => ({
      projectId,
      configId,
      status: statusFilter === ALL_VALUE ? undefined : statusFilter,
      queryFilter: trimmedQuery.length > 0 ? trimmedQuery : undefined,
      urlFilter: trimmedUrl.length > 0 ? trimmedUrl : undefined,
      limit: 200,
    }),
    [projectId, configId, statusFilter, trimmedQuery, trimmedUrl],
  );

  const historyQuery = useQuery({
    queryKey: ["cannibalizationHistory", requestInput],
    queryFn: () => getCannibalizationHistory({ data: requestInput }),
  });

  const statusOptions = [
    { value: ALL_VALUE, label: "Todos os status" },
    ...CANNIBALIZATION_CASE_STATUSES.map((value) => ({
      value,
      label: CASE_STATUS_LABELS[value],
    })),
  ];

  return (
    <QueryState
      query={historyQuery}
      errorFallback="Não foi possível carregar o histórico de conflitos."
    >
      {(overview) => (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Card>
              <CardHeader className="pb-1">
                <CardTitle className="text-xs font-medium text-muted-foreground">
                  Casos persistidos
                </CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-semibold tabular-nums">
                {overview.totalCases}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-1">
                <CardTitle className="text-xs font-medium text-muted-foreground">
                  Em aberto / tratamento
                </CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-semibold tabular-nums">
                {overview.statusCounts.open + overview.statusCounts.in_progress}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-1">
                <CardTitle className="text-xs font-medium text-muted-foreground">
                  Resolvidos
                </CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-semibold tabular-nums">
                {overview.statusCounts.resolved}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-1">
                <CardTitle className="text-xs font-medium text-muted-foreground">
                  Reaberturas
                </CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-semibold tabular-nums">
                {overview.totalReopenings}
                <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                  ({overview.statusCounts.reopened} ativos)
                </span>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-1">
                <CardTitle className="text-xs font-medium text-muted-foreground">
                  Intervenções registradas
                </CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-semibold tabular-nums">
                {overview.totalInterventions}
              </CardContent>
            </Card>
          </div>

          {overview.periodEvolution.length > 0 ? (
            <div className="space-y-2">
              <h3 className="text-sm font-medium">
                Evolução por período ({overview.periodEvolution.length})
              </h3>
              <div className="overflow-x-auto rounded-lg border border-border bg-card">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Janela analisada</TableHead>
                      <TableHead>Período</TableHead>
                      <TableHead className="text-right">Casos</TableHead>
                      <TableHead className="text-right">
                        Conflito provável
                      </TableHead>
                      <TableHead className="text-right">Duplicação</TableHead>
                      <TableHead className="text-right">
                        Variante legítima
                      </TableHead>
                      <TableHead className="text-right">
                        Confiança média
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {overview.periodEvolution.map((period) => (
                      <TableRow
                        key={`${period.dateRange}-${period.windowStart}-${period.windowEnd}`}
                      >
                        <TableCell className="font-medium tabular-nums">
                          {period.windowStart} a {period.windowEnd}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {CANNIBALIZATION_DATE_RANGE_LABELS[period.dateRange]}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {period.casesCount}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {period.probableConflictCount}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {period.duplicationCount}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {period.legitimateVariantCount}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {period.avgConfidenceScore !== null
                            ? `${period.avgConfidenceScore}%`
                            : "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          ) : null}

          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-muted/20 p-3">
              <div className="relative min-w-52 flex-1">
                <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
                <Input
                  value={queryInput}
                  onChange={(event) => setQueryInput(event.target.value)}
                  placeholder="Filtrar histórico por consulta..."
                  className="pl-8"
                  aria-label="Filtrar histórico por consulta"
                />
              </div>
              <div className="relative min-w-52 flex-1">
                <Link2 className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
                <Input
                  value={urlInput}
                  onChange={(event) => setUrlInput(event.target.value)}
                  placeholder="Filtrar histórico por URL..."
                  className="pl-8"
                  aria-label="Filtrar histórico por URL"
                />
              </div>
              <Select
                items={statusOptions}
                value={statusFilter}
                onValueChange={(value) => {
                  if (value === ALL_VALUE) setStatusFilter(ALL_VALUE);
                  else if (value != null && isCaseStatus(value)) {
                    setStatusFilter(value);
                  }
                }}
              >
                <SelectTrigger
                  size="sm"
                  className="w-48"
                  aria-label="Status do caso"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {statusOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {overview.cases.length === 0 ? (
              <EmptyState
                kind={
                  statusFilter !== ALL_VALUE || trimmedQuery || trimmedUrl
                    ? "filtered"
                    : "no-data"
                }
                title="Nenhum caso persistido encontrado"
                description="Execute a análise na aba de relatório para detectar e registrar automaticamente os casos e janelas do projeto."
              />
            ) : (
              <div className="overflow-x-auto rounded-lg border border-border bg-card">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Consulta e mercado</TableHead>
                      <TableHead>Status e evolução</TableHead>
                      <TableHead>URL principal e responsável</TableHead>
                      <TableHead>Decisão / ação sugerida</TableHead>
                      <TableHead className="text-right">Histórico</TableHead>
                      <TableHead className="text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {overview.cases.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="max-w-xs align-top">
                          <div className="font-medium">{item.query}</div>
                          <div className="text-xs text-muted-foreground">
                            {formatMarketLabel(item.market)} ·{" "}
                            {DEVICE_LABELS[item.device]}
                          </div>
                          <div className="mt-1 flex flex-wrap gap-1">
                            <ClassificationBadge
                              classification={item.latestClassification}
                            />
                          </div>
                        </TableCell>
                        <TableCell className="align-top">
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
                        </TableCell>
                        <TableCell className="max-w-xs align-top text-xs">
                          {item.primaryUrl ? (
                            <SafeExternalLink
                              url={item.primaryUrl}
                              label={item.primaryUrl}
                              className="block max-w-60 truncate font-mono text-primary hover:underline"
                            />
                          ) : (
                            <span className="text-muted-foreground">
                              Sem URL principal
                            </span>
                          )}
                          <div className="mt-1 text-muted-foreground">
                            Resp.: {item.responsible ?? "Não atribuído"}
                          </div>
                        </TableCell>
                        <TableCell className="max-w-sm align-top text-xs">
                          {item.latestHumanDecision ? (
                            <div className="font-medium text-foreground">
                              {HUMAN_DECISION_LABELS[item.latestHumanDecision]}
                            </div>
                          ) : null}
                          <p className="line-clamp-2 text-muted-foreground">
                            {item.suggestedAction ?? "—"}
                          </p>
                        </TableCell>
                        <TableCell className="text-right align-top text-xs tabular-nums">
                          <div>{item.snapshotsCount} janela(s)</div>
                          <div className="text-muted-foreground">
                            {item.interventionsCount} intervenção(ões)
                          </div>
                        </TableCell>
                        <TableCell className="text-right align-top">
                          <Button
                            variant="outline"
                            size="xs"
                            onClick={() => onSelectCaseId(item.id)}
                          >
                            <History />
                            Abrir histórico
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
        </div>
      )}
    </QueryState>
  );
}
