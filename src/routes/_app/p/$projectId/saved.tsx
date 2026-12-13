import {
  createFileRoute,
  stripSearchParams,
  useNavigate,
} from "@tanstack/react-router";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { OnChangeFn, SortingState } from "@tanstack/react-table";
import { CalendarDays, Layers, List, Newspaper } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Tabs, TabsList, TabsTrigger } from "@/client/components/ui/tabs";
import { EditorialCalendarPanel } from "@/client/features/editorial/EditorialCalendarPanel";
import { SavedKeywordsHeader } from "@/client/features/saved-keywords/SavedKeywordsHeader";
import { SavedKeywordsListSection } from "@/client/features/saved-keywords/SavedKeywordsListSection";
import {
  compileSavedKeywordsFilters,
  EMPTY_SAVED_KEYWORDS_FILTERS,
} from "@/client/features/saved-keywords/savedKeywordsFilterTypes";
import { toSavedKeywordSort } from "@/client/features/saved-keywords/savedKeywordsUtils";
import { useSavedKeywordsExport } from "@/client/features/saved-keywords/useSavedKeywordsExport";
import { useSavedKeywordsFilters } from "@/client/features/saved-keywords/useSavedKeywordsFilters";
import { StrategyPlannerPanel } from "@/client/features/strategy/StrategyPlannerPanel";
import { TopicResearchPanel } from "@/client/features/topicResearch/TopicResearchPanel";
import {
  filterValuesFromSearch,
  filterValuesToSearch,
  normalizeFilterValues,
} from "@/client/lib/filterSearchParams";
import {
  getSavedKeywords,
  refreshSavedKeywordMetrics,
} from "@/serverFunctions/keywords";
import {
  savedPageSearchSchema,
  type SavedPageSearch,
} from "@/types/schemas/strategy";

export const Route = createFileRoute("/_app/p/$projectId/saved")({
  validateSearch: savedPageSearchSchema,
  // The project switcher keeps this page; filter drafts must not follow.
  remountDeps: ({ params }) => params.projectId,
  search: {
    middlewares: [
      stripSearchParams({
        sort: "fetchedAt",
        order: "desc",
        page: 1,
        size: 50,
        view: "list",
      }),
    ],
  },
  component: SavedKeywordsPage,
});

const FILTER_DEBOUNCE_MS = 350;

function sortingFromSearch(search: SavedPageSearch): SortingState {
  const sort = search.sort ?? "fetchedAt";
  if (sort === "createdAt") return [];
  return [{ id: sort, desc: (search.order ?? "desc") === "desc" }];
}

