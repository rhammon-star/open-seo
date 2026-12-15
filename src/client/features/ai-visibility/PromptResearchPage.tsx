import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { ChevronRight, Globe, Telescope } from "lucide-react";
import { EmptyState } from "@/client/components/EmptyState";
import { BackLink, PageHeader } from "@/client/components/PageHeader";
import { SearchCard, SearchInput } from "@/client/components/SearchCard";
import {
  SkeletonPageContent,
  SkeletonTableRows,
} from "@/client/components/SkeletonPresets";
import { Button } from "@/client/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/client/components/ui/select";
import type { ColumnDef } from "@tanstack/react-table";
import { DataTable, useDataTable } from "@/client/components/table/DataTable";
import type { AiPromptResearchMarket } from "@/shared/ai-visibility";
import { PromptResearchKeyword } from "./PromptResearchKeyword";
import {
  AiQueryError,
  aiResearchKeywordsQueryOptions,
  useAiVisibilityTracker,
} from "./shared";

const MARKET_OPTIONS: { value: AiPromptResearchMarket; label: string }[] = [
  { value: "us", label: "Estados Unidos · en-US (ChatGPT)" },
  { value: "br", label: "Brasil · pt-BR (Google / derivadas)" },
];

export function PromptResearchPage({
  projectId,
  keyword,
}: {
  projectId: string;
  keyword: string | undefined;
}) {
  const [market, setMarket] = useState<AiPromptResearchMarket>("us");
  const trackerQuery = useAiVisibilityTracker(projectId);
  const state = trackerQuery.data;
  if (trackerQuery.isPending) return <SkeletonPageContent />;
  if (trackerQuery.isError)
    return (
      <AiQueryError
        error={trackerQuery.error}
        retry={() => {
          void trackerQuery.refetch();
        }}
      />
    );
  return (
    <div className="space-y-4">
      <PageHeader
        title="Pesquisa de prompts"
        description="Encontre as perguntas que as pessoas fazem à IA sobre o seu mercado e os sites que as respostas citam."
        backLink={
          keyword && state?.configured ? (
            <BackLink
              to="/p/$projectId/ai-visibility/research"
              params={{ projectId }}
            >
              Palavras-chave relevantes
            </BackLink>
          ) : undefined
        }
      />
      {!state?.configured ? (
        <EmptyState
          icon={Telescope}
          title="A pesquisa de prompts começa com o monitoramento"
          description="Configure o monitoramento de prompts para pesquisar prompts para os seus tópicos."
          action={
            <Button
              size="sm"
              nativeButton={false}
              render={
                <Link to="/p/$projectId/ai-visibility" params={{ projectId }} />
              }
            >
              Configurar monitoramento de prompts
            </Button>
          }
        />
      ) : (
        <>
          {/* A new keyword resets the draft. The prefix keeps this key apart
              from its keyword-view sibling's. */}
          <KeywordSearch
            key={`search:${keyword ?? ""}`}
            projectId={projectId}
            keyword={keyword}
            market={market}
            onMarketChange={setMarket}
          />
          {keyword ? (
            <PromptResearchKeyword
              key={`${keyword}:${market}`}
              projectId={projectId}
              state={state}
              keyword={keyword}
              market={market}
            />
          ) : (
            <KeywordList projectId={projectId} />
          )}
        </>
      )}
    </div>
  );
}

function KeywordList({ projectId }: { projectId: string }) {
  const query = useQuery(aiResearchKeywordsQueryOptions(projectId));
  return (
    <div className="overflow-hidden rounded-lg border bg-card border-border">
      <div className="border-b p-4 border-border">
        <h2 className="font-medium">Palavras-chave relevantes</h2>
        <p className="text-sm text-muted-foreground">
          Selecione uma palavra-chave para ver os prompts que as pessoas fazem à
          IA sobre ela.
        </p>
      </div>
      {query.isPending ? (
        <SkeletonTableRows rows={5} columns={1} className="p-4" />
      ) : query.isError ? (
        <AiQueryError
          error={query.error}
          retry={() => {
            void query.refetch();
          }}
        />
      ) : !query.data.keywords.length ? (
        <p className="p-10 text-center text-sm text-muted-foreground">
          Adicione tópicos ao seu monitoramento ou busque uma palavra-chave
          acima.
        </p>
      ) : (
        <KeywordTable projectId={projectId} keywords={query.data.keywords} />
      )}
    </div>
  );
}

