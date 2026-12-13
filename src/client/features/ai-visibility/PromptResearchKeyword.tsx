import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { RowSelectionState } from "@tanstack/react-table";
import { Plus } from "lucide-react";
import {
  TableBulkActionBar,
  TableBulkActionButton,
} from "@/client/components/table/TableBulkActionBar";
import { Badge } from "@/client/components/ui/badge";
import { researchAiVisibilityPrompts } from "@/serverFunctions/ai-visibility";
import { normalizeAiSuggestion } from "@/shared/ai-prompt-suggestions";
import type {
  AiPromptResearchMarket,
  AiTrackerState,
} from "@/shared/ai-visibility";
import { PromptResearchTable } from "./PromptResearchTable";
import { TopicField } from "./TopicField";
import { TrackerPatchReview } from "./TrackerPatchReview";
import { AiQueryError, aiVisibilityKey } from "./shared";

export function PromptResearchKeyword({
  projectId,
  state,
  keyword,
  market = "us",
}: {
  projectId: string;
  state: AiTrackerState;
  keyword: string;
  market?: AiPromptResearchMarket;
}) {
  const queryClient = useQueryClient();
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  // The prompts to track and their topic, while the user reviews them.
  const [change, setChange] = useState<{
    prompts: string[];
    topic: string;
  } | null>(null);
  // The tracked prompts refresh tracked flags after any tracker edit. The
  // server reuses its cached provider response, so this costs no extra credits.
  const research = useQuery({
    queryKey: [
      ...aiVisibilityKey(projectId),
      "research",
      keyword,
      market,
      state.prompts.filter((prompt) => !prompt.archived).map(({ id }) => id),
    ],
    queryFn: () =>
      researchAiVisibilityPrompts({ data: { projectId, keyword, market } }),
    retry: false,
    staleTime: 60 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
  // Table order, so the review lists prompts as the user sees them.
  const selected = (research.data?.prompts ?? [])
    .filter((prompt) => rowSelection[prompt.text])
    .map((prompt) => prompt.text);
  // Defaults to the saved topic that matches the keyword, else the keyword.
  const track = () =>
    setChange({
      prompts: selected,
      topic:
        state.topics.find(
          (name) =>
            normalizeAiSuggestion(name) === normalizeAiSuggestion(keyword),
        ) ?? keyword,
    });
  const topic = change?.topic.trim();
  return (
    <>
      <TableBulkActionBar
        selectedCount={selected.length}
        onClear={() => setRowSelection({})}
        actions={
          <div className="flex items-center px-1.5">
            <TableBulkActionButton
              icon={<Plus className="size-3.5" />}
              onClick={track}
            >
              Monitorar prompts
            </TableBulkActionButton>
          </div>
        }
      />
      <PromptResearchTable
        prompts={research.data?.prompts ?? []}
        rowSelection={rowSelection}
        onRowSelectionChange={setRowSelection}
        isLoading={research.isPending}
        error={
          research.isError ? (
            <AiQueryError
              error={research.error}
              retry={() => {
                void research.refetch();
              }}
            />
          ) : undefined
        }
        empty={{
          title: `Nenhum prompt encontrado para “${keyword}”`,
          description: "Tente um termo mais curto e mais amplo.",
        }}
        toolbar={
          <div className="space-y-1.5 border-b px-4 py-3 border-border">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-medium">Prompts sobre “{keyword}”</h2>
              <Badge variant={market === "br" ? "secondary" : "outline"}>
                {market === "br" ? "Brasil · pt-BR" : "EUA · en-US"}
              </Badge>
            </div>
            {research.data && (
              <div className="space-y-1 text-xs text-muted-foreground">
                <p>
                  <span className="font-medium text-foreground">Origem:</span>{" "}
                  {research.data.source}.
                </p>
                <p
                  className={
                    research.data.fallbackUsed
                      ? "rounded-md border border-border bg-muted/40 px-2.5 py-1.5 text-foreground"
                      : undefined
                  }
                >
                  {research.data.notice}
                </p>
              </div>
            )}
          </div>
        }
      />
      {change && (
        <TrackerPatchReview
          projectId={projectId}
          state={state}
          patch={{
            prompts: change.prompts.map((text) => ({
              text,
              topic: topic || undefined,
            })),
          }}
          canSave={Boolean(topic)}
          onClose={() => setChange(null)}
          onSaved={(next) => {
            queryClient.setQueryData(
              [...aiVisibilityKey(projectId), "tracker"],
              next,
            );
            setChange(null);
            setRowSelection({});
          }}
        >
          <TopicField
            topics={state.topics}
            value={change.topic}
            onChange={(name) => setChange({ ...change, topic: name })}
          />
        </TrackerPatchReview>
      )}
    </>
  );
}
