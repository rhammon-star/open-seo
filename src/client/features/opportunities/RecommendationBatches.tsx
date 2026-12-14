import { useState } from "react";
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Button } from "@/client/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/client/components/ui/table";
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
        <div className="max-h-96 overflow-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Ação</TableHead>
                <TableHead>Termo e página</TableHead>
                <TableHead>Evidência</TableHead>
                <TableHead>Situação</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((item) => (
                <TableRow key={item.key}>
                  <TableCell className="whitespace-nowrap text-xs">
                    {KIND_LABELS[item.kind]}
                  </TableCell>
                  <TableCell className="max-w-xs whitespace-normal text-xs">
                    {item.term}
                    {item.url && (
                      <span className="block break-all font-mono text-muted-foreground">
                        {item.url}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs tabular-nums">
                    {item.evidence.clicks ?? "—"} cliques · posição{" "}
                    {item.evidence.position ?? "—"} ·{" "}
                    {item.evidence.aiCitations}/{item.evidence.aiAnswers}{" "}
                    citações em IA
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs">
                    <StatusControl
                      projectId={projectId}
                      item={item}
                      onChanged={refresh}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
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
