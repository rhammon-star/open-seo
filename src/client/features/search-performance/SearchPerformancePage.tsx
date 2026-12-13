import { useEffect, useMemo, useState } from "react";
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
import { QueryError } from "@/client/components/QueryState";
import { ExportMenu } from "@/client/components/ExportMenu";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import { Spinner } from "@/client/components/ui/spinner";
import { DataTableTabs } from "@/client/components/table/DataTableToolbar";
import { TabsTrigger } from "@/client/components/ui/tabs";
import { CannibalizationPage } from "@/client/features/cannibalization/CannibalizationPage";
import { SeoHistoryPanel } from "@/client/features/seoHistory/SeoHistoryPanel";
import { GoogleConnectionCard } from "@/client/features/integrations/GoogleConnectionCard";
import { DimensionSection } from "@/client/features/search-performance/SearchPerformanceDimensionSection";
import { SearchPerformanceHeader } from "@/client/features/search-performance/SearchPerformanceHeader";
import { SearchPerformanceSelects } from "@/client/features/search-performance/SearchPerformanceSelects";
import { SearchPerformanceLoadingState } from "@/client/features/search-performance/SearchPerformanceLoadingState";
import {
  SEARCH_PERFORMANCE_PAGE_TABS,
  type SearchPerformancePageSearch,
  type SearchPerformancePageTab,
} from "@/client/features/search-performance/searchPerformanceSearch";
import {
  tableQueryOptions,
  type FilterInput,
} from "@/client/features/search-performance/searchPerformanceQueries";
import {
  SearchPerformanceTextFilters,
  type TextFilters,
} from "@/client/features/search-performance/SearchPerformanceTextFilters";
import {
  exportDimension,
  exportStriking,
  type ExportTarget,
} from "@/client/features/search-performance/searchPerformanceExport";
import {
  StrikingDistanceTable,
  TotalsTable,
} from "@/client/features/search-performance/SearchPerformanceParts";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import {
  exportSearchPerformanceTable,
  getSearchPerformanceReport,
} from "@/serverFunctions/searchPerformance";
import {
  SEARCH_PERFORMANCE_DEFAULT_PAGE_SIZE,
  type SearchPerformanceTableDimension,
} from "@/types/schemas/search-performance";

const EMBEDDED_TABS: SearchPerformancePageTab[] = [
  "cannibalization",
  "history",
];

function tabDimension(
  tab: SearchPerformancePageTab,
): SearchPerformanceTableDimension {
  return tab === "pages" ? "page" : "query";
}

function buildFilterInput({
  type = "web",
  range = "last_28_days",
  device,
  country,
}: Pick<
  SearchPerformancePageSearch,
  "type" | "range" | "device" | "country"
>): FilterInput {
  return {
    searchType: type,
    dateRange: range,
    ...(device ? { device } : {}),
    ...(country ? { country } : {}),
  };
}

