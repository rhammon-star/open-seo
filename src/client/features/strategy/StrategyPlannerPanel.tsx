import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCheck, Layers } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/client/components/ConfirmDialog";
import { QueryError } from "@/client/components/QueryState";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import { Card, CardContent } from "@/client/components/ui/card";
import { Skeleton } from "@/client/components/ui/skeleton";
import { StrategyGroupCard } from "@/client/features/strategy/StrategyGroupCard";
import { StrategyGroupEditorDialog } from "@/client/features/strategy/StrategyGroupEditorDialog";
import { StrategyPlannerFilters } from "@/client/features/strategy/StrategyPlannerFilters";
import { StrategySuggestionCard } from "@/client/features/strategy/StrategySuggestionCard";
import { StrategySummaryStrip } from "@/client/features/strategy/StrategySummaryStrip";
import {
  draftFromKeywords,
  draftFromSavedGroup,
  draftFromSuggestion,
  type StrategyGroupDraft,
} from "@/client/features/strategy/strategyEditorState";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import {
  applyStrategySuggestions,
  deleteStrategyGroup,
  getStrategyPlan,
  moveStrategyKeyword,
  saveStrategyGroup,
} from "@/serverFunctions/strategy";
import {
  filterStrategyGroups,
  type StrategyGroupFilters,
} from "@/shared/strategy";
import type {
  StrategyGroupItem,
  StrategyKeywordItem,
  StrategySuggestedGroup,
} from "@/types/schemas/strategy";

const INITIAL_FILTERS: StrategyGroupFilters = {
  search: "",
  intent: "all",
  pageType: "all",
  targetType: "all",
  tagId: "all",
  onlyConflicts: false,
};

