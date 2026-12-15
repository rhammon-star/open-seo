import { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { DataTable, useDataTable } from "@/client/components/table/DataTable";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, BookmarkPlus, Search } from "lucide-react";
import { toast } from "sonner";
import { QueryError } from "@/client/components/QueryState";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import { Card, CardContent } from "@/client/components/ui/card";
import { Checkbox } from "@/client/components/ui/checkbox";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/client/components/ui/select";
import { Skeleton } from "@/client/components/ui/skeleton";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { getStrategyPlan } from "@/serverFunctions/strategy";
import { getTopicIdeas, saveTopic } from "@/serverFunctions/topicResearch";
import { TOPIC_SOURCE_LABELS } from "@/shared/topicResearch";
import type {
  GetTopicIdeasInput,
  TopicIdea,
  TopicTrend,
} from "@/types/schemas/topicResearch";

const TREND_LABELS: Record<TopicTrend, string> = {
  rising: "Em alta",
  stable: "Estável",
  falling: "Em queda",
  unknown: "—",
};

const INTENT_LABELS: Record<TopicIdea["intent"], string> = {
  informational: "Informacional",
  commercial: "Comercial",
  transactional: "Transacional",
  navigational: "Navegacional",
};

function coverageWarning(idea: TopicIdea): string | null {
  if (idea.coverage === "saved_topic") return "Já salva como pauta.";
  if (idea.coverage === "existing_page" && idea.existingPage)
    return `Já coberta por ${idea.existingPage.url}`;
  return null;
}

function TopicIdeasTable({
  ideas,
  selectedKey,
  onSelect,
}: {
  ideas: TopicIdea[];
  selectedKey: string | null;
  onSelect: (key: string) => void;
}) {
  const columns = useMemo<ColumnDef<TopicIdea>[]>(
    () => [
      {
        id: "select",
        enableSorting: false,
        enableColumnFilter: false,
        meta: { headerClassName: "w-8" },
        header: () => <span className="sr-only">Escolher</span>,
        cell: ({ row: { original: idea } }) => (
          <input
            type="radio"
            name="topic-idea"
            aria-label={`Escolher ${idea.keyword}`}
            checked={selectedKey === idea.key}
            onChange={() => onSelect(idea.key)}
          />
        ),
      },
      {
        accessorKey: "keyword",
        header: "Pauta / palavra principal",
        cell: ({ row: { original: idea } }) => (
          <>
            {idea.keyword}
            {idea.isQuestion ? (
              <Badge variant="outline" className="ml-2">
                Pergunta
              </Badge>
            ) : null}
            {idea.coverage === "saved_topic" ? (
              <Badge variant="secondary" className="ml-2">
                Pauta salva
              </Badge>
            ) : null}
          </>
        ),
      },
      {
        id: "sources",
        header: "Fontes",
        accessorFn: (idea) =>
          idea.sources.map((s) => TOPIC_SOURCE_LABELS[s]).join(", "),
        meta: { cellClassName: "text-xs" },
      },
      {
        id: "intent",
        header: "Intenção",
        accessorFn: (idea) => INTENT_LABELS[idea.intent],
        meta: { filter: { kind: "select" } },
      },
      {
        accessorKey: "searchVolume",
        header: "Volume",
        meta: { filter: { kind: "number" } },
        cell: ({ row }) => row.original.searchVolume ?? "—",
      },
      {
        id: "trend",
        header: "Tendência",
        accessorFn: (idea) => TREND_LABELS[idea.trend],
        meta: { filter: { kind: "select" } },
      },
      {
        id: "existingPage",
        header: "Página existente",
        accessorFn: (idea) => idea.existingPage?.url ?? null,
        meta: { cellClassName: "max-w-64 truncate text-xs" },
        cell: ({ row: { original: idea } }) =>
          idea.existingPage ? (
            <span title={idea.existingPage.url}>
              {idea.existingPage.url}
              {idea.existingPage.position != null
                ? ` (pos. ${idea.existingPage.position})`
                : ""}
            </span>
          ) : (
            "—"
          ),
      },
    ],
    [selectedKey, onSelect],
  );
  const table = useDataTable({
    data: ideas,
    columns,
    withSorting: true,
    withFilters: true,
    getRowId: (idea) => idea.key,
  });
  return (
    <DataTable
      table={table}
      searchPlaceholder="Buscar pauta"
      scrollClassName="max-h-[480px]"
      empty={{ title: "Nenhuma ideia" }}
    />
  );
}

