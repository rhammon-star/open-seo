import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { SafeExternalLink } from "@/client/components/SafeExternalLink";
import { SegmentedToggle } from "@/client/components/SegmentedToggle";
import { SkeletonTableRows } from "@/client/components/SkeletonPresets";
import { DataTableToolbar } from "@/client/components/table/DataTableToolbar";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import type { ColumnDef } from "@tanstack/react-table";
import { DataTable, useDataTable } from "@/client/components/table/DataTable";
import { downloadFile } from "@/client/lib/download";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { planAiVisibilityOpportunity } from "@/serverFunctions/ai-visibility";
import type {
  AiCitationOpportunities,
  AiCitationOpportunity,
} from "@/types/schemas/ai-visibility";
import {
  AiQueryError,
  aiEngineLabelPt,
  aiOpportunitiesQueryOptions,
  aiVisibilityKey,
  DEFAULT_AI_TREND_DAYS,
} from "./shared";
import { buildAiOpportunitiesCsv } from "./aiVisibilityCsv";

const periods = [
  { value: "7", icon: null, label: "7d" },
  { value: "28", icon: null, label: "28d" },
  { value: "90", icon: null, label: "90d" },
];

/** Prompts whose answers cite competitors and none of your pages. */
export function OpportunitiesTab({ projectId }: { projectId: string }) {
  const [days, setDays] = useState(DEFAULT_AI_TREND_DAYS);
  const query = useQuery(aiOpportunitiesQueryOptions(projectId, days));
  const data = query.data;
  return (
    <>
      <DataTableToolbar>
        <SegmentedToggle
          showLabels
          items={periods}
          value={String(days)}
          onChange={(next) =>
            setDays(next === "90" ? 90 : next === "7" ? 7 : 28)
          }
        />
        <Button
          size="sm"
          variant="outline"
          disabled={!data?.rows.length}
          onClick={() =>
            data &&
            downloadFile(
              buildAiOpportunitiesCsv(data),
              `oportunidades-ia-${data.days}d-${data.end}.csv`,
              "text/csv",
            )
          }
        >
          <Download />
          Exportar CSV
        </Button>
      </DataTableToolbar>
      {query.isError ? (
        <AiQueryError
          error={query.error}
          retry={() => {
            void query.refetch();
          }}
        />
      ) : query.isPending ? (
        <SkeletonTableRows rows={4} columns={5} className="p-4" />
      ) : (
        <OpportunitiesBody projectId={projectId} data={query.data} />
      )}
    </>
  );
}

function OpportunitiesBody({
  projectId,
  data,
}: {
  projectId: string;
  data: AiCitationOpportunities;
}) {
  if (!data.rows.length)
    return (
      <p className="p-10 text-center text-sm text-muted-foreground">
        {data.answered
          ? `Nenhuma das ${data.answered} respostas dos últimos ${data.days} dias cita um concorrente sem citar o seu site.`
          : `Não há respostas concluídas nos últimos ${data.days} dias.`}
      </p>
    );
  return (
    <div className="space-y-3 pb-4">
      <p className="px-4 pt-3 text-xs text-muted-foreground">
        {data.rows.length} prompts com respostas que citam concorrentes e não
        citam o seu site, de {data.answered} respostas concluídas sem a sua
        marca no prompt. Temas recorrentes:{" "}
        {data.topics
          .slice(0, 5)
          .map((topic) => `${topic.topic} (${topic.prompts})`)
          .join(", ")}
        .
      </p>
      <OpportunitiesTable projectId={projectId} rows={data.rows} />
    </div>
  );
}

function PlanButton({
  projectId,
  row,
}: {
  projectId: string;
  row: AiCitationOpportunity;
}) {
  const queryClient = useQueryClient();
  const plan = useMutation({
    mutationFn: () =>
      planAiVisibilityOpportunity({
        data: { projectId, promptId: row.promptId },
      }),
    onSuccess: (result) => {
      toast.success(
        result.alreadySaved
          ? "Este prompt já estava no planejamento."
          : "Pauta criada no planejamento.",
      );
      void queryClient.invalidateQueries({
        queryKey: [...aiVisibilityKey(projectId), "results", "opportunities"],
      });
    },
    onError: (error) => toast.error(getStandardErrorMessage(error)),
  });
  return row.plannedTopic ? (
    <Badge variant="secondary" title={row.plannedTopic.keyword}>
      Já é pauta
    </Badge>
  ) : (
    <Button
      size="sm"
      variant="outline"
      disabled={plan.isPending}
      onClick={() => plan.mutate()}
    >
      Levar ao planejamento
    </Button>
  );
}