function SavedKeywordsPage() {
  const { projectId } = Route.useParams();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const queryClient = useQueryClient();
  const [pendingPlanKeywordIds, setPendingPlanKeywordIds] = useState<string[]>(
    [],
  );
  // Local tab: the page's search schema belongs to the strategy planner.
  const [localTab, setLocalTab] = useState<"topics" | "calendar" | null>(null);

  const setSearch = (update: Partial<SavedPageSearch>) => {
    void navigate({
      search: (prev) => ({ ...prev, ...update }),
      replace: true,
    });
  };

  const activeView = search.view ?? "list";
  const selectedTagIds = useMemo(() => search.tags ?? [], [search.tags]);
  const setSelectedTagIds = (tagIds: string[]) =>
    setSearch({
      tags: tagIds.length > 0 ? tagIds : undefined,
      page: undefined,
    });
  const page = search.page ?? 1;
  const pageSize = search.size ?? 50;
  const sorting = useMemo(() => sortingFromSearch(search), [search]);

  const { include, exclude, minVol, maxVol, minCpc, maxCpc, minKd, maxKd } =
    search;
  const committedFilterValues = useMemo(
    () =>
      filterValuesFromSearch(
        { include, exclude, minVol, maxVol, minCpc, maxCpc, minKd, maxKd },
        EMPTY_SAVED_KEYWORDS_FILTERS,
      ),
    [include, exclude, minVol, maxVol, minCpc, maxCpc, minKd, maxKd],
  );
  const filters = useSavedKeywordsFilters(committedFilterValues);
  const committedFilterKey = JSON.stringify(committedFilterValues);

  const awaitingFilterWriteRef = useRef(false);
  const { filtersForm } = filters;
  useEffect(() => {
    if (awaitingFilterWriteRef.current) {
      awaitingFilterWriteRef.current = false;
      return;
    }
    filtersForm.reset(committedFilterValues);
  }, [committedFilterValues, filtersForm]);

  useEffect(() => {
    const next = normalizeFilterValues(
      filters.values,
      EMPTY_SAVED_KEYWORDS_FILTERS,
    );
    if (JSON.stringify(next) === committedFilterKey) return;
    const timer = window.setTimeout(() => {
      awaitingFilterWriteRef.current = true;
      void navigate({
        search: (prev) => ({
          ...prev,
          ...filterValuesToSearch<SavedPageSearch>(next),
          page: undefined,
        }),
        replace: true,
      });
    }, FILTER_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [committedFilterKey, filters.values, navigate]);

  const appliedFilters = useMemo(
    () => compileSavedKeywordsFilters(committedFilterValues),
    [committedFilterValues],
  );
  const visibleFilters = useMemo(
    () => compileSavedKeywordsFilters(filters.values),
    [filters.values],
  );

  const sortState = sorting[0];
  const sort = toSavedKeywordSort(sortState?.id);
  const order: "asc" | "desc" = sortState
    ? sortState.desc
      ? "desc"
      : "asc"
    : "desc";
  const hasActiveFilters =
    filters.activeFilterCount > 0 || selectedTagIds.length > 0;

  const queryInput = useMemo(
    () => ({
      projectId,
      ...appliedFilters,
      tagIds: selectedTagIds.length > 0 ? selectedTagIds : undefined,
      page,
      pageSize,
      sort,
      order,
    }),
    [appliedFilters, order, page, pageSize, projectId, selectedTagIds, sort],
  );

  const savedKeywordsQuery = useQuery({
    queryKey: ["savedKeywords", projectId, queryInput],
    queryFn: () => getSavedKeywords({ data: queryInput }),
    placeholderData: keepPreviousData,
  });
  const { data, isLoading, isFetching } = savedKeywordsQuery;
  const totalCount = data?.totalCount ?? 0;

  const refreshMetricsMutation = useMutation({
    mutationFn: () => refreshSavedKeywordMetrics({ data: { projectId } }),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({
        queryKey: ["savedKeywords", projectId],
      });
      void queryClient.invalidateQueries({
        queryKey: ["strategyPlan", projectId],
      });
      toast.success(
        `Estatísticas atualizadas para ${result.updated} ${result.updated === 1 ? "palavra-chave" : "palavras-chave"}`,
      );
    },
  });

  const exporter = useSavedKeywordsExport({
    projectId,
    appliedFilters: visibleFilters,
    selectedTagIds,
    sort,
    order,
  });

  const handleSortingChange: OnChangeFn<SortingState> = (updater) => {
    const next = (
      typeof updater === "function" ? updater(sorting) : updater
    )[0];
    setSearch({
      sort: next ? toSavedKeywordSort(next.id) : "createdAt",
      order: next && !next.desc ? "asc" : undefined,
      page: undefined,
    });
  };

  const resetKey = `${page}|${pageSize}|${committedFilterKey}|${selectedTagIds.join("|")}|${sort}|${order}`;

  return (
    <div className="overflow-auto px-4 py-4 pb-24 md:px-6 md:py-6 md:pb-8">
      <div className="mx-auto max-w-7xl space-y-4">
        <SavedKeywordsHeader
          projectId={projectId}
          totalCount={totalCount}
          exporting={exporter.exporting}
          metricsRefreshing={refreshMetricsMutation.isPending}
          onExportCsv={() => void exporter.exportFiltered("csv")}
          onExportSheets={() => void exporter.exportFiltered("sheets")}
          onRefreshMetrics={() => refreshMetricsMutation.mutate()}
        />

        <Tabs
          value={localTab ?? activeView}
          onValueChange={(nextView) => {
            if (nextView === "topics") setLocalTab("topics");
            else if (nextView === "calendar") setLocalTab("calendar");
            else setLocalTab(null);
            if (nextView === "list") setSearch({ view: undefined });
            else if (nextView === "planner") setSearch({ view: "planner" });
          }}
        >
          <TabsList>
            <TabsTrigger value="list">
              <List className="size-3.5" />
              Lista de palavras
            </TabsTrigger>
            <TabsTrigger value="planner">
              <Layers className="size-3.5" />
              Planejador de páginas
            </TabsTrigger>
            <TabsTrigger value="topics">
              <Newspaper className="size-3.5" />
              Pautas do blog
            </TabsTrigger>
            <TabsTrigger value="calendar">
              <CalendarDays className="size-3.5" />
              Calendário editorial
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {localTab === "topics" ? (
          <TopicResearchPanel projectId={projectId} />
        ) : localTab === "calendar" ? (
          <EditorialCalendarPanel projectId={projectId} />
        ) : activeView === "planner" ? (
          <StrategyPlannerPanel
            projectId={projectId}
            initialSelectedKeywordIds={pendingPlanKeywordIds}
            onConsumeInitialSelection={() => setPendingPlanKeywordIds([])}
          />
        ) : (
          <SavedKeywordsListSection
            projectId={projectId}
            rows={data?.rows ?? []}
            availableTags={data?.tags ?? []}
            totalCount={totalCount}
            page={page}
            pageSize={pageSize}
            sorting={sorting}
            isLoading={isLoading}
            isFetching={isFetching}
            isError={savedKeywordsQuery.isError}
            error={savedKeywordsQuery.error}
            hasData={data !== undefined}
            hasActiveFilters={hasActiveFilters}
            selectedTagIds={selectedTagIds}
            filters={filters}
            exporter={exporter}
            resetKey={resetKey}
            onRetry={() => void savedKeywordsQuery.refetch()}
            onSelectedTagIdsChange={setSelectedTagIds}
            onSortingChange={handleSortingChange}
            onPageChange={(nextPage) => setSearch({ page: nextPage })}
            onPageSizeChange={(nextPageSize) =>
              setSearch({ size: nextPageSize, page: undefined })
            }
            onPlanKeywords={(keywordIds) => {
              setPendingPlanKeywordIds(keywordIds);
              setSearch({ view: "planner" });
            }}
          />
        )}
      </div>
    </div>
  );
}
