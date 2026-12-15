import { useQuery } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Link } from "@tanstack/react-router";
import { Info } from "lucide-react";
import { CardShell } from "@/client/components/CardShell";
import { QueryState } from "@/client/components/QueryState";
import { SafeExternalLink } from "@/client/components/SafeExternalLink";
import { SkeletonTableRows } from "@/client/components/SkeletonPresets";
import { DataTable, useDataTable } from "@/client/components/table/DataTable";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Badge } from "@/client/components/ui/badge";
import { getTop10WeeklyActions } from "@/serverFunctions/top10Actions";
import type {
  Top10Action,
  Top10ActionSource,
  Top10Move,
  Top10Weekly,
} from "@/types/schemas/top10Actions";

const SOURCE_LABELS: Record<Top10ActionSource, string> = {
  gsc: "Search Console",
  rank_tracker: "Rank Tracker",
  ai: "IA",
};
const fmtDate = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("pt-BR");

/** Weekly suggestions to reach the Top 10 and earn AI citations. */
export function Top10ActionsPage({ projectId }: { projectId: string }) {
  const query = useQuery({
    queryKey: ["top10WeeklyActions", projectId],
    queryFn: () => getTop10WeeklyActions({ data: { projectId } }),
    staleTime: 10 * 60_000,
    retry: false,
  });
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 p-4 md:p-6">
      <div>
        <h1 className="text-xl font-semibold">Ações da semana</h1>
        <p className="text-sm text-muted-foreground">
          Até cinco ações por página para levar termos das posições 11–20 ao Top
          10 e conquistar citações nas IAs, no Brasil em português. Usa só dados
          já coletados; nada é publicado ou aplicado automaticamente.
        </p>
      </div>
      <QueryState
        query={query}
        loading={<SkeletonTableRows rows={6} columns={5} />}
        errorFallback="Não foi possível montar as ações da semana"
      >
        {(weekly) => <WeeklyBody projectId={projectId} weekly={weekly} />}
      </QueryState>
    </div>
  );
}