function OpportunitiesTable({
  projectId,
  rows,
}: {
  projectId: string;
  rows: AiCitationOpportunity[];
}) {
  const columns = useMemo<ColumnDef<AiCitationOpportunity>[]>(
    () => [
      {
        id: "prompt",
        header: "Prompt",
        accessorFn: (row) => row.promptText,
        meta: {
          cellClassName: "min-w-56 max-w-sm whitespace-normal align-top",
        },
        cell: ({ row: { original: row } }) => (
          <>
            <Link
              to="/p/$projectId/ai-visibility/prompts/$promptId"
              params={{ projectId, promptId: row.promptId }}
              className="text-sm hover:underline"
              data-ph-mask
            >
              {row.promptText}
            </Link>
            <p className="mt-1 text-xs text-muted-foreground">{row.topic}</p>
          </>
        ),
      },
      {
        id: "sources",
        header: "Fonte citada",
        accessorFn: (row) =>
          row.sources.map((source) => source.title || source.url).join(" "),
        meta: {
          cellClassName: "min-w-56 max-w-sm whitespace-normal align-top",
        },
        cell: ({ row: { original: row } }) => (
          <ul className="space-y-1">
            {row.sources.slice(0, 3).map((source) => (
              <li key={source.url}>
                <SafeExternalLink
                  url={source.url}
                  label={source.title || source.url}
                  className="break-all text-sm text-primary hover:underline"
                />
                <p className="text-xs text-muted-foreground">
                  {source.brand} · {source.answers}{" "}
                  {source.answers === 1 ? "resposta" : "respostas"}
                </p>
              </li>
            ))}
            {row.sources.length > 3 && (
              <li className="text-xs text-muted-foreground">
                +{row.sources.length - 3} páginas
              </li>
            )}
          </ul>
        ),
      },
      {
        id: "engines",
        header: "Mecanismos",
        accessorFn: (row) => row.engines.map(aiEngineLabelPt).join(", "),
        meta: { cellClassName: "text-xs align-top" },
      },
      {
        id: "evidence",
        header: "Evidência",
        accessorFn: (row) => row.answers,
        meta: {
          cellClassName: "whitespace-nowrap text-xs tabular-nums align-top",
          filter: { kind: "number" },
        },
        cell: ({ row: { original: row } }) => (
          <>
            {row.answers} de {row.answered} respostas
            <ul className="mt-1 text-muted-foreground">
              {row.evidence.map((item) => (
                <li key={item.observationId}>
                  {aiEngineLabelPt(item.engine)} ·{" "}
                  {new Date(item.createdAt).toLocaleDateString("pt-BR")}
                </li>
              ))}
            </ul>
          </>
        ),
      },
      {
        id: "suggestion",
        header: "Sugestão",
        accessorFn: (row) =>
          row.targetUrl
            ? `Atualizar ${row.targetUrl}`
            : "Criar conteúdo novo para este tema",
        meta: {
          cellClassName:
            "min-w-48 max-w-xs whitespace-normal text-xs align-top",
        },
        cell: ({ row: { original: row } }) =>
          row.targetUrl ? (
            <>
              Atualizar{" "}
              <SafeExternalLink
                url={row.targetUrl}
                label={row.targetUrl}
                className="break-all text-primary hover:underline"
              />
            </>
          ) : (
            "Criar conteúdo novo para este tema"
          ),
      },
      {
        id: "plan",
        header: "Planejamento",
        accessorFn: (row) => (row.plannedTopic ? "Já é pauta" : "Sem pauta"),
        meta: {
          cellClassName: "whitespace-nowrap align-top",
          filter: {
            kind: "select",
            options: [
              { value: "Já é pauta", label: "Já é pauta" },
              { value: "Sem pauta", label: "Sem pauta" },
            ],
          },
        },
        cell: ({ row }) => (
          <PlanButton projectId={projectId} row={row.original} />
        ),
      },
    ],
    [projectId],
  );
  const table = useDataTable({
    data: rows,
    columns,
    withSorting: true,
    withFilters: true,
    getRowId: (row) => row.promptId,
  });
  return (
    <DataTable
      table={table}
      searchPlaceholder="Buscar prompt ou fonte"
      empty={{ title: "Sem oportunidades" }}
    />
  );
}
