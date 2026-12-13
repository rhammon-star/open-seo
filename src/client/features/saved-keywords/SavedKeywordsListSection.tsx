import { sort as sortArray } from "remeda";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type {
  OnChangeFn,
  RowSelectionState,
  SortingState,
} from "@tanstack/react-table";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { QueryError } from "@/client/components/QueryState";
import { TablePagination } from "@/client/components/table/TablePagination";
import { SavedKeywordsBulkActionBar } from "@/client/features/saved-keywords/SavedKeywordsBulkActionBar";
import { SavedKeywordsBulkTagsModal } from "@/client/features/saved-keywords/SavedKeywordsBulkTagsModal";
import { SavedKeywordsFilters } from "@/client/features/saved-keywords/SavedKeywordsFilters";
import {
  DeleteSavedKeywordsModal,
  RemoveSavedKeywordsError,
} from "@/client/features/saved-keywords/SavedKeywordsModals";
import { SavedKeywordsTable } from "@/client/features/saved-keywords/SavedKeywordsTable";
import { SAVED_KEYWORD_PAGE_SIZES } from "@/client/features/saved-keywords/savedKeywordsUtils";
import type { useSavedKeywordsExport } from "@/client/features/saved-keywords/useSavedKeywordsExport";
import type { useSavedKeywordsFilters } from "@/client/features/saved-keywords/useSavedKeywordsFilters";
import { useTagManage } from "@/client/features/saved-keywords/useTagManage";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { captureClientEvent } from "@/client/lib/posthog";
import {
  removeSavedKeywords,
  updateSavedKeywordTags,
} from "@/serverFunctions/keywords";
import type {
  SavedKeywordRow,
  SavedKeywordTag,
  SavedKeywordTagSummary,
} from "@/types/keywords";

