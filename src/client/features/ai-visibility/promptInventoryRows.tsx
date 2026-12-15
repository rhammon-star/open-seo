import type { ColumnDef, Row } from "@tanstack/react-table";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import type { AiObservationRow, AiPrompt } from "@/shared/ai-visibility";
import { PromptRate } from "./PromptResultCells";

export type InventoryRow = {
  id: string;
  label: string;
  rows: AiObservationRow[] | undefined;
  /** A topic row groups its prompts, which are its `subRows`. */
  topic?: { name: string; prompts: AiPrompt[]; shownCount: number };
  prompt?: AiPrompt;
  subRows?: InventoryRow[];
};

export const answeredEngines = (rows: AiObservationRow[] | undefined) =>
  rows ? rows.filter((row) => row.answerStatus === "answered").length : null;

export function competitorCount(rows: AiObservationRow[] | undefined) {
  if (!rows) return null;
  const named = new Set<string>();
  for (const row of rows)
    for (const brand of row.brands)
      if (!brand.own && brand.mentioned) named.add(brand.domain);
  return named.size;
}

export function ownRateColumn(
  id: string,
  header: string,
  kind: "mentioned" | "cited",
  loading: boolean,
): ColumnDef<InventoryRow> {
  return {
    id,
    header,
    // Same eligibility as `PromptRate`: answered rows that track your brand.
    accessorFn: ({ rows }) => {
      const eligible =
        rows?.filter(
          (row) =>
            row.answerStatus === "answered" &&
            row.brands.some((brand) => brand.own),
        ) ?? [];
      if (!eligible.length) return null;
      const count = eligible.filter((row) =>
        row.brands.some((brand) => brand.own && brand[kind]),
      ).length;
      return (count / eligible.length) * 100;
    },
    meta: { filter: { kind: "number" } },
    cell: ({ row }) => (
      <PromptRate rows={row.original.rows} kind={kind} loading={loading} />
    ),
  };
}

/** One topic row per topic, with its matching prompts as sub-rows. */
export function buildInventoryRows({
  prompts,
  topics,
  rows,
  matches,
}: {
  prompts: AiPrompt[];
  topics: string[];
  rows: AiObservationRow[] | undefined;
  /** The search and branded filters the tab already applies. */
  matches: (prompt: AiPrompt) => boolean;
}): InventoryRow[] {
  const rowsOf = (promptIds: string[]) =>
    rows?.filter((row) => promptIds.includes(row.promptId));
  return topics.flatMap((topic): InventoryRow[] => {
    const topicPrompts = prompts.filter((prompt) => prompt.topic === topic);
    const shown = topicPrompts.filter(matches);
    if (!shown.length) return [];
    return [
      {
        id: `topic:${topic}`,
        label: topic,
        topic: { name: topic, prompts: topicPrompts, shownCount: shown.length },
        rows: rowsOf(shown.map((prompt) => prompt.id)),
        subRows: shown.map((prompt) => ({
          id: prompt.id,
          label: prompt.text,
          prompt,
          rows: rowsOf([prompt.id]),
        })),
      },
    ];
  });
}

/** The topic name, which collapses and expands its prompts. */
export function TopicToggle({
  row,
  topic,
}: {
  row: Row<InventoryRow>;
  topic: NonNullable<InventoryRow["topic"]>;
}) {
  const paused = topic.prompts.every((item) => item.paused);
  return (
    <Button
      variant="ghost"
      size="sm"
      className="flex h-auto items-center justify-start gap-2 px-0 text-left hover:bg-transparent aria-expanded:bg-transparent"
      aria-expanded={row.getIsExpanded()}
      onClick={(event) => {
        event.stopPropagation();
        row.toggleExpanded();
      }}
    >
      {row.getIsExpanded() ? <ChevronDown /> : <ChevronRight />}
      <span className="inline-flex items-center gap-2">
        {topic.name}
        <span className="text-xs font-normal text-muted-foreground">
          {topic.shownCount} {topic.shownCount === 1 ? "prompt" : "prompts"}
          {paused ? " · Pausado" : ""}
        </span>
      </span>
    </Button>
  );
}
