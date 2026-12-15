import { useState } from "react";
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Button } from "@/client/components/ui/button";
import { DataTable, useDataTable } from "@/client/components/table/DataTable";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import {
  getRecommendationBatch,
  setRecommendationStatus,
} from "@/serverFunctions/opportunities";
import type {
  Recommendation,
  RecommendationKind,
  RecommendationStatus,
  SeoGeoInput,
} from "@/types/schemas/opportunities";

const KIND_LABELS: Record<RecommendationKind, string> = {
  create_page: "Criar página",
  improve_page: "Melhorar página",
  consolidate_pages: "Consolidar páginas",
  earn_ai_citation: "Conquistar citação em IA",
};

const STATUS_LABELS: Record<RecommendationStatus, string> = {
  open: "Aberta",
  done: "Concluída",
  dismissed: "Descartada",
};

/** The month's deduplicated recommendations, loaded batch by batch. */
export function RecommendationBatches({
  projectId,
  days,
}: {
  projectId: string;
  days: SeoGeoInput["days"];
}) {
  // Builds every candidate opportunity, so it waits for an explicit request.
  const [requested, setRequested] = useState(false);
  const queryClient = useQueryClient();
  const queryKey = ["recommendationBatches", projectId, days];
  const query = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) =>
      getRecommendationBatch({
        data: { projectId, days, cursor: pageParam, batchSize: 100 },
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    staleTime: 5 * 60_000,
    retry: false,
    enabled: requested,
  });
  const refresh = () => queryClient.resetQueries({ queryKey });
  const regenerate = useMutation({
    mutationFn: () =>
      getRecommendationBatch({
        data: { projectId, days, batchSize: 1, regenerate: true },
      }),
    onSuccess: refresh,
    onError: (error) => toast.error(getStandardErrorMessage(error)),
  });
  const first = query.data?.pages[0];
  if (!requested)
    return (
      <Button
        type="button"
        size="xs"
        variant="outline"
        className="self-start"
        onClick={() => setRequested(true)}
      >
        Montar recomendações do mês em lotes
      </Button>
    );
  if (query.isPending)
    return (
      <p className="text-xs text-muted-foreground">
        Montando as recomendações do mês…
      </p>
    );
  if (query.isError || !first)
    return (
      <p className="text-xs text-muted-foreground">
        Não foi possível montar as recomendações do mês.
      </p>
    );
  const items = query.data.pages.flatMap((page) => page.batch);
  return (
    <section className="flex flex-col gap-2 border-t border-border pt-3">
      <h3 className="text-sm font-medium">
        Recomendações de {first.month}: {first.distinct} distintas para a
        capacidade de {first.target}
      </h3>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        Geradas em {new Date(first.generatedAt).toLocaleString("pt-BR")} e
        salvas para o mês.
        <Button
          type="button"
          size="xs"
          variant="outline"
          disabled={regenerate.isPending}
          onClick={() => regenerate.mutate()}
        >
          Regenerar o mês
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Deduplicadas por mês, URL, termo e ação ({first.duplicates} repetidas
        removidas) · {first.withoutEvidence} oportunidades sem amostra nas duas
        fontes ficaram de fora · nenhuma chamada paga.
      </p>
      {first.status === "insufficient_data" && (
        <Alert variant="info">
          <AlertDescription className="text-xs text-foreground">
            Dados insuficientes: faltam {first.shortfall} para {first.target}.
            Só entram recomendações com evidência no Search Console e nas
            respostas de IA; nada é criado para completar a cota.
          </AlertDescription>
        </Alert>
      )}
      {items.length > 0 && (
        <RecommendationsTable
          projectId={projectId}
          items={items}
          onChanged={refresh}
        />
      )}
      {query.hasNextPage && (
        <Button
          type="button"
          size="xs"
          variant="outline"
          className="self-start"
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          Carregar próximo lote ({items.length} de {first.distinct})
        </Button>
      )}
    </section>
  );
}

