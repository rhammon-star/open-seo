import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { getAiVisibilityResults } from "@/serverFunctions/ai-visibility";
import type {
  AiBrandSummary,
  AiEngine,
  AiTrackerState,
} from "@/shared/ai-visibility";
import { SkeletonTableRows } from "@/client/components/SkeletonPresets";
import { DataTableToolbar } from "@/client/components/table/DataTableToolbar";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import { EngineFilter } from "./EngineFilter";
import type { ColumnDef } from "@tanstack/react-table";
import { DataTable, useDataTable } from "@/client/components/table/DataTable";
import { DomainFavicon } from "./DomainFavicon";
import { SuggestedCompetitors } from "./SuggestedCompetitors";
import { AiQueryError, aiVisibilityKey } from "./shared";

export function CompetitorsTab({
  projectId,
  state,
  runId,
  collecting,
}: {
  projectId: string;
  state: AiTrackerState;
  runId: string | undefined;
  collecting: boolean;
}) {
  const [selectedEngines, setSelectedEngines] = useState<AiEngine[] | null>(
    null,
  );
  const engines = selectedEngines ?? state.engines;
  const query = useQuery({
    queryKey: [
      ...aiVisibilityKey(projectId),
      "results",
      "competitors",
      runId,
      engines,
    ],
    queryFn: () =>
      getAiVisibilityResults({
        data: { projectId, runId, engines, limit: 1 },
      }),
    enabled: Boolean(runId),
  });
  const rows = runId
    ? (query.data?.summaries ?? []).map((summary) => ({ ...summary, summary }))
    : state.brands
        .filter((brand) => !brand.own)
        .map((brand) => ({ ...brand, summary: null }));
  return (
    <>
      <DataTableToolbar
        actions={
          <Button
            size="sm"
            variant="outline"
            nativeButton={false}
            render={<Link to="/p/$projectId/context" params={{ projectId }} />}
          >
            Gerenciar concorrentes
          </Button>
        }
      >
        {runId && state.engines.length > 1 && (
          <EngineFilter
            label="Filtrar mecanismo"
            engines={state.engines}
            value={engines}
            onChange={setSelectedEngines}
          />
        )}
      </DataTableToolbar>
      {runId && query.isPending ? (
        <SkeletonTableRows rows={4} columns={4} className="p-4" />
      ) : query.isError ? (
        <AiQueryError error={query.error} />
      ) : runId && !rows.length ? (
        <p className="p-10 text-center text-sm text-muted-foreground">
          {collecting
            ? "Coletando respostas. As marcas aparecem aqui conforme as respostas chegam."
            : "Nenhuma resposta corresponde a estes filtros."}
        </p>
      ) : (
        <CompetitorsTable rows={rows} />
      )}
      {!runId && (
        <p className="border-t border-border p-4 text-sm text-muted-foreground">
          Execute o{" "}
          <Link
            to="/p/$projectId/ai-visibility"
            params={{ projectId }}
            className="text-foreground underline underline-offset-4"
          >
            monitoramento de prompts
          </Link>{" "}
          para ver com que frequência as respostas de IA mencionam e citam seus
          concorrentes.
        </p>
      )}
      {runId && (
        <SuggestedCompetitors
          projectId={projectId}
          state={state}
          runId={runId}
        />
      )}
    </>
  );
}

type CompetitorRow = {
  name: string;
  domain: string;
  own: boolean;
  summary: AiBrandSummary | null;
};

const ratio = (count: number, total: number) =>
  total ? (count / total) * 100 : null;

const competitorColumns: ColumnDef<CompetitorRow>[] = [
  {
    accessorKey: "name",
    header: "Marca",
    cell: ({ row: { original: brand } }) => (
      <span className="flex items-center gap-2">
        <DomainFavicon domain={brand.domain} />
        {brand.name}
        {brand.own && (
          <Badge variant="secondary" className="ml-2">
            Você
          </Badge>
        )}
      </span>
    ),
  },
  {
    id: "mentions",
    header: "Mencionada em",
    accessorFn: ({ summary }) =>
      summary && ratio(summary.mentions, summary.answers),
    meta: { filter: { kind: "number" } },
    cell: ({ row: { original: brand } }) =>
      brand.summary
        ? share(brand.summary.mentions, brand.summary.answers)
        : "—",
  },
  {
    id: "citations",
    header: "Citada em",
    accessorFn: ({ summary }) =>
      summary && ratio(summary.citations, summary.answers),
    meta: { filter: { kind: "number" } },
    cell: ({ row: { original: brand } }) =>
      brand.summary
        ? share(brand.summary.citations, brand.summary.answers)
        : "—",
  },
  {
    id: "position",
    header: "Posição média",
    accessorFn: ({ summary }) =>
      summary?.positionCount
        ? summary.positionTotal / summary.positionCount
        : null,
    meta: { filter: { kind: "number" } },
    cell: ({ getValue }) => {
      const position = getValue<number | null>();
      return position === null ? "—" : position.toFixed(1);
    },
  },
];

function CompetitorsTable({ rows }: { rows: CompetitorRow[] }) {
  const table = useDataTable({
    data: rows,
    columns: competitorColumns,
    withSorting: true,
    withFilters: true,
    getRowId: (row) => row.domain,
  });
  return (
    <DataTable
      table={table}
      searchPlaceholder="Buscar marca"
      empty={{
        title: "Nenhum concorrente salvo ainda",
        description: "Use Gerenciar concorrentes para adicioná-los.",
      }}
    />
  );
}

function share(count: number, total: number) {
  return total
    ? `${count} / ${total} (${Math.round((count / total) * 100)}%)`
    : "Sem respostas";
}
