import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Info } from "lucide-react";
import { CardShell } from "@/client/components/CardShell";
import { QueryState } from "@/client/components/QueryState";
import { SafeExternalLink } from "@/client/components/SafeExternalLink";
import { SkeletonTableRows } from "@/client/components/SkeletonPresets";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Badge } from "@/client/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/client/components/ui/table";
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
          <div className="flex flex-col gap-5">
            {weekly.groups.map((group) => (
              <section key={group.url ?? "new"} className="flex flex-col gap-2">
                <h2 className="break-all text-sm font-medium">
                  {group.url ? (
                    <SafeExternalLink
                      url={group.url}
                      label={group.url}
                      className="text-primary hover:underline"
                    />
                  ) : (
                    "Sem página própria (criar conteúdo)"
                  )}
                </h2>
                <ActionsTable projectId={projectId} actions={group.actions} />
              </section>
            ))}
          </div>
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

function ActionsTable({
  projectId,
  actions,
}: {
  projectId: string;
  actions: Top10Action[];
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Prioridade</TableHead>
          <TableHead>Ação</TableHead>
          <TableHead>Consulta ou prompt</TableHead>
          <TableHead>Evidência</TableHead>
          <TableHead>Medição</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {actions.map((action) => (
          <TableRow key={action.key} className="align-top">
            <TableCell className="tabular-nums">{action.priority}</TableCell>
            <TableCell className="whitespace-nowrap text-xs">
              {action.kind === "reach_top10"
                ? "Levar ao Top 10"
                : "Conquistar citação em IA"}
              <div className="mt-1 flex flex-wrap gap-1">
                {action.sources.map((source) => (
                  <Badge key={source} variant="secondary" size="sm">
                    {SOURCE_LABELS[source]}
                  </Badge>
                ))}
                {action.commercial && (
                  <Badge variant="info" size="sm">
                    Comercial
                  </Badge>
                )}
              </div>
            </TableCell>
            <TableCell className="max-w-xs whitespace-normal text-sm">
              {action.prompt ? (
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
              )}
            </TableCell>
            <TableCell className="max-w-sm whitespace-normal text-xs text-muted-foreground">
              {action.evidence.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </TableCell>
            <TableCell className="whitespace-nowrap text-xs">
              {action.measure.metric}
              <p className="text-muted-foreground">
                em {fmtDate(action.measure.at28)} e{" "}
                {fmtDate(action.measure.at56)}
              </p>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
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
