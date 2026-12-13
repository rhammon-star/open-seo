import { useMemo, useState, type FormEvent } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronUp, GitCompare, ShieldAlert } from "lucide-react";
import { ScoreBadge } from "@/client/components/table/ScoreBadge";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/client/components/ui/card";
import { Input } from "@/client/components/ui/input";
import { Spinner } from "@/client/components/ui/spinner";
import { PersonalDifficultyFactorList } from "@/client/features/personalDifficulty/PersonalDifficultyFactorList";
import {
  comparePersonalDifficulty,
  getPersonalDifficulty,
} from "@/serverFunctions/personalDifficulty";
import {
  PERSONAL_DIFFICULTY_CONFIDENCE_LABELS,
  normalizeDomainInput,
} from "@/shared/personalDifficulty";
import type { SerpResultItem } from "@/types/keywords";
import type {
  PersonalDifficultyConfidenceLevel,
  PersonalDifficultyEstimate,
  PersonalDifficultySerpItem,
} from "@/types/schemas/personalDifficulty";

const CONFIDENCE_VARIANTS: Record<
  PersonalDifficultyConfidenceLevel,
  "info" | "warning" | "outline"
> = {
  high: "info",
  medium: "warning",
  low: "outline",
};

function toSerpSnapshotItems(
  items: SerpResultItem[],
): PersonalDifficultySerpItem[] {
  return items.slice(0, 100).map((item) => ({
    rank: item.rank,
    title: item.title,
    url: item.url,
    domain: item.domain,
    description: item.description,
    referringDomains: item.referringDomains,
    backlinks: item.backlinks,
  }));
}

function DomainScoreBox({
  title,
  estimate,
}: {
  title: string;
  estimate: PersonalDifficultyEstimate;
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-2.5">
      <div className="text-[11px] font-medium text-muted-foreground">
        {title}
      </div>
      <div className="mt-0.5 truncate font-mono text-xs text-foreground">
        {estimate.targetDomain ?? "Domínio não configurado"}
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        {estimate.available && estimate.personalizedDifficulty !== null ? (
          <ScoreBadge value={estimate.personalizedDifficulty} />
        ) : (
          <Badge variant="secondary" size="sm">
            Oculta (sem evidência)
          </Badge>
        )}
        <span className="text-[11px] text-muted-foreground">
          Cobertura {Math.round(estimate.coverage.weightCoverageRatio * 100)}%
        </span>
      </div>
    </div>
  );
}