function RecommendationsTable({
  projectId,
  items,
  onChanged,
}: {
  projectId: string;
  items: Recommendation[];
  onChanged: () => void;
}) {
  const columns: ColumnDef<Recommendation>[] = [
    {
      id: "kind",
      header: "Ação",
      accessorFn: (item) => KIND_LABELS[item.kind],
      meta: {
        cellClassName: "whitespace-nowrap text-xs",
        filter: { kind: "select" },
      },
    },
    {
      id: "term",
      header: "Termo e página",
      accessorFn: (item) => `${item.term} ${item.url ?? ""}`.trim(),
      meta: {
        cellClassName: "max-w-xs whitespace-normal text-xs",
        filter: { kind: "text" },
      },
      cell: ({ row }) => (
        <>
          {row.original.term}
          {row.original.url && (
            <span className="block break-all font-mono text-muted-foreground">
              {row.original.url}
            </span>
          )}
        </>
      ),
    },
    {
      id: "clicks",
      header: "Cliques",
      accessorFn: (item) => item.evidence.clicks,
      meta: {
        cellClassName: "text-xs tabular-nums",
        filter: { kind: "number" },
      },
      cell: ({ row }) => row.original.evidence.clicks ?? "—",
    },
    {
      id: "position",
      header: "Posição",
      accessorFn: (item) => item.evidence.position,
      meta: {
        cellClassName: "text-xs tabular-nums",
        filter: { kind: "number" },
      },
      cell: ({ row }) => row.original.evidence.position ?? "—",
    },
    {
      id: "aiCitations",
      header: "Citações em IA",
      accessorFn: (item) => item.evidence.aiCitations,
      meta: {
        cellClassName: "whitespace-nowrap text-xs tabular-nums",
        filter: { kind: "number" },
      },
      cell: ({ row }) =>
        `${row.original.evidence.aiCitations}/${row.original.evidence.aiAnswers}`,
    },
    {
      id: "status",
      header: "Situação",
      accessorFn: (item) => STATUS_LABELS[item.status],
      meta: {
        cellClassName: "whitespace-nowrap text-xs",
        filter: { kind: "select" },
      },
      cell: ({ row }) => (
        <StatusControl
          projectId={projectId}
          item={row.original}
          onChanged={onChanged}
        />
      ),
    },
  ];
  const table = useDataTable({
    data: items,
    columns,
    getRowId: (item) => item.key,
    withSorting: true,
    withFilters: true,
  });
  return (
    <DataTable
      table={table}
      searchPlaceholder="Buscar recomendações"
      scrollClassName="max-h-96"
      empty={{ title: "Nenhuma recomendação" }}
    />
  );
}

function StatusControl({
  projectId,
  item,
  onChanged,
}: {
  projectId: string;
  item: Recommendation;
  onChanged: () => void;
}) {
  const change = useMutation({
    mutationFn: (status: RecommendationStatus) =>
      setRecommendationStatus({ data: { projectId, key: item.key, status } }),
    onSuccess: onChanged,
    onError: (error) => toast.error(getStandardErrorMessage(error)),
  });
  if (item.status !== "open")
    return (
      <span className="flex items-center gap-2">
        {STATUS_LABELS[item.status]}
        <Button
          type="button"
          size="xs"
          variant="ghost"
          disabled={change.isPending}
          onClick={() => change.mutate("open")}
        >
          Reabrir
        </Button>
      </span>
    );
  return (
    <span className="flex gap-1">
      <Button
        type="button"
        size="xs"
        variant="outline"
        disabled={change.isPending}
        onClick={() => change.mutate("done")}
      >
        Concluir
      </Button>
      <Button
        type="button"
        size="xs"
        variant="ghost"
        disabled={change.isPending}
        onClick={() => change.mutate("dismissed")}
      >
        Descartar
      </Button>
    </span>
  );
}
