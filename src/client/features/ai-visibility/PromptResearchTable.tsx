import { useMemo, type ComponentProps } from "react";
import type {
  ColumnDef,
  OnChangeFn,
  RowSelectionState,
} from "@tanstack/react-table";
import { ChevronDown, ChevronRight } from "lucide-react";
import { SafeExternalLink } from "@/client/components/SafeExternalLink";
import {
  DataTable,
  type DataTableFrameProps,
  makeSelectionColumn,
  useDataTable,
  useSelectionAnchor,
} from "@/client/components/table/DataTable";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import type { AiResearchedPrompt } from "@/shared/ai-visibility";
import { DomainFavicon } from "./DomainFavicon";

const isDerivedOrigin = (origin: AiResearchedPrompt["origin"]) =>
  origin === "gsc_br" || origin === "derived_pt_br";

const promptColumns: ColumnDef<AiResearchedPrompt>[] = [
  {
    id: "prompt",
    accessorFn: (prompt) => prompt.text,
    header: "Prompt",
    cell: ({ row: { original: prompt } }) => (
      <>
        <span>{prompt.text}</span>
        {prompt.origin !== "chatgpt_us" && (
          <Badge variant="outline" className="ml-2">
            {prompt.originLabel}
          </Badge>
        )}
        {prompt.tracked && (
          <Badge variant="secondary" className="ml-2">
            Monitorado
          </Badge>
        )}
        {prompt.variants.length > 0 && (
          <p
            className="text-xs text-muted-foreground"
            title={prompt.variants.join("\n")}
          >
            +{prompt.variants.length}{" "}
            {prompt.variants.length === 1
              ? "prompt semelhante mesclado"
              : "prompts semelhantes mesclados"}
          </p>
        )}
      </>
    ),
  },
  {
    id: "sources",
    accessorFn: (prompt) => prompt.sources.length,
    header: "Fontes",
    meta: { headerClassName: "w-40", filter: { kind: "number" } },
    cell: ({ row: { original: prompt } }) => (
      <>
        <span className="text-sm">
          {isDerivedOrigin(prompt.origin)
            ? "Sem resposta de IA"
            : prompt.sources.length
              ? `${prompt.sources.length} ${prompt.sources.length === 1 ? "fonte" : "fontes"}`
              : "Sem fontes"}
        </span>
        {prompt.ownDomainCited && (
          <Badge variant="success" size="sm" className="ml-2">
            Você
          </Badge>
        )}
      </>
    ),
  },
  {
    id: "expand",
    enableSorting: false,
    enableColumnFilter: false,
    header: () => <span className="sr-only">Detalhes</span>,
    meta: { headerClassName: "w-10" },
    cell: ({ row }) => (
      <Button
        variant="ghost"
        size="icon-sm"
        aria-expanded={row.getIsExpanded()}
        aria-label={`Mostrar fontes para ${row.original.text}`}
        onClick={() => row.toggleExpanded()}
      >
        {row.getIsExpanded() ? <ChevronDown /> : <ChevronRight />}
      </Button>
    ),
  },
];

/** Tracked prompts can't be selected; a selection only adds new prompts. */
export function PromptResearchTable({
  prompts,
  rowSelection,
  onRowSelectionChange,
  empty,
  ...frame
}: DataTableFrameProps & {
  prompts: AiResearchedPrompt[];
  rowSelection: RowSelectionState;
  onRowSelectionChange: OnChangeFn<RowSelectionState>;
  empty: ComponentProps<typeof DataTable>["empty"];
}) {
  const selectAnchorRef = useSelectionAnchor();
  const columns = useMemo(
    () => [
      makeSelectionColumn<AiResearchedPrompt>(
        selectAnchorRef,
        (row) => `Selecionar ${row.original.text}`,
      ),
      ...promptColumns,
    ],
    [selectAnchorRef],
  );
  const table = useDataTable({
    data: prompts,
    columns,
    withSorting: true,
    withFilters: true,
    state: { rowSelection },
    onRowSelectionChange,
    getRowId: (prompt) => prompt.text,
    enableRowSelection: (row) => !row.original.tracked,
  });
  return (
    <DataTable
      {...frame}
      table={table}
      empty={empty}
      searchPlaceholder="Buscar prompt"
      renderExpandedRow={(row) => <PromptSources prompt={row.original} />}
    />
  );
}

function PromptSources({ prompt }: { prompt: AiResearchedPrompt }) {
  if (isDerivedOrigin(prompt.origin)) {
    return (
      <div className="space-y-1.5 py-1 pl-10">
        <Badge variant="outline">{prompt.originLabel}</Badge>
        <p className="text-sm text-muted-foreground">
          {prompt.origin === "gsc_br"
            ? "Consulta observada no Google Search Console (Brasil, pt-BR). Ainda não possui resposta nem citações de IA; adicione ao monitoramento para coletar respostas."
            : "Sugestão derivada em português (Brasil, pt-BR) na falta de base nativa. Ainda não possui resposta nem citações de IA; adicione ao monitoramento para coletar respostas."}
        </p>
      </div>
    );
  }
  return (
    <div className="space-y-2 py-1 pl-10">
      <Badge variant={prompt.brandMentioned ? "success" : "outline"}>
        {prompt.brandMentioned
          ? "Sua marca foi mencionada"
          : "Sua marca não foi mencionada"}
      </Badge>
      {prompt.sources.length ? (
        <ul className="space-y-1.5">
          {prompt.sources.map((source) => (
            <li key={source.url} className="flex items-center gap-2 text-sm">
              <DomainFavicon domain={source.domain} />
              <span className="w-40 shrink-0 truncate text-muted-foreground">
                {source.domain}
              </span>
              <SafeExternalLink
                url={source.url}
                label={source.title ?? source.url}
                className="inline-flex min-w-0 items-center gap-1 hover:underline"
              />
              {source.own && (
                <Badge variant="success" size="sm">
                  Você
                </Badge>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          A IA respondeu de memória e não citou nenhuma fonte.
        </p>
      )}
    </div>
  );
}