export function PersonalDifficultyCard({
  projectId,
  keyword,
  generalKd,
  locationCode,
  locationName,
  serpItems,
}: {
  projectId: string;
  keyword: string;
  generalKd: number | null;
  locationCode?: number;
  locationName?: string;
  serpItems: SerpResultItem[];
}) {
  const [showDetails, setShowDetails] = useState(false);
  const [domainDraft, setDomainDraft] = useState("");
  const [comparisonDomain, setComparisonDomain] = useState<string | null>(null);

  const normalizedSerp = useMemo(
    () => toSerpSnapshotItems(serpItems),
    [serpItems],
  );

  const estimateQuery = useQuery({
    queryKey: [
      "personalDifficulty",
      projectId,
      keyword,
      locationCode ?? null,
      locationName ?? null,
      generalKd,
      normalizedSerp.length,
      normalizedSerp[0]?.url ?? null,
    ],
    queryFn: () =>
      getPersonalDifficulty({
        data: {
          projectId,
          keyword,
          locationCode,
          locationName,
          generalKd,
          serpItems: normalizedSerp.length > 0 ? normalizedSerp : undefined,
        },
      }),
    placeholderData: keepPreviousData,
  });

  const comparisonQuery = useQuery({
    queryKey: [
      "personalDifficultyCompare",
      projectId,
      keyword,
      comparisonDomain,
      locationCode ?? null,
      locationName ?? null,
      generalKd,
      normalizedSerp.length,
      normalizedSerp[0]?.url ?? null,
    ],
    queryFn: () =>
      comparePersonalDifficulty({
        data: {
          projectId,
          keyword,
          comparisonDomain: comparisonDomain!,
          locationCode,
          locationName,
          generalKd,
          serpItems: normalizedSerp.length > 0 ? normalizedSerp : undefined,
        },
      }),
    enabled: Boolean(comparisonDomain),
  });

  const handleCompareSubmit = (event: FormEvent) => {
    event.preventDefault();
    const normalized = normalizeDomainInput(domainDraft);
    setComparisonDomain(normalized);
  };

  const estimate = estimateQuery.data;
  const comparison = comparisonQuery.data;

  return (
    <Card size="sm" className="shrink-0">
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-sm font-semibold">
            Dificuldade personalizada vs. KD geral
          </CardTitle>
          {estimate ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge
                variant={CONFIDENCE_VARIANTS[estimate.confidence.level]}
                size="sm"
              >
                Confiança{" "}
                {PERSONAL_DIFFICULTY_CONFIDENCE_LABELS[
                  estimate.confidence.level
                ].toLowerCase()}{" "}
                ({estimate.confidence.score}%)
              </Badge>
              <Badge variant="outline" size="sm">
                Cobertura{" "}
                {Math.round(estimate.coverage.weightCoverageRatio * 100)}% (
                {estimate.coverage.availableFactorsCount}/
                {estimate.coverage.totalFactorsCount})
              </Badge>
            </div>
          ) : null}
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        {estimateQuery.isPending && !estimate ? (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Spinner className="size-3.5" />
            Calculando dificuldade personalizada para o projeto…
          </div>
        ) : estimate ? (
          <>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg border border-border bg-muted/20 p-2.5">
                <div className="text-[11px] font-medium text-muted-foreground">
                  KD geral (mercado)
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  <ScoreBadge value={estimate.generalKd} />
                  <span className="text-[11px] text-muted-foreground">
                    Preservada
                  </span>
                </div>
              </div>

              <div className="rounded-lg border border-border bg-muted/20 p-2.5">
                <div className="truncate text-[11px] font-medium text-muted-foreground">
                  KD personalizada
                  {estimate.targetDomain ? ` (${estimate.targetDomain})` : ""}
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  {estimate.available &&
                  estimate.personalizedDifficulty !== null ? (
                    <ScoreBadge value={estimate.personalizedDifficulty} />
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
                      <ShieldAlert className="size-3.5" />
                      Oculta
                    </span>
                  )}
                </div>
              </div>
            </div>

            {!estimate.available && estimate.hiddenReason ? (
              <p className="text-xs text-muted-foreground">
                {estimate.hiddenReason}
              </p>
            ) : null}

            <form
              onSubmit={handleCompareSubmit}
              className="flex flex-wrap items-center gap-2"
            >
              <Input
                value={domainDraft}
                onChange={(e) => setDomainDraft(e.target.value)}
                placeholder="Comparar outro domínio (ex.: concorrente.com.br)"
                className="h-7 flex-1 text-xs"
                aria-label="Comparar outro domínio"
              />
              <Button
                type="submit"
                variant="outline"
                size="xs"
                disabled={
                  !normalizeDomainInput(domainDraft) ||
                  comparisonQuery.isFetching
                }
              >
                <GitCompare data-icon="inline-start" />
                Comparar
              </Button>
              {comparisonDomain ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => {
                    setComparisonDomain(null);
                    setDomainDraft("");
                  }}
                >
                  Limpar
                </Button>
              ) : null}
            </form>

            {comparison ? (
              <div className="space-y-2 rounded-lg border border-border bg-muted/10 p-2.5">
                <div className="flex items-center justify-between text-xs font-medium">
                  <span>
                    Comparação para &ldquo;{comparison.keyword}&rdquo;
                  </span>
                  {comparison.delta !== null ? (
                    <span className="tabular-nums text-muted-foreground">
                      Diferença:{" "}
                      {comparison.delta > 0
                        ? `+${comparison.delta}`
                        : comparison.delta}{" "}
                      pts
                    </span>
                  ) : null}
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <DomainScoreBox
                    title="Domínio do projeto"
                    estimate={comparison.primary}
                  />
                  <DomainScoreBox
                    title="Domínio comparado"
                    estimate={comparison.comparison}
                  />
                </div>
              </div>
            ) : null}

            <div className="flex items-center justify-between">
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => setShowDetails((current) => !current)}
              >
                {showDetails ? (
                  <ChevronUp data-icon="inline-start" />
                ) : (
                  <ChevronDown data-icon="inline-start" />
                )}
                {showDetails
                  ? "Ocultar fatores e pesos"
                  : "Ver fatores, pesos e limitações"}
              </Button>
            </div>

            {showDetails ? (
              <div className="space-y-2.5">
                <PersonalDifficultyFactorList factors={estimate.factors} />
                {estimate.limitations.length > 0 ? (
                  <div className="rounded-md border border-border bg-muted/30 p-2 text-[11px] text-muted-foreground">
                    <div className="mb-1 font-medium text-foreground">
                      Limitações atuais
                    </div>
                    <ul className="list-disc space-y-0.5 pl-4">
                      {estimate.limitations.map((limitation) => (
                        <li key={limitation}>{limitation}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            ) : null}
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
