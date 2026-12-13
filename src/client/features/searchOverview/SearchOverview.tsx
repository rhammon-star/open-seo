import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertCircle } from "lucide-react";
import { QueryError } from "@/client/components/QueryState";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Skeleton } from "@/client/components/ui/skeleton";
import { downloadFile } from "@/client/lib/download";
import { getSearchOverview } from "@/serverFunctions/searchOverview";
import type {
  DashboardSearch,
  SearchOverviewGranularity,
  SearchOverviewPeriod,
  SearchOverviewSourceMode,
  SearchOverviewTab,
} from "@/types/schemas/dashboard";
import type { SearchOverview as SearchOverviewData } from "@/types/schemas/searchOverview";
import { CountriesTable } from "./Countries";
import { DistributionCitedSources, DistributionDonut } from "./Distribution";
import { MovementsTable } from "./MovementsTable";
import { SearchOverviewCountryCompare } from "./SearchOverviewCountryCompare";
import {
  buildSearchOverviewCsv,
  buildSearchOverviewCsvFilename,
} from "./SearchOverviewCsv";
import { SearchOverviewGrowth } from "./SearchOverviewGrowth";
import {
  buildCountryFilterOptions,
  parseCountryParam,
  resolveLocationCodeFilter,
  resolveSearchOverviewPeriod,
  serializeCountryParam,
} from "./SearchOverviewModel";
import { SearchOverviewToolbar } from "./SearchOverviewToolbar";
import { SearchOverviewSummary } from "./SummaryCards";
import { TrendsAiLines, TrendsRankBands, TrendsTrafficLines } from "./Trends";

interface SearchOverviewProps {
  projectId: string;
  tab: SearchOverviewTab;
  source: SearchOverviewSourceMode;
  period: SearchOverviewPeriod;
  granularity: SearchOverviewGranularity;
  country?: string;
  onSearchChange: (patch: Partial<DashboardSearch>) => void;
}

function SearchOverviewSkeleton({ tab }: { tab: SearchOverviewTab }) {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Carregando painel">
      {tab === "overview" ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Skeleton className="h-64 rounded-2xl" />
          <Skeleton className="h-64 rounded-2xl lg:col-span-2" />
        </div>
      ) : null}
      <div className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-5">
        <Skeleton className="h-9 w-full" />
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <Skeleton className="h-72 rounded-xl lg:col-span-4" />
          <Skeleton className="h-72 rounded-xl lg:col-span-8" />
        </div>
      </div>
    </div>
  );
}

function summarizePartialCoverage(overview: SearchOverviewData): string | null {
  const errored = overview.cards.filter(
    (card) => card.coverage.status === "error",
  );
  if (errored.length > 0) {
    return `Algumas fontes falharam nesta leitura (${errored.map((c) => c.label).join(", ")}). Os demais indicadores continuam disponíveis.`;
  }
  const notConnected = overview.cards.filter(
    (card) => card.coverage.status === "not_connected",
  );
  if (notConnected.length > 0 && notConnected.length < overview.cards.length) {
    return "Dados parciais: conecte Search Console ou Google Analytics nas configurações para completar todos os cartões.";
  }
  return null;
}

/**
 * Main Search Overview panel uniting SummaryCards (058), Trends/Countries/
 * Distribution (059), MovementsTable (060), Growth comparison, and Country
 * comparison with URL-synced filters and safe CSV export.
 */
