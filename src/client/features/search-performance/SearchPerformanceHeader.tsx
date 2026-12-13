import { Link } from "@tanstack/react-router";

export function SearchPerformanceHeader({
  projectId,
  connected,
}: {
  projectId: string;
  connected: boolean;
}) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <h1 className="text-2xl font-semibold">Desempenho de busca</h1>
        <p className="text-sm text-muted-foreground">
          Veja os cliques, impressões, CTR, posição e conflitos entre URLs
          (canibalização) do seu site.
        </p>
      </div>
      {connected ? (
        <Link
          to="/p/$projectId/settings/integrations"
          params={{ projectId }}
          className="shrink-0 self-start text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline sm:mt-1"
        >
          Alterar propriedade
        </Link>
      ) : null}
    </div>
  );
}