export function StrategyPlannerPanel({
  projectId,
  initialSelectedKeywordIds,
  onConsumeInitialSelection,
}: {
  projectId: string;
  initialSelectedKeywordIds?: string[];
  onConsumeInitialSelection?: () => void;
}) {
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState<StrategyGroupFilters>(INITIAL_FILTERS);
  const [editorDraft, setEditorDraft] = useState<StrategyGroupDraft | null>(null);
  const [deletingGroup, setDeletingGroup] = useState<StrategyGroupItem | null>(null);

  const planQuery = useQuery({
    queryKey: ["strategyPlan", projectId],
    queryFn: () => getStrategyPlan({ data: { projectId } }),
  });

  const data = planQuery.data;

  const allKeywords = useMemo<StrategyKeywordItem[]>(() => {
    if (!data) return [];
    const byId = new Map<string, StrategyKeywordItem>();
    for (const group of data.groups) {
      for (const kw of group.keywords) byId.set(kw.id, kw);
    }
    for (const kw of data.unassignedKeywords) {
      if (!byId.has(kw.id)) byId.set(kw.id, kw);
    }
    return [...byId.values()];
  }, [data]);

  const keywordGroupOwner = useMemo(() => {
    const map = new Map<string, string>();
    for (const group of data?.groups ?? []) {
      for (const kw of group.keywords) map.set(kw.id, group.name);
    }
    return map;
  }, [data]);

  useEffect(() => {
    if (
      !data ||
      !initialSelectedKeywordIds ||
      initialSelectedKeywordIds.length === 0
    ) {
      return;
    }
    const idSet = new Set(initialSelectedKeywordIds);
    const chosen = allKeywords.filter((kw) => idSet.has(kw.id));
    if (chosen.length > 0) {
      setEditorDraft(draftFromKeywords(chosen, data.projectDomain));
    }
    onConsumeInitialSelection?.();
  }, [allKeywords, data, initialSelectedKeywordIds, onConsumeInitialSelection]);

  const invalidatePlan = () =>
    queryClient.invalidateQueries({ queryKey: ["strategyPlan", projectId] });

  const saveMutation = useMutation({
    mutationFn: (draft: StrategyGroupDraft) =>
      saveStrategyGroup({
        data: {
          projectId,
          groupId: draft.groupId,
          name: draft.name.trim(),
          intent: draft.intent,
          pageType: draft.pageType,
          targetType: draft.targetType,
          targetUrl:
            draft.targetType === "unassigned" ? null : draft.targetUrl.trim(),
          status: draft.status,
          notes: draft.notes.trim() || null,
          keywordIds: draft.keywordIds,
          primaryKeywordId: draft.primaryKeywordId,
          groupingBasis: draft.groupingBasis,
          serpOverlapScore: draft.serpOverlapScore,
        },
      }),
    onSuccess: () => {
      setEditorDraft(null);
      void invalidatePlan();
      toast.success("Grupo e mapeamento de página salvos.");
    },
    onError: (error) => {
      toast.error(getStandardErrorMessage(error, "Falha ao salvar grupo."));
    },
  });

  const applyAllMutation = useMutation({
    mutationFn: (suggestions: StrategySuggestedGroup[]) =>
      applyStrategySuggestions({
        data: {
          projectId,
          groups: suggestions.map((s) => ({
            name: s.name,
            intent: s.intent,
            pageType: s.pageType,
            targetType: s.targetType,
            targetUrl: s.targetType === "unassigned" ? null : s.targetUrl,
            status: "planned" as const,
            notes: s.targetReason,
            keywordIds: s.keywords.map((kw) => kw.id),
            primaryKeywordId: s.primaryKeywordId,
            groupingBasis: s.groupingBasis,
            serpOverlapScore: s.serpOverlapScore,
          })),
        },
      }),
    onSuccess: (result) => {
      void invalidatePlan();
      toast.success(
        `${result.createdCount} ${result.createdCount === 1 ? "grupo salvo" : "grupos salvos"} no planejamento.`,
      );
    },
    onError: (error) => {
      toast.error(getStandardErrorMessage(error, "Falha ao salvar sugestões."));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (groupId: string) =>
      deleteStrategyGroup({ data: { projectId, groupId } }),
    onSuccess: () => {
      setDeletingGroup(null);
      void invalidatePlan();
      toast.success("Grupo removido do planejamento.");
    },
    onError: (error) => {
      toast.error(getStandardErrorMessage(error, "Falha ao excluir grupo."));
    },
  });

  const unassignMutation = useMutation({
    mutationFn: (savedKeywordId: string) =>
      moveStrategyKeyword({
        data: { projectId, savedKeywordId, targetGroupId: null },
      }),
    onSuccess: () => {
      void invalidatePlan();
      toast.success("Termo removido do grupo.");
    },
    onError: (error) => {
      toast.error(getStandardErrorMessage(error, "Falha ao remover termo."));
    },
  });

  const filteredSavedGroups = useMemo(
    () => filterStrategyGroups(data?.groups ?? [], filters),
    [data?.groups, filters],
  );
  const filteredSuggestions = useMemo(
    () => filterStrategyGroups(data?.suggestedGroups ?? [], filters),
    [data?.suggestedGroups, filters],
  );

  const busy =
    saveMutation.isPending ||
    applyAllMutation.isPending ||
    deleteMutation.isPending ||
    unassignMutation.isPending;

  if (planQuery.isError) {
    return (
      <QueryError
        error={planQuery.error}
        fallback="Falha ao carregar planejador de categorias e páginas."
        onRetry={() => void planQuery.refetch()}
        isRetrying={planQuery.isFetching}
      />
    );
  }

  if (planQuery.isLoading || !data) {
    return (
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-20 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-56 rounded-xl" />
      </div>
    );
  }

  if (data.summary.totalSavedKeywords === 0 && data.groups.length === 0) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-2 py-10 text-center">
          <Layers className="size-8 text-muted-foreground" />
          <p className="font-medium">
            Nenhuma palavra-chave salva para planejar
          </p>
          <p className="max-w-md text-xs text-muted-foreground">
            Salve termos na Pesquisa de palavras-chave ou importe uma lista para
            agrupar por intenção, tipo de página e sobreposição de SERP.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <StrategySummaryStrip
        summary={data.summary}
        projectContextSummary={data.projectContextSummary}
        limitations={data.limitations}
      />

      <StrategyPlannerFilters
        filters={filters}
        availableTags={data.availableTags}
        onChange={setFilters}
        onCreateGroup={() =>
          setEditorDraft(
            draftFromKeywords(
              data.unassignedKeywords.slice(0, 1),
              data.projectDomain,
            ),
          )
        }
      />

      {filteredSuggestions.length > 0 ? (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold">
                Grupos sugeridos para revisão
              </h2>
              <Badge variant="soft" size="sm">
                {filteredSuggestions.length}
              </Badge>
            </div>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => applyAllMutation.mutate(filteredSuggestions)}
            >
              <CheckCheck data-icon="inline-start" />
              Salvar todas as sugestões ({filteredSuggestions.length})
            </Button>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {filteredSuggestions.map((suggestion) => (
              <StrategySuggestionCard
                key={suggestion.suggestionKey}
                suggestion={suggestion}
                busy={busy}
                onReview={(item) => setEditorDraft(draftFromSuggestion(item))}
                onAccept={(item) => applyAllMutation.mutate([item])}
              />
            ))}
          </div>
        </section>
      ) : null}

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold">
            Mapeamento salvo de páginas e categorias
          </h2>
          <Badge variant="secondary" size="sm">
            {filteredSavedGroups.length}
          </Badge>
        </div>

        {filteredSavedGroups.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center text-xs text-muted-foreground">
              {data.groups.length === 0
                ? "Revise e aceite uma sugestão acima ou crie um grupo manual para salvar o mapeamento de URLs."
                : "Nenhum grupo salvo corresponde aos filtros atuais."}
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {filteredSavedGroups.map((group) => (
              <StrategyGroupCard
                key={group.id}
                group={group}
                busy={busy}
                onEdit={(item) => setEditorDraft(draftFromSavedGroup(item))}
                onDelete={(item) => setDeletingGroup(item)}
                onRemoveKeyword={(kwId) => unassignMutation.mutate(kwId)}
              />
            ))}
          </div>
        )}
      </section>

      {editorDraft ? (
        <StrategyGroupEditorDialog
          initialDraft={editorDraft}
          projectDomain={data.projectDomain}
          allKeywords={allKeywords}
          keywordGroupOwner={keywordGroupOwner}
          existingUrls={data.existingUrls}
          savedGroups={data.groups}
          cannibalizationSignals={data.cannibalizationSignals}
          isPending={saveMutation.isPending}
          onClose={() => setEditorDraft(null)}
          onSave={(draft) => saveMutation.mutate(draft)}
        />
      ) : null}

      {deletingGroup ? (
        <ConfirmDialog
          title="Excluir grupo do planejamento?"
          confirmLabel="Excluir grupo"
          destructive
          pending={deleteMutation.isPending}
          onConfirm={() => deleteMutation.mutate(deletingGroup.id)}
          onClose={() => setDeletingGroup(null)}
        >
          O grupo <strong>{deletingGroup.name}</strong> será removido, mas as
          palavras-chave salvas continuarão no projeto e voltarão a ficar
          disponíveis para agrupamento.
        </ConfirmDialog>
      ) : null}
    </div>
  );
}