export function TopicResearchPanel({ projectId }: { projectId: string }) {
  const queryClient = useQueryClient();
  const [groupId, setGroupId] = useState<string | null>(null);
  const [languageCode, setLanguageCode] = useState("");
  const [locationCode, setLocationCode] = useState("");
  const [includeGsc, setIncludeGsc] = useState(true);
  const [includePaidSources, setIncludePaidSources] = useState(false);
  const [request, setRequest] = useState<GetTopicIdeasInput | null>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const planQuery = useQuery({
    queryKey: ["strategyPlan", projectId],
    queryFn: () => getStrategyPlan({ data: { projectId } }),
  });
  const groups = planQuery.data?.groups ?? [];
  const groupItems = groups.map((group) => ({
    value: group.id,
    label: group.name,
  }));

  const ideasQuery = useQuery({
    queryKey: ["topicIdeas", projectId, request],
    queryFn: () => getTopicIdeas({ data: request! }),
    enabled: request !== null,
  });

  const saveMutation = useMutation({
    mutationFn: (idea: TopicIdea) =>
      saveTopic({
        data: {
          projectId,
          keyword: idea.keyword,
          source: idea.sources[0] ?? "group",
          locationCode: request?.locationCode,
          languageCode: request?.languageCode,
        },
      }),
    onSuccess: (result) => {
      if (result.alreadySaved)
        toast.info(`"${result.keyword}" já era uma pauta.`);
      else toast.success(`Pauta "${result.keyword}" salva.`);
      void queryClient.invalidateQueries({
        queryKey: ["topicIdeas", projectId],
      });
      void queryClient.invalidateQueries({
        queryKey: ["savedKeywords", projectId],
      });
      void queryClient.invalidateQueries({
        queryKey: ["strategyPlan", projectId],
      });
    },
    onError: (error) => toast.error(getStandardErrorMessage(error)),
  });

  const runSearch = () => {
    if (!groupId) return;
    const parsedLocation = Number.parseInt(locationCode, 10);
    setSelectedKey(null);
    setRequest({
      projectId,
      groupId,
      includeGsc,
      includePaidSources,
      locationCode:
        Number.isFinite(parsedLocation) && parsedLocation > 0
          ? parsedLocation
          : undefined,
      languageCode: languageCode.trim() || undefined,
    });
  };

  const data = ideasQuery.data;
  const selected = data?.ideas.find((idea) => idea.key === selectedKey) ?? null;
  const selectedWarning = selected ? coverageWarning(selected) : null;

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex flex-wrap items-end gap-3 pt-4">
          <div className="space-y-1">
            <Label>Grupo da estratégia</Label>
            <Select
              items={groupItems}
              value={groupId}
              onValueChange={(value) => setGroupId(value ?? null)}
            >
              <SelectTrigger
                size="sm"
                className="w-64"
                aria-label="Grupo da estratégia"
              >
                <SelectValue
                  placeholder={
                    planQuery.isLoading ? "Carregando…" : "Escolha um grupo"
                  }
                />
              </SelectTrigger>
              <SelectContent>
                {groupItems.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="topic-language">Idioma</Label>
            <Input
              id="topic-language"
              className="h-8 w-24"
              placeholder="Projeto"
              value={languageCode}
              onChange={(e) => setLanguageCode(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="topic-location">Mercado (código)</Label>
            <Input
              id="topic-location"
              className="h-8 w-28"
              inputMode="numeric"
              placeholder="Projeto"
              value={locationCode}
              onChange={(e) => setLocationCode(e.target.value)}
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={includeGsc}
              onCheckedChange={(v) => setIncludeGsc(v)}
            />
            Search Console
          </label>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={includePaidSources}
              onCheckedChange={(v) => setIncludePaidSources(v)}
            />
            Sugestões e perguntas da SERP (consome créditos)
          </label>
          <Button
            size="sm"
            disabled={!groupId || ideasQuery.isFetching}
            onClick={runSearch}
          >
            <Search className="size-3.5" />
            Pesquisar pautas
          </Button>
        </CardContent>
      </Card>

      {planQuery.isError ? (
        <QueryError
          fallback="Não foi possível carregar os grupos."
          error={planQuery.error}
          onRetry={() => void planQuery.refetch()}
        />
      ) : null}
      {!planQuery.isLoading && groups.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Crie um grupo no Planejador de páginas para pesquisar pautas a partir
          dele.
        </p>
      ) : null}

      {ideasQuery.isFetching ? <Skeleton className="h-40 w-full" /> : null}
      {ideasQuery.isError ? (
        <QueryError
          fallback="Não foi possível pesquisar as pautas."
          error={ideasQuery.error}
          onRetry={() => void ideasQuery.refetch()}
        />
      ) : null}

      {data && !ideasQuery.isFetching ? (
        <>
          {data.limitations.length > 0 ? (
            <ul className="space-y-1 text-xs text-muted-foreground">
              {data.limitations.map((item) => (
                <li key={item}>• {item}</li>
              ))}
            </ul>
          ) : null}

          <Card>
            <CardContent className="space-y-3 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm">
                  {data.ideas.length} ideias para{" "}
                  <strong>{data.groupName}</strong> · {data.languageCode} /{" "}
                  {data.locationCode}
                </p>
                <Button
                  size="sm"
                  disabled={!selected || saveMutation.isPending}
                  onClick={() => selected && saveMutation.mutate(selected)}
                >
                  <BookmarkPlus className="size-3.5" />
                  Salvar pauta
                </Button>
              </div>
              {selectedWarning ? (
                <p className="flex items-center gap-2 text-sm text-amber-600">
                  <AlertTriangle className="size-4" />
                  {selectedWarning}
                </p>
              ) : null}
              <TopicIdeasTable
                ideas={data.ideas}
                selectedKey={selectedKey}
                onSelect={setSelectedKey}
              />
            </CardContent>
          </Card>

          {data.savedTopics.length > 0 ? (
            <Card>
              <CardContent className="space-y-2 pt-4">
                <p className="text-sm font-medium">
                  Pautas salvas ({data.savedTopics.length})
                </p>
                <ul className="space-y-1 text-sm">
                  {data.savedTopics.map((topic) => (
                    <li key={topic.savedKeywordId}>
                      {topic.keyword}
                      <span className="ml-2 text-xs text-muted-foreground">
                        {topic.source
                          ? TOPIC_SOURCE_LABELS[topic.source]
                          : "Fonte não informada"}
                      </span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