function KeywordTable({
  projectId,
  keywords,
}: {
  projectId: string;
  keywords: string[];
}) {
  const navigate = useNavigate();
  const columns = useMemo<ColumnDef<string>[]>(
    () => [
      {
        id: "keyword",
        header: "Palavra-chave",
        accessorFn: (keyword) => keyword,
        cell: ({ row }) => (
          <Link
            to="/p/$projectId/ai-visibility/research"
            params={{ projectId }}
            search={{ q: row.original }}
            className="font-medium hover:underline"
            // The row navigates too; this keeps new-tab clicks to one tab.
            onClick={(event) => event.stopPropagation()}
          >
            {row.original}
          </Link>
        ),
      },
      {
        id: "open",
        enableSorting: false,
        enableColumnFilter: false,
        meta: { headerClassName: "w-10" },
        header: () => <span className="sr-only">Abrir</span>,
        cell: () => <ChevronRight className="size-4 text-muted-foreground" />,
      },
    ],
    [projectId],
  );
  const table = useDataTable({
    data: keywords,
    columns,
    withSorting: true,
    withFilters: true,
    getRowId: (keyword) => keyword,
  });
  return (
    <DataTable
      table={table}
      searchPlaceholder="Buscar palavra-chave"
      empty={{ title: "Sem palavras-chave" }}
      // Any cell opens the keyword; the link keeps it keyboard reachable.
      onRowClick={(row) =>
        void navigate({
          to: "/p/$projectId/ai-visibility/research",
          params: { projectId },
          search: { q: row.original },
        })
      }
    />
  );
}

function KeywordSearch({
  projectId,
  keyword,
  market,
  onMarketChange,
}: {
  projectId: string;
  keyword: string | undefined;
  market: AiPromptResearchMarket;
  onMarketChange: (market: AiPromptResearchMarket) => void;
}) {
  const navigate = useNavigate();
  const [draft, setDraft] = useState(keyword ?? "");
  const [error, setError] = useState<string | null>(null);
  return (
    <SearchCard
      onSubmit={(event) => {
        event.preventDefault();
        if (!draft.trim()) {
          setError("Insira uma palavra-chave.");
          return;
        }
        void navigate({
          to: "/p/$projectId/ai-visibility/research",
          params: { projectId },
          search: { q: draft.trim() },
        });
      }}
      error={error}
      errorId="ai-keyword-research-error"
      secondRow={
        <p
          id="ai-keyword-research-cost"
          className="text-xs text-muted-foreground"
        >
          {market === "br"
            ? "Brasil (pt-BR): usa perguntas sugeridas do Google ou sugestões derivadas em português com origem explícita (nunca cai para inglês). Cerca de US$ 0,25 por palavra-chave na consulta inicial; o volume de prompts reais é desconhecido."
            : "EUA (en-US): cerca de US$ 0,25 em créditos por palavra-chave. O volume de prompts reais é desconhecido."}
        </p>
      }
    >
      <SearchInput
        value={draft}
        onChange={(event) => {
          setDraft(event.target.value);
          setError(null);
        }}
        placeholder="Insira uma palavra-chave"
        aria-label="Palavra-chave"
        aria-invalid={error ? true : undefined}
        aria-describedby={
          error
            ? "ai-keyword-research-error ai-keyword-research-cost"
            : "ai-keyword-research-cost"
        }
        maxLength={100}
      />
      <Select
        items={MARKET_OPTIONS}
        value={market}
        onValueChange={(next) => {
          if (next === "br" || next === "us") onMarketChange(next);
        }}
      >
        <SelectTrigger
          className="w-full lg:w-72"
          aria-label="Mercado da pesquisa"
        >
          <Globe className="size-3.5" />
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {MARKET_OPTIONS.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </SearchCard>
  );
}