export function SearchPerformancePage({
  projectId,
  search,
  onSearchChange,
}: {
  projectId: string;
  search: SearchPerformancePageSearch;
  onSearchChange: (update: Partial<SearchPerformancePageSearch>) => void;
}) {
  const queryClient = useQueryClient();
  const { type, range, device, country } = search;
  // Discover and Google News report pages only, with no queries or position.
  const isWeb = (type ?? "web") === "web";
  const textFilters = useMemo<TextFilters>(
    () => ({
      pageFilter: search.pageText
        ? {
            operator: search.pageMatch ?? "contains",
            expression: search.pageText,
          }
        : undefined,
      queryFilter:
        search.queryText && isWeb
          ? {
              operator: search.queryMatch ?? "contains",
              expression: search.queryText,
            }
          : undefined,
    }),
    [
      search.pageText,
      search.pageMatch,
      search.queryText,
      search.queryMatch,
      isWeb,
    ],
  );
  const [showFilters, setShowFilters] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const activeFilterCount =
    Number(Boolean(textFilters.pageFilter)) +
    Number(Boolean(textFilters.queryFilter)) +
    Number(Boolean(country)) +
    Number(Boolean(device)) +
    Number(range !== undefined && range !== "last_28_days");
  const tab = isWeb ? (search.tab ?? "striking") : "pages";
  const isCannibalization = tab === "cannibalization";
  const isHistory = tab === "history";
  // Abas com dados próprios, que não usam o relatório do GSC desta página.
  const isEmbeddedTab = EMBEDDED_TABS.includes(tab);
  const page = search.page ?? 1;
  const pageSize = search.size ?? SEARCH_PERFORMANCE_DEFAULT_PAGE_SIZE;

  const filterInput = {
    ...buildFilterInput({ type, range, device, country }),
    ...textFilters,
  };

  const reportQuery = useQuery({
    queryKey: ["searchPerformance", projectId, filterInput],
    queryFn: () =>
      getSearchPerformanceReport({ data: { projectId, ...filterInput } }),
    enabled: !isEmbeddedTab,
    placeholderData: keepPreviousData,
  });
  const report = reportQuery.data;

  const isTableTab = tab === "queries" || tab === "pages";
  const dimension = tabDimension(tab);
  const tableQuery = useQuery({
    ...tableQueryOptions(projectId, dimension, page, pageSize, filterInput),
    enabled: !isEmbeddedTab && report?.connected === true && isTableTab,
    // Hold the current rows while paging or filtering, but not across a tab
    // or project change: Query rows must not render under the Pages header.
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[1] === projectId &&
      previousQuery.queryKey[2] === dimension
        ? previous
        : undefined,
  });

  // Warm the Queries tab (first page) as soon as the report connects so the tab
  // opens instantly instead of showing a spinner. Free first-party GSC data.
  useEffect(() => {
    if (isEmbeddedTab || report?.connected !== true || !isWeb) return;
    void queryClient.prefetchQuery(
      tableQueryOptions(
        projectId,
        "query",
        1,
        SEARCH_PERFORMANCE_DEFAULT_PAGE_SIZE,
        {
          ...buildFilterInput({ type, range, device, country }),
          ...textFilters,
        },
      ),
    );
  }, [
    isEmbeddedTab,
    report?.connected,
    isWeb,
    projectId,
    type,
    range,
    device,
    country,
    textFilters,
    queryClient,
  ]);

  const handleExport = async (target: ExportTarget) => {
    if (
      isEmbeddedTab ||
      !report?.connected ||
      reportQuery.isPlaceholderData ||
      isExporting
    )
      return;
    setIsExporting(true);
    try {
      if (tab === "striking") {
        await exportStriking(report, target);
        return;
      }
      await exportDimension({
        dimension,
        range: report.range,
        target,
        showPosition: isWeb,
        fetchPage: async (paging) => {
          const result = await exportSearchPerformanceTable({
            data: { projectId, dimension, ...filterInput, ...paging },
          });
          return result.rows;
        },
      });
    } catch (error) {
      toast.error(getStandardErrorMessage(error, "Falha na exportação"));
    } finally {
      setIsExporting(false);
    }
  };

  const resetFilters = () =>
    onSearchChange({
      page: undefined,
      pageText: undefined,
      pageMatch: undefined,
      queryText: undefined,
      queryMatch: undefined,
      country: undefined,
      device: undefined,
      range: undefined,
    });

  const reportError = (
    <QueryError
      error={reportQuery.error}
      fallback="Falha ao carregar os dados do Search Console"
      onRetry={() => void reportQuery.refetch()}
      isRetrying={reportQuery.isFetching}
    />
  );

  const filtersPanel = (
    <SearchPerformanceTextFilters
      // Remount on URL changes (back/forward) so the draft matches.
      key={JSON.stringify(textFilters)}
      value={textFilters}
      showQuery={isWeb}
      activeFilterCount={activeFilterCount}
      onApply={(filters) => {
        onSearchChange({
          page: undefined,
          pageText: filters.pageFilter?.expression,
          pageMatch: filters.pageFilter?.operator,
          queryText: filters.queryFilter?.expression,
          queryMatch: filters.queryFilter?.operator,
        });
      }}
      onReset={resetFilters}
    />
  );

  const tabsCard = (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <DataTableTabs
        value={tab}
        onValueChange={(value) => {
          const nextTab = SEARCH_PERFORMANCE_PAGE_TABS.find(
            (item) => item === value,
          );
          if (nextTab) onSearchChange({ tab: nextTab, page: undefined });
        }}
        actions={
          !isEmbeddedTab && report?.connected ? (
            <ExportMenu
              actions={["sheets", "csv"]}
              onExport={(target) => void handleExport(target)}
              busy={isExporting}
              disabled={reportQuery.isPlaceholderData}
            />
          ) : undefined
        }
      >
        {isWeb ? (
          <>
            <TabsTrigger value="striking">
              {report?.connected && !reportQuery.isPlaceholderData
                ? `Quase no topo (${report.strikingDistance.length})`
                : "Quase no topo"}
            </TabsTrigger>
            <TabsTrigger value="queries">Consultas</TabsTrigger>
          </>
        ) : null}
        <TabsTrigger value="pages">Páginas</TabsTrigger>
        {isWeb ? (
          <TabsTrigger value="cannibalization">Canibalização</TabsTrigger>
        ) : null}
        <TabsTrigger value="history">Histórico</TabsTrigger>
      </DataTableTabs>

      {isHistory ? (
        <SeoHistoryPanel key={projectId} projectId={projectId} />
      ) : isCannibalization ? (
        <CannibalizationPage
          key={projectId}
          projectId={projectId}
          embedded
          dateRange={range ?? "last_3_months"}
          onDateRangeChange={(nextRange) =>
            onSearchChange({ range: nextRange })
          }
        />
      ) : report?.connected ? (
        <>
          <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-2">
            <Button
              type="button"
              variant={showFilters ? "secondary" : "ghost"}
              size="sm"
              aria-expanded={showFilters}
              aria-controls="search-performance-filters"
              onClick={() => setShowFilters((current) => !current)}
              title="Alternar filtros da tabela"
            >
              <SlidersHorizontal data-icon="inline-start" />
              Filtros
              {activeFilterCount > 0 ? (
                <Badge size="sm">{activeFilterCount}</Badge>
              ) : null}
            </Button>
            {reportQuery.isFetching && !reportQuery.isPending ? (
              <Spinner className="size-4 text-muted-foreground" />
            ) : null}
            <SearchPerformanceSelects
              search={{ type, range, device, country }}
              countries={report.countries}
              onSearchChange={onSearchChange}
            />
          </div>

          {showFilters ? filtersPanel : null}
          {reportQuery.isPlaceholderData ? (
            <div className="p-8 text-sm" role="status">
              Carregando resultados correspondentes…
            </div>
          ) : tab === "striking" ? (
            <StrikingDistanceTable
              projectId={projectId}
              rows={report.strikingDistance}
              page={page}
              pageSize={pageSize}
              onPageChange={(nextPage) => onSearchChange({ page: nextPage })}
              onPageSizeChange={(size) =>
                onSearchChange({ page: undefined, size })
              }
              isFiltered={activeFilterCount > 0}
              onClearFilters={resetFilters}
            />
          ) : (
            <DimensionSection
              projectId={projectId}
              tableQuery={tableQuery}
              keyLabel={tab === "queries" ? "Consulta" : "Página"}
              showPosition={isWeb}
              page={page}
              pageSize={pageSize}
              onPageChange={(nextPage) => onSearchChange({ page: nextPage })}
              onPageSizeChange={(size) =>
                onSearchChange({ page: undefined, size })
              }
              isFiltered={activeFilterCount > 0}
              onClearFilters={resetFilters}
            />
          )}
        </>
      ) : (
        <div className="max-w-2xl p-4">
          <GoogleConnectionCard provider="gsc" projectId={projectId} />
        </div>
      )}
    </div>
  );

  return (
    <div className="overflow-auto px-4 py-4 pb-24 md:px-6 md:py-6 md:pb-8">
      <div className="mx-auto max-w-7xl space-y-4">
        <SearchPerformanceHeader
          projectId={projectId}
          connected={report?.connected === true}
        />

        {isEmbeddedTab ? (
          tabsCard
        ) : reportQuery.isPending ? (
          <SearchPerformanceLoadingState />
        ) : !report ? (
          <>
            {filtersPanel}
            {reportError}
          </>
        ) : !report.connected ? (
          tabsCard
        ) : (
          <>
            {reportQuery.isError ? reportError : null}
            {reportQuery.isPlaceholderData ? (
              <SearchPerformanceLoadingState />
            ) : (
              <TotalsTable report={report} showPosition={isWeb} />
            )}
            {tabsCard}
          </>
        )}
      </div>
    </div>
  );
}
