import { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { cn } from "cn";
import { Link, useNavigate } from "@tanstack/react-router";
import type {
  AiEngine,
  AiObservationRow,
  AiPrompt,
} from "@/shared/ai-visibility";
import { ConfirmDialog } from "@/client/components/ConfirmDialog";
import { Spinner } from "@/client/components/ui/spinner";
import { DataTable, useDataTable } from "@/client/components/table/DataTable";
import {
  buildInventoryRows,
  TopicToggle,
  answeredEngines,
  competitorCount,
  ownRateColumn,
  type InventoryRow,
} from "./promptInventoryRows";
import { PromptActionsMenu } from "./PromptActions";
import { RenameTopicDialog } from "./RenameTopicDialog";
import { CompetitorStack, EngineResults } from "./PromptResultCells";
import type { AiTrackerPatch } from "@/types/schemas/ai-visibility";

export enum BrandedFilter {
  All = "all",
  NonBranded = "neutral",
  Branded = "branded",
}

export function PromptInventory({
  projectId,
  prompts,
  topics,
  search,
  brandedFilter,
  engines,
  rows,
  loading,
  scheduled,
  pending,
  onEdit,
  onReduce,
  onReview,
}: {
  projectId: string;
  /** Unarchived prompts; topic pause and archive act on all of them. */
  prompts: AiPrompt[];
  topics: string[];
  search: string;
  brandedFilter: BrandedFilter;
  engines: AiEngine[];
  rows: AiObservationRow[] | undefined;
  /** The run's answers are still loading; prompts show before their rates. */
  loading: boolean;
  /** Whether the tracker has a schedule; pausing only skips scheduled runs. */
  scheduled: boolean;
  pending: boolean;
  onEdit: (prompt: AiPrompt) => void;
  /** Saves with no cost review: pause, archive and topic changes add no answers. */
  onReduce: (patch: AiTrackerPatch) => void;
  onReview: (patch: AiTrackerPatch) => void;
}) {
  const navigate = useNavigate();
  const [archiving, setArchiving] = useState<{
    kind: "prompt" | "topic";
    name: string;
    promptIds: string[];
  } | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const data = useMemo(() => {
    const matches = (prompt: AiPrompt) =>
      (brandedFilter === BrandedFilter.All ||
        prompt.branded === (brandedFilter === BrandedFilter.Branded)) &&
      (!search ||
        prompt.text.toLocaleLowerCase().includes(search.toLocaleLowerCase()));
    return buildInventoryRows({ prompts, topics, rows, matches });
  }, [prompts, topics, search, brandedFilter, rows]);
  const columns = useMemo<ColumnDef<InventoryRow>[]>(
    () => [
      {
        id: "name",
        header: "Prompts por tópico",
        accessorFn: (row) => row.label,
        meta: {
          headerClassName: "w-full",
          cellClassName: (row) =>
            row.original.topic ? "bg-muted/40 py-3" : undefined,
        },
        cell: ({ row }) => {
          const { topic, prompt } = row.original;
          if (topic) return <TopicToggle row={row} topic={topic} />;
          if (!prompt) return null;
          const ready = promptHasResults(prompt, rows);
          const running =
            !ready && !!row.original.rows?.some((r) => r.status === "pending");
          return (
            <div className={cn("min-w-72 py-1 pl-6", !ready && "opacity-60")}>
              {ready ? (
                <Link
                  to="/p/$projectId/ai-visibility/prompts/$promptId"
                  params={{ projectId, promptId: prompt.id }}
                  className="whitespace-pre-wrap text-sm font-medium underline-offset-4 hover:text-primary hover:underline"
                  data-ph-mask
                  // The row navigates too; this keeps new-tab clicks to one tab.
                  onClick={(event) => event.stopPropagation()}
                >
                  {prompt.text}
                </Link>
              ) : (
                <span
                  className="whitespace-pre-wrap text-sm font-medium text-muted-foreground"
                  data-ph-mask
                >
                  {prompt.text}
                </span>
              )}
              <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                {running && <Spinner className="size-3" />}
                {running
                  ? "Coletando respostas"
                  : prompt.paused
                    ? "Pausado"
                    : "Ativo"}{" "}
                · {prompt.branded ? "Com marca" : "Sem marca"}
              </p>
            </div>
          );
        },
      },
      {
        id: "engines",
        header: "Mecanismos",
        // Engines that answered; topics sum nothing, so they sort by their prompts.
        accessorFn: (row) => (row.topic ? null : answeredEngines(row.rows)),
        meta: { filter: { kind: "number" } },
        cell: ({ row }) =>
          row.original.prompt ? (
            <div
              className={
                promptHasResults(row.original.prompt, rows)
                  ? undefined
                  : "opacity-60"
              }
            >
              <EngineResults engines={engines} rows={row.original.rows} />
            </div>
          ) : null,
      },
      {
        id: "competitors",
        header: "Concorrentes mencionados",
        accessorFn: (row) => (loading ? null : competitorCount(row.rows)),
        meta: { filter: { kind: "number" } },
        cell: ({ row }) => (
          <div
            className={
              row.original.prompt &&
              !promptHasResults(row.original.prompt, rows)
                ? "opacity-60"
                : undefined
            }
          >
            <CompetitorStack rows={row.original.rows} loading={loading} />
          </div>
        ),
      },
      ownRateColumn("mentions", "Menções à marca", "mentioned", loading),
      ownRateColumn("citations", "Citações próprias", "cited", loading),
      {
        id: "actions",
        enableSorting: false,
        enableColumnFilter: false,
        header: () => <span className="sr-only">Gerenciar monitoramento</span>,
        cell: ({ row }) => {
          const { topic, prompt } = row.original;
          const topicPaused = !!topic?.prompts.every((item) => item.paused);
          // Menu items portal out, but their clicks still bubble to the row.
          return (
            <div
              className="flex justify-end"
              onClick={(event) => event.stopPropagation()}
            >
              {topic ? (
                <PromptActionsMenu
                  label={`Ações para o tópico ${topic.name}`}
                  kind="topic"
                  paused={topicPaused}
                  scheduled={scheduled}
                  pending={pending}
                  onEdit={() => setRenaming(topic.name)}
                  onTogglePause={() => {
                    const patch = {
                      prompts: topic.prompts.map((item) => ({
                        id: item.id,
                        text: item.text,
                        paused: !topicPaused,
                      })),
                    };
                    if (topicPaused) onReview(patch);
                    else onReduce(patch);
                  }}
                  onArchive={() =>
                    setArchiving({
                      kind: "topic",
                      name: topic.name,
                      promptIds: topic.prompts.map((item) => item.id),
                    })
                  }
                />
              ) : prompt ? (
                <PromptActionsMenu
                  label={`Ações para ${prompt.text}`}
                  kind="prompt"
                  paused={prompt.paused}
                  scheduled={scheduled}
                  pending={pending}
                  onEdit={() => onEdit(prompt)}
                  onTogglePause={() => {
                    const patch = {
                      prompts: [
                        {
                          id: prompt.id,
                          text: prompt.text,
                          paused: !prompt.paused,
                        },
                      ],
                    };
                    if (prompt.paused) onReview(patch);
                    else onReduce(patch);
                  }}
                  onArchive={() =>
                    setArchiving({
                      kind: "prompt",
                      name: prompt.text,
                      promptIds: [prompt.id],
                    })
                  }
                />
              ) : null}
            </div>
          );
        },
      },
    ],
    [
      engines,
      loading,
      onEdit,
      onReduce,
      onReview,
      pending,
      projectId,
      rows,
      scheduled,
    ],
  );
  const table = useDataTable({
    data,
    columns,
    withSorting: true,
    withFilters: true,
    withExpanded: true,
    getSubRows: (row) => row.subRows,
    getRowId: (row) => row.id,
    getRowCanExpand: (row) => Boolean(row.original.topic),
    filterFromLeafRows: true,
    autoResetExpanded: false,
    initialState: { expanded: true },
  });
  if (!data.length)
    return (
      <p className="p-8 text-center text-sm text-muted-foreground">
        Nenhum prompt correspondente. Adicione prompts ou ajuste sua busca e
        filtro.
      </p>
    );
  return (
    <>
      <DataTable
        table={table}
        searchPlaceholder="Buscar prompt ou tópico"
        empty={{ title: "Nenhum prompt" }}
        onRowClick={(row) => {
          const { prompt } = row.original;
          if (!prompt) row.toggleExpanded();
          else if (promptHasResults(prompt, rows))
            void navigate({
              to: "/p/$projectId/ai-visibility/prompts/$promptId",
              params: { projectId, promptId: prompt.id },
            });
        }}
      />
      {renaming && (
        <RenameTopicDialog
          topic={renaming}
          onClose={() => setRenaming(null)}
          onRename={(name) => {
            // A topic is the name its prompts share, so renaming moves them.
            onReduce({
              prompts: prompts
                .filter((prompt) => prompt.topic === renaming)
                .map((prompt) => ({
                  id: prompt.id,
                  text: prompt.text,
                  topic: name,
                })),
            });
            setRenaming(null);
          }}
        />
      )}
      {archiving && (
        <ConfirmDialog
          title={
            archiving.kind === "topic" ? "Arquivar tópico?" : "Arquivar prompt?"
          }
          confirmLabel="Arquivar"
          destructive
          onConfirm={() => {
            onReduce({ archivePromptIds: archiving.promptIds });
            setArchiving(null);
          }}
          onClose={() => setArchiving(null)}
        >
          {archiving.kind === "topic"
            ? `Isso interrompe o monitoramento de todos os prompts em "${archiving.name}".`
            : `Isso interrompe o monitoramento de "${archiving.name}".`}{" "}
          Você ainda não pode visualizar prompts arquivados. O histórico de
          respostas deles é mantido e retorna se você adicionar o mesmo prompt
          novamente.
        </ConfirmDialog>
      )}
    </>
  );
}

/**
 * The tracker state knows earlier runs; answers arriving in the current run
 * unlock a prompt before the state refreshes.
 */
export function promptHasResults(
  prompt: AiPrompt,
  rows: AiObservationRow[] | undefined,
) {
  return (
    prompt.hasResults ||
    !!rows?.some(
      (row) => row.promptId === prompt.id && row.answerStatus === "answered",
    )
  );
}