export function SearchOverview({
  projectId,
  tab,
  source,
  period,
  granularity,
  country,
  onSearchChange,
}: SearchOverviewProps) {
  const [selectedCitedDomain, setSelectedCitedDomain] = useState<string | null>(
    null,
  );

  const resolvedPeriod = useMemo(
    () => resolveSearchOverviewPeriod(period),
    [period],
  );
  const selectedCountries = useMemo(
    () => parseCountryParam(country),
    [country],
  );
  const activeLocationCode = useMemo(
    () => resolveLocationCodeFilter(selectedCountries),
    [selectedCountries],
  );
  // Keep all countries/markets loaded on the comparison tab so markets remain
  // visible side-by-side while the URL country param controls which ones show.
  const queryLocationCode =
    tab === "countries" ? undefined : activeLocationCode;

  const overviewQuery = useQuery({
    queryKey: [
      "searchOverview",
      projectId,
      resolvedPeriod.startDate,
      resolvedPeriod.endDate,
      queryLocationCode ?? null,
    ],
    queryFn: () =>
      getSearchOverview({
        data: {
          projectId,
          startDate: resolvedPeriod.startDate,
          endDate: resolvedPeriod.endDate,
          locationCode: queryLocationCode,
        },
      }),
  });

  const overview = overviewQuery.data;

  const countryOptions = useMemo(
    () => buildCountryFilterOptions(overview, source, selectedCountries),
    [overview, source, selectedCountries],
  );

  const handleCountriesChange = (next: Set<string>) => {
    onSearchChange({ country: serializeCountryParam(next) });
  };

  const handleSelectSingleCountry = (value: string) => {
    onSearchChange({ country: value === "all" ? undefined : value });
  };

  const handleExportCsv = () => {
    if (!overview) return;
    const csv = buildSearchOverviewCsv({
      overview,
      tab,
      source,
      period,
      granularity,
      selectedCountries,
    });
    const filename = buildSearchOverviewCsvFilename(
      tab,
      source,
      period,
      overview.period.endDate,
    );
    downloadFile(csv, filename, "text/csv");
  };

  const toolbar = (
    <SearchOverviewToolbar
      source={source}
      period={period}
      granularity={granularity}
      periodClamped={resolvedPeriod.clamped}
      countryOptions={countryOptions}
      selectedCountries={selectedCountries}
      canExport={Boolean(overview)}
      showCountrySelect={tab !== "countries"}
      onSourceChange={(nextSource) => onSearchChange({ source: nextSource })}
      onPeriodChange={(nextPeriod) => onSearchChange({ period: nextPeriod })}
      onGranularityChange={(nextGranularity) =>
        onSearchChange({ granularity: nextGranularity })
      }
      onSelectSingleCountry={handleSelectSingleCountry}
      onClearCountries={() => onSearchChange({ country: undefined })}
      onExportCsv={handleExportCsv}
    />
  );

  const renderMainBody = () => {
    if (overviewQuery.isPending) {
      return <SearchOverviewSkeleton tab={tab} />;
    }

    if (overviewQuery.isError && !overview) {
      return (
        <div className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-5">
          {toolbar}
          <QueryError
            error={overviewQuery.error}
            fallback="Não foi possível carregar os dados do painel de buscas."
            onRetry={() => void overviewQuery.refetch()}
            isRetrying={overviewQuery.isFetching}
          />
        </div>
      );
    }

    if (!overview) return null;

    const partialNotice = summarizePartialCoverage(overview);

    return (
      <>
        {tab === "overview" ? (
          <SearchOverviewSummary overview={overview} />
        ) : null}

        <div className="space-y-5 rounded-2xl border border-border bg-card p-4 shadow-xs sm:p-5">
          {toolbar}

          {overviewQuery.isError ? (
            <QueryError
              error={overviewQuery.error}
              fallback="Não foi possível atualizar os dados do painel."
              onRetry={() => void overviewQuery.refetch()}
              isRetrying={overviewQuery.isFetching}
            />
          ) : null}

          {partialNotice ? (
            <Alert>
              <AlertCircle className="size-4" aria-hidden="true" />
              <AlertDescription>{partialNotice}</AlertDescription>
            </Alert>
          ) : null}

          {tab === "overview" ? (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="flex min-w-0 flex-col gap-4 lg:col-span-4">
                <CountriesTable
                  countries={overview.countries}
                  aiMarkets={overview.aiMarkets}
                  mode={source}
                  selected={selectedCountries}
                  onSelectedChange={handleCountriesChange}
                />
                <DistributionCitedSources
                  sources={overview.citedSources}
                  selectedDomain={selectedCitedDomain}
                  onSelectDomain={setSelectedCitedDomain}
                />
                <DistributionDonut
                  snapshot={overview.snapshots.positionBands}
                />
              </div>

              <div className="flex min-w-0 flex-col gap-4 lg:col-span-8">
                {source === "ai" ? (
                  <TrendsAiLines
                    series={overview.series.aiVisibility}
                    granularity={granularity}
                  />
                ) : (
                  <TrendsTrafficLines series={[]} granularity={granularity} />
                )}
                <TrendsRankBands
                  series={overview.series.rankBands}
                  granularity={granularity}
                />
              </div>
            </div>
          ) : null}

          {tab === "growth" ? (
            <SearchOverviewGrowth overview={overview} />
          ) : null}

          {tab === "countries" ? (
            <SearchOverviewCountryCompare
              overview={overview}
              source={source}
              selectedCountries={selectedCountries}
              onSelectedCountriesChange={handleCountriesChange}
            />
          ) : null}
        </div>
      </>
    );
  };

  return (
    <div className="space-y-5">
      {renderMainBody()}
      {tab !== "countries" ? (
        <MovementsTable
          projectId={projectId}
          defaultLocationCode={activeLocationCode}
        />
      ) : null}
    </div>
  );
}
