import { Activity, AlertCircle, Link2, ShieldCheck } from "lucide-react";
import { Badge } from "@/client/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/client/components/ui/card";
import { formatHealthScore } from "@/shared/cannibalization";
import type {
  CannibalizationCoverage,
  CannibalizationHealth,
  CannibalizationHealthStatus,
} from "@/types/schemas/cannibalization";

const HEALTH_STATUS_META: Record<
  CannibalizationHealthStatus,
  {
    label: string;
    variant: "success" | "warning" | "destructive" | "secondary";
  }
> = {
  healthy: { label: "Saudável", variant: "success" },
  warning: { label: "Atenção", variant: "warning" },
  critical: { label: "Crítico", variant: "destructive" },
  unavailable: { label: "Indisponível", variant: "secondary" },
};

export function CannibalizationHealthCard({
  health,
  coverage,
  lookbackDays,
  gscConnected,
}: {
  health: CannibalizationHealth;
  coverage: CannibalizationCoverage;
  lookbackDays: number;
  gscConnected: boolean;
}) {
  const statusMeta = HEALTH_STATUS_META[health.status];
  const coveragePct =
    coverage.coverageRatio !== null
      ? Math.round(coverage.coverageRatio * 100)
      : null;

  return (
    <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center justify-between gap-2 text-sm font-medium">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="size-4 text-muted-foreground" />
              Saúde proposta
            </span>
            <Badge variant={statusMeta.variant} size="sm">
              {statusMeta.label}
            </Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-1.5">
          {health.available ? (
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-semibold tabular-nums">
                {formatHealthScore(health.score)}
              </span>
              <span className="text-xs text-muted-foreground">/ 100</span>
            </div>
          ) : (
            <div className="text-2xl font-semibold text-muted-foreground">
              Indisponível
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            Fórmula: <span className="font-mono">{health.formula}</span>
          </p>
          <p className="text-xs text-muted-foreground">
            {health.substitutedFormula
              ? `Cálculo: ${health.substitutedFormula}`
              : "Sem amostra avaliável no período selecionado."}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-1.5 text-sm font-medium">
            <AlertCircle className="size-4 text-muted-foreground" />
            Consultas distintas afetadas
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-1.5">
          <div className="text-2xl font-semibold tabular-nums">
            {health.available
              ? health.affectedQueriesCount.toLocaleString("pt-BR")
              : "Indisponível"}
          </div>
          <p className="text-xs text-muted-foreground">
            {health.available
              ? `${health.probableConflictQueriesCount.toLocaleString("pt-BR")} em provável conflito · ${health.duplicationQueriesCount.toLocaleString("pt-BR")} por duplicação`
              : "Sem consultas com amostra no período."}
          </p>
          <p className="text-xs text-muted-foreground">
            Avaliáveis: {health.evaluableQueriesCount.toLocaleString("pt-BR")}{" "}
            de {coverage.totalAnalyzedQueriesCount.toLocaleString("pt-BR")}{" "}
            distintas
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-1.5 text-sm font-medium">
            <Link2 className="size-4 text-muted-foreground" />
            URLs distintas afetadas
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-1.5">
          <div className="text-2xl font-semibold tabular-nums">
            {health.available
              ? health.affectedUrlsCount.toLocaleString("pt-BR")
              : "Indisponível"}
          </div>
          <p className="text-xs text-muted-foreground">
            {health.available
              ? `${health.probableConflictUrlsCount.toLocaleString("pt-BR")} em provável conflito`
              : "Nenhuma URL em conflito identificada."}
          </p>
          <p className="text-xs text-muted-foreground">
            Total observadas:{" "}
            {coverage.totalObservedUrlsCount.toLocaleString("pt-BR")} URL(s)
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center justify-between gap-2 text-sm font-medium">
            <span className="inline-flex items-center gap-1.5">
              <Activity className="size-4 text-muted-foreground" />
              Cobertura ({lookbackDays}d)
            </span>
            {coveragePct !== null ? (
              <Badge variant="outline" size="sm">
                {coveragePct}%
              </Badge>
            ) : null}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-1.5">
          <div className="text-2xl font-semibold tabular-nums">
            {coverage.evaluableQueriesCount.toLocaleString("pt-BR")}{" "}
            <span className="text-sm font-normal text-muted-foreground">
              avaliáveis
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            GSC + rank: {coverage.bothSourcesQueriesCount} · GSC:{" "}
            {coverage.gscOnlyQueriesCount} · Rank:{" "}
            {coverage.rankOnlyQueriesCount}
          </p>
          <p className="text-xs text-muted-foreground">
            {gscConnected
              ? `${coverage.gscQueriesCount.toLocaleString("pt-BR")} no GSC (${coverage.gscMultiUrlQueriesCount.toLocaleString("pt-BR")} multi-URL) · ${coverage.trackedKeywordsCount.toLocaleString("pt-BR")} monitoradas`
              : `GSC desconectado · ${coverage.trackedKeywordsCount.toLocaleString("pt-BR")} monitoradas no rank-tracking`}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