export function SavedKeywordsListSection({
  projectId,
  rows,
  availableTags,
  totalCount,
  page,
  pageSize,
  sorting,
  isLoading,
  isFetching,
  isError,
  error,
  hasData,
  hasActiveFilters,
  selectedTagIds,
  filters,
  exporter,
  resetKey,
  onRetry,
  onSelectedTagIdsChange,
  onSortingChange,
  onPageChange,
  onPageSizeChange,
  onPlanKeywords,
}: {
  projectId: string;
  rows: SavedKeywordRow[];
  availableTags: SavedKeywordTagSummary[];
  totalCount: number;
  page: number;
  pageSize: 50 | 100 | 250;
  sorting: SortingState;
  isLoading: boolean;
  isFetching: boolean;
  isError: boolean;
  error: unknown;
  hasData: boolean;
  hasActiveFilters: boolean;
  selectedTagIds: string[];
  filters: ReturnType<typeof useSavedKeywordsFilters>;
  exporter: ReturnType<typeof useSavedKeywordsExport>;
  resetKey: string;
  onRetry: () => void;
  onSelectedTagIdsChange: (tagIds: string[]) => void;
  onSortingChange: OnChangeFn<SortingState>;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange: (nextPageSize: 50 | 100 | 250) => void;
  onPlanKeywords: (keywordIds: string[]) => void;
}) {
  const queryClient = useQueryClient();
  const [showFilters, setShowFilters] = useState(false);
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [showConfirm, setShowConfirm] = useState(false);
  const [showTagModal, setShowTagModal] = useState(false);

  const selectedRows = rows.filter((row) => rowSelection[row.id]);
  const selectedIds = selectedRows.map((row) => row.id);
  const selectedCount = selectedIds.length;

  const selectedRowTags = useMemo<SavedKeywordTag[]>(() => {
    const map = new Map<string, SavedKeywordTag>();
    for (const row of selectedRows) {
      for (const tag of row.tags) {
        if (!map.has(tag.id)) map.set(tag.id, tag);
      }
    }
    return sortArray([...map.values()], (a, b) =>
      a.normalizedName.localeCompare(b.normalizedName),
    );
  }, [selectedRows]);

  useEffect(() => {
    setRowSelection({});
  }, [resetKey]);

  const invalidateSaved = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["savedKeywords", projectId] }),
      queryClient.invalidateQueries({ queryKey: ["strategyPlan", projectId] }),
    ]);

  const removeMutation = useMutation({
    mutationFn: (savedKeywordIds: string[]) =>
      removeSavedKeywords({ data: { projectId, savedKeywordIds } }),
    onSuccess: (result) => {
      setRowSelection({});
      setShowConfirm(false);
      setRemoveError(null);
      void invalidateSaved();
      captureClientEvent("saved_keywords:bulk_remove", {
        count: result.deletedCount,
      });
      toast.success(
        `${result.deletedCount} ${result.deletedCount === 1 ? "palavra-chave removida" : "palavras-chave removidas"}`,
      );
    },
    onError: (err) => {
      setRemoveError(getStandardErrorMessage(err, "Falha ao remover."));
    },
  });

  const tagMutation = useMutation({
    mutationFn: (input: {
      savedKeywordIds: string[];
      addTags?: string[];
      removeTagIds?: string[];
    }) =>
      updateSavedKeywordTags({
        data: {
          projectId,
          savedKeywordIds: input.savedKeywordIds,
          addTags: input.addTags,
          removeTagIds: input.removeTagIds,
        },
      }),
    onSuccess: (result) => {
      setRowSelection({});
      setShowTagModal(false);
      void invalidateSaved();
      toast.success(
        `Tags atualizadas para ${result.taggedCount} ${result.taggedCount === 1 ? "palavra-chave" : "palavras-chave"}`,
      );
    },
  });

  const tagManage = useTagManage(projectId);

  const handleDeleteTag = async (tagId: string) => {
    const ok = await tagManage.deleteTag(tagId);
    if (ok) {
      onSelectedTagIdsChange(selectedTagIds.filter((id) => id !== tagId));
    }
  };

  return (
    <>
      {removeError ? <RemoveSavedKeywordsError message={removeError} /> : null}
      {isError ? (
        <QueryError
          error={error}
          fallback="Falha ao carregar palavras-chave salvas."
          onRetry={onRetry}
          isRetrying={isFetching}
        />
      ) : null}
      {isError && !hasData ? null : (
        <SavedKeywordsTable
          rows={rows}
          rowSelection={rowSelection}
          sorting={sorting}
          isLoading={isLoading}
          hasActiveFilters={hasActiveFilters}
          onClearFilters={() => {
            filters.resetFilters();
            onSelectedTagIdsChange([]);
          }}
          onRowSelectionChange={setRowSelection}
          onSortingChange={onSortingChange}
          toolbar={
            <SavedKeywordsFilters
              filtersForm={filters.filtersForm}
              activeFilterCount={filters.activeFilterCount}
              showFilters={showFilters}
              onToggleFilters={() => setShowFilters((v) => !v)}
              onResetFilters={filters.resetFilters}
              availableTags={availableTags}
              selectedTagIds={selectedTagIds}
              busyTagIds={tagManage.busyTagIds}
              onSelectedTagIdsChange={onSelectedTagIdsChange}
              onUpdateTag={(input) => void tagManage.updateTag(input)}
              onDeleteTag={(tagId) => void handleDeleteTag(tagId)}
            />
          }
          footer={
            <TablePagination
              page={page}
              pageSize={pageSize}
              pageSizes={SAVED_KEYWORD_PAGE_SIZES}
              totalCount={totalCount}
              isLoading={isFetching}
              onPageChange={onPageChange}
              onPageSizeChange={onPageSizeChange}
            />
          }
        />
      )}

      <SavedKeywordsBulkActionBar
        selectedCount={selectedCount}
        exportingSelection={exporter.exportingSelection}
        onCopy={() => {
          navigator.clipboard
            .writeText(selectedRows.map((row) => row.keyword).join("\n"))
            .then(
              () =>
                toast.success(
                  `${selectedCount} ${selectedCount === 1 ? "palavra-chave copiada" : "palavras-chave copiadas"}`,
                ),
              () =>
                toast.error(
                  "Não foi possível copiar para a área de transferência",
                ),
            );
        }}
        onOpenTags={() => setShowTagModal(true)}
        onPlanSelection={() => {
          onPlanKeywords(selectedIds);
          setRowSelection({});
        }}
        onExportCsv={() => void exporter.exportSelection("csv", selectedRows)}
        onExportSheets={() =>
          void exporter.exportSelection("sheets", selectedRows)
        }
        onDelete={() => setShowConfirm(true)}
        onClear={() => setRowSelection({})}
      />

      {showConfirm ? (
        <DeleteSavedKeywordsModal
          selectedCount={selectedCount}
          isPending={removeMutation.isPending}
          onClose={() => setShowConfirm(false)}
          onConfirm={() => removeMutation.mutate(selectedIds)}
        />
      ) : null}

      {showTagModal ? (
        <SavedKeywordsBulkTagsModal
          availableTags={availableTags}
          selectedCount={selectedCount}
          selectedRowTags={selectedRowTags}
          isPending={tagMutation.isPending}
          onClose={() => setShowTagModal(false)}
          onApply={({ addTags, removeTagIds }) =>
            tagMutation.mutate({
              savedKeywordIds: selectedIds,
              addTags,
              removeTagIds,
            })
          }
        />
      ) : null}
    </>
  );
}