function WeeklyBody({
  projectId,
  weekly,
}: {
  projectId: string;
  weekly: Top10Weekly;
}) {
  return (
    <>
      {weekly.notes.length > 0 && (
        <Alert variant="info">
          <Info />
          <AlertDescription className="text-foreground">
            <ul className="list-disc space-y-0.5 pl-4 text-xs">
              {weekly.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}
      <CardShell title="Ações por página">
        {weekly.groups.length ? (
          <ActionsTable
            projectId={projectId}
            actions={weekly.groups.flatMap((group) =>
              group.actions.map((action) => ({
                ...action,
                pageUrl: group.url,
              })),
            )}
          />
        ) : (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Nenhum termo nas posições 11–20 nem lacuna de citação com os dados
            disponíveis.
          </p>
        )}
      </CardShell>
      <div className="grid gap-5 lg:grid-cols-2">
        <MovesCard title="Entraram no Top 10" moves={weekly.gains} />
        <MovesCard title="Saíram do Top 10" moves={weekly.losses} />
      </div>
      <CardShell title="Fontes citadas pelas IAs no lugar do seu site">
        {weekly.citedSources.length ? (
          <ul className="space-y-1 text-sm">
            {weekly.citedSources.map((source) => (
              <li key={source.url}>
                <SafeExternalLink
                  url={source.url}
                  label={source.url}
                  className="break-all text-primary hover:underline"
                />{" "}
                <span className="text-xs text-muted-foreground">
                  {source.brand} · {source.answers}{" "}
                  {source.answers === 1 ? "resposta" : "respostas"}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            Nenhuma fonte de concorrente citada nas respostas salvas.
          </p>
        )}
      </CardShell>
    </>
  );
}

type ActionRow = Top10Action & { pageUrl: string | null };

const NEW_PAGE_LABEL = "Sem página própria (criar conteúdo)";
const kindLabel = (action: Top10Action) =>
  action.kind === "reach_top10"
    ? "Levar ao Top 10"
    : "Conquistar citação em IA";

function ActionsTable({
  projectId,
  actions,
}: {
  projectId: string;
  actions: ActionRow[];
}) {
  const columns: ColumnDef<ActionRow>[] = [
    {
      id: "page",
      header: "Página",
      accessorFn: (action) => action.pageUrl ?? NEW_PAGE_LABEL,
      meta: {
        cellClassName: "max-w-56 break-all text-xs",
        filter: { kind: "text" },
      },
      cell: ({ row }) =>
        row.original.pageUrl ? (
          <SafeExternalLink
            url={row.original.pageUrl}
            label={row.original.pageUrl}
            className="text-primary hover:underline"
          />
        ) : (
          NEW_PAGE_LABEL
        ),
    },
    {
      accessorKey: "priority",
      header: "Prioridade",
      meta: { cellClassName: "tabular-nums", filter: { kind: "number" } },
    },
    {
      id: "kind",
      header: "Ação",
      accessorFn: kindLabel,
      meta: {
        cellClassName: "whitespace-nowrap text-xs",
        filter: { kind: "select" },
      },
      cell: ({ row }) => (
        <>
          {kindLabel(row.original)}
          <div className="mt-1 flex flex-wrap gap-1">
            {row.original.sources.map((source) => (
              <Badge key={source} variant="secondary" size="sm">
                {SOURCE_LABELS[source]}
              </Badge>
            ))}
            {row.original.commercial && (
              <Badge variant="info" size="sm">
                Comercial
              </Badge>
            )}
          </div>
        </>
      ),
    },
    {
      id: "term",
      header: "Consulta ou prompt",
      accessorFn: (action) => action.prompt?.text ?? action.query,
      meta: {
        cellClassName: "max-w-xs whitespace-normal text-sm",
        filter: { kind: "text" },
      },
      cell: ({ row }) => {
        const action = row.original;
        return action.prompt ? (
          <Link
            to="/p/$projectId/ai-visibility/prompts/$promptId"
            params={{ projectId, promptId: action.prompt.id }}
            className="hover:underline"
            data-ph-mask
          >
            {action.prompt.text}
          </Link>
        ) : (
          action.query
        );
      },
    },
    {
      id: "evidence",
      header: "Evidência",
      accessorFn: (action) => action.evidence.join(" "),
      meta: {
        cellClassName:
          "max-w-sm whitespace-normal text-xs text-muted-foreground",
        filter: { kind: "text" },
      },
      cell: ({ row }) =>
        row.original.evidence.map((line) => <p key={line}>{line}</p>),
    },
    {
      id: "measure",
      header: "Medição",
      accessorFn: (action) => action.measure.metric,
      meta: {
        cellClassName: "whitespace-nowrap text-xs",
        filter: { kind: "text" },
      },
      cell: ({ row }) => (
        <>
          {row.original.measure.metric}
          <p className="text-muted-foreground">
            em {fmtDate(row.original.measure.at28)} e{" "}
            {fmtDate(row.original.measure.at56)}
          </p>
        </>
      ),
    },
  ];
  const table = useDataTable({
    data: actions,
    columns,
    getRowId: (action) => `${action.pageUrl ?? ""}:${action.key}`,
    withSorting: true,
    withFilters: true,
  });
  return (
    <DataTable
      table={table}
      searchPlaceholder="Buscar ações"
      empty={{ title: "Nenhuma ação" }}
    />
  );
}

function MovesCard({ title, moves }: { title: string; moves: Top10Move[] }) {
  return (
    <CardShell title={title}>
      {moves.length ? (
        <ul className="space-y-1 text-sm">
          {moves.map((move) => (
            <li key={`${move.source}:${move.query}:${move.url ?? ""}`}>
              {move.query}{" "}
              <span className="text-xs tabular-nums text-muted-foreground">
                {move.before ?? "fora"} → {move.after ?? "fora"} ·{" "}
                {SOURCE_LABELS[move.source]}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Nenhuma mudança.</p>
      )}
    </CardShell>
  );
}
