import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Info, RefreshCw, TrendingUp } from "lucide-react";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import { Card } from "@/client/components/ui/card";
import { QueryError } from "@/client/components/QueryState";
import { SkeletonTableRows } from "@/client/components/SkeletonPresets";
import { CompetitorEvolutionChart } from "@/client/features/competitorHistory/CompetitorEvolutionChart";
import {
  CompetitorEvolutionFilters,
  DOMAIN_FILTER_ALL,
  DOMAIN_FILTER_RIVALS_ONLY,
  TERM_GROUP_ALL,
} from "@/client/features/competitorHistory/CompetitorEvolutionFilters";
import { CompetitorEvolutionStatusNotice } from "@/client/features/competitorHistory/CompetitorEvolutionStatusNotice";
import { CompetitorEvolutionTable } from "@/client/features/competitorHistory/CompetitorEvolutionTable";
import {
  captureCompetitorSeries,
  getCompetitorSeriesChanges,
  getCompetitorSeriesOverview,
} from "@/serverFunctions/competitorHistory";
import {
  COMPETITOR_CATEGORY_PLURAL_LABELS,
  filterCompetitorChanges,
  formatCompetitorDate,
  getCompetitorCollectionState,
  pickDefaultComparisonDates,
  summarizeCompetitorChanges,
} from "@/shared/competitorHistory";
import type {
  CompetitorChangeDisplayCategory,
  CompetitorSeriesChange,
} from "@/types/schemas/competitorHistory";
import type { KeywordGapDevice } from "@/types/schemas/keywordGap";

const EMPTY_CHANGES: CompetitorSeriesChange[] = [];

const SUMMARY_CARDS: readonly CompetitorChangeDisplayCategory[] = [
  "gain",
  "loss",
  "entered",
  "exited",
  "url_changed",
  "collection_failed",
] as const;

export function CompetitorEvolutionPanel({
  projectId,
}: {
  projectId: string;
}) {
  const queryClient = useQueryClient();
  const [device, setDevice] = useState<KeywordGapDevice>("all");
  const [pickedFromDate, setPickedFromDate] = useState<string>("");
  const [pickedToDate, setPickedToDate] = useState<string>("");
  const [domainFilter, setDomainFilter] = useState<string>(DOMAIN_FILTER_ALL);
  const [termGroupId, setTermGroupId] = useState<string>(TERM_GROUP_ALL);
  const [categoryFilter, setCategoryFilter] = useState<
    CompetitorChangeDisplayCategory | "all"
  >("all");
  const [search, setSearch] = useState("");

  const overviewQuery = useQuery({
    queryKey: ["competitor-series-overview", projectId, device],
    queryFn: () =>
      getCompetitorSeriesOverview({
        data: { projectId, device },
      }),
    staleTime: 5 * 60_000,
  });

  const captureMutation = useMutation({
    mutationFn: () =>
      captureCompetitorSeries({
        data: { projectId, device, includeTrackerHistory: true },
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["competitor-series-overview", projectId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["competitor-series-changes", projectId],
        }),
      ]);
    },
  });

  const overview = overviewQuery.data;
  const dates = overview?.dates ?? [];
  const collectionState = getCompetitorCollectionState(dates);
  const defaultDates = pickDefaultComparisonDates(dates);

  const fromDate =
    pickedFromDate && dates.includes(pickedFromDate)
      ? pickedFromDate
      : (defaultDates?.fromDate ?? "");
  const toDate =
    pickedToDate && dates.includes(pickedToDate) && pickedToDate >= fromDate
      ? pickedToDate
      : (defaultDates?.toDate ?? "");

  const rivalDomains = useMemo(
    () =>
      (overview?.domains ?? [])
        .filter((item) => !item.isTarget)
        .map((item) => item.domain),
    [overview?.domains],
  );

  const queryDomains = useMemo(() => {
    if (domainFilter === DOMAIN_FILTER_ALL) return undefined;
    if (domainFilter === DOMAIN_FILTER_RIVALS_ONLY) return rivalDomains;
    return [domainFilter];
  }, [domainFilter, rivalDomains]);

  const noRivalsAvailable =
    domainFilter === DOMAIN_FILTER_RIVALS_ONLY && rivalDomains.length === 0;

  const canQueryChanges =
    collectionState === "ready" &&
    Boolean(fromDate) &&
    Boolean(toDate) &&
    fromDate <= toDate &&
    !noRivalsAvailable;

  const selectedTagId =
    termGroupId !== TERM_GROUP_ALL ? termGroupId : undefined;

  const changesQuery = useQuery({
    queryKey: [
      "competitor-series-changes",
      projectId,
      device,
      fromDate,
      toDate,
      queryDomains?.join(",") ?? "all",
      selectedTagId ?? "all",
    ],
    queryFn: () =>
      getCompetitorSeriesChanges({
        data: {
          projectId,
          fromDate,
          toDate,
          device,
          domains: queryDomains,
          tagId: selectedTagId,
          limit: 500,
        },
      }),
    enabled: canQueryChanges,
    staleTime: 5 * 60_000,
  });

  const rawChanges = noRivalsAvailable
    ? EMPTY_CHANGES
    : (changesQuery.data ?? EMPTY_CHANGES);
  const summary = useMemo(
    () => summarizeCompetitorChanges(rawChanges),
    [rawChanges],
  );
  const visibleChanges = useMemo(
    () =>
      filterCompetitorChanges(rawChanges, {
        category: categoryFilter,
        search,
      }),
    [rawChanges, categoryFilter, search],
  );

  return (
    <Card className="gap-4 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <TrendingUp className="size-4 text-primary" aria-hidden="true" />
            <h2 className="text-lg font-semibold">Evolução dos concorrentes</h2>
            {dates.length > 0 ? (
              <Badge variant="outline" size="sm">
                {dates.length}{" "}
                {dates.length === 1 ? "coleta" : "coletas"}
              </Badge>
            ) : null}
          </div>
          <p className="text-sm text-muted-foreground">
            Compare ganhos, perdas, entradas, saídas confirmadas e trocas de URL
            entre duas datas usando apenas dados já coletados (sem chamadas
            pagas ao DataForSEO).
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={captureMutation.isPending}
          onClick={() => captureMutation.mutate()}
        >
          <RefreshCw
            className={captureMutation.isPending ? "animate-spin" : undefined}
          />
          {captureMutation.isPending
            ? "Sincronizando…"
            : "Sincronizar coletas locais (sem custo)"}
        </Button>
      </div>

      {captureMutation.isError ? (
        <QueryError
          error={captureMutation.error}
          fallback="Falha ao sincronizar séries locais."
        />
      ) : null}

      {captureMutation.isSuccess ? (
        <Alert variant="success">
          <Info />
          <AlertDescription className="text-foreground">
            Coleta local sincronizada para{" "}
            {formatCompetitorDate(captureMutation.data.capturedDate)}:{" "}
            {captureMutation.data.storedPoints} pontos do comparativo e{" "}
            {captureMutation.data.trackerPointsStored} pontos do rastreamento.
          </AlertDescription>
        </Alert>
      ) : null}

      {overviewQuery.isError ? (
        <QueryError
          error={overviewQuery.error}
          fallback="Falha ao carregar o histórico de concorrentes."
          onRetry={() => void overviewQuery.refetch()}
          isRetrying={overviewQuery.isFetching}
        />
      ) : overviewQuery.isLoading ? (
        <SkeletonTableRows rows={3} columns={4} />
      ) : overview ? (
        <>
          <CompetitorEvolutionFilters
            dates={dates}
            fromDate={fromDate}
            toDate={toDate}
            onFromDateChange={(next) => {
              setPickedFromDate(next);
              if (toDate && next > toDate) setPickedToDate(next);
            }}
            onToDateChange={(next) => {
              setPickedToDate(next);
              if (fromDate && next < fromDate) setPickedFromDate(next);
            }}
            domains={overview.domains}
            domainFilter={domainFilter}
            onDomainFilterChange={setDomainFilter}
            termGroups={overview.termGroups}
            termGroupId={termGroupId}
            onTermGroupChange={setTermGroupId}
            device={device}
            onDeviceChange={(next) => {
              setDevice(next);
              setPickedFromDate("");
              setPickedToDate("");
            }}
            categoryFilter={categoryFilter}
            onCategoryFilterChange={setCategoryFilter}
            search={search}
            onSearchChange={setSearch}
            summary={summary}
            hasMultipleDates={collectionState === "ready"}
          />

          <CompetitorEvolutionStatusNotice dates={dates} />

          {collectionState === "ready" ? (
            changesQuery.isError ? (
              <QueryError
                error={changesQuery.error}
                fallback="Falha ao comparar as datas selecionadas."
                onRetry={() => void changesQuery.refetch()}
                isRetrying={changesQuery.isFetching}
              />
            ) : changesQuery.isLoading ? (
              <SkeletonTableRows rows={4} columns={5} />
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                  {SUMMARY_CARDS.map((category) => (
                    <div
                      key={category}
                      className="rounded-lg border border-border bg-card px-3 py-2"
                    >
                      <div className="text-xs text-muted-foreground">
                        {COMPETITOR_CATEGORY_PLURAL_LABELS[category]}
                      </div>
                      <div className="text-xl font-semibold tabular-nums">
                        {summary.counts[category]}
                      </div>
                    </div>
                  ))}
                </div>

                {summary.counts.exited > 0 ||
                summary.counts.collection_failed > 0 ? (
                  <Alert variant="info">
                    <Info />
                    <AlertDescription className="text-foreground text-xs">
                      <strong>Saída confirmada</strong> indica que a coleta
                      completa comprovou ausência no ranking na data final.{" "}
                      <strong>Falha de coleta</strong> indica amostra incompleta
                      ou ausente e não significa perda de posição.
                    </AlertDescription>
                  </Alert>
                ) : null}

                <CompetitorEvolutionChart
                  summary={summary}
                  fromDate={fromDate}
                  toDate={toDate}
                />

                <CompetitorEvolutionTable
                  changes={visibleChanges}
                  targetDomain={overview.targetDomain}
                  fromDate={fromDate}
                  toDate={toDate}
                />
              </>
            )
          ) : null}
        </>
      ) : null}
    </Card>
  );
}
