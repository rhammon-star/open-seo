import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowRight, ChevronDown, ChevronRight } from "lucide-react";
import { SafeExternalLink } from "@/client/components/SafeExternalLink";
import { SegmentedToggle } from "@/client/components/SegmentedToggle";
import { SkeletonTableRows } from "@/client/components/SkeletonPresets";
import { DataTableToolbar } from "@/client/components/table/DataTableToolbar";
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
import { getAiVisibilitySources } from "@/serverFunctions/ai-visibility";
import {
  type AiEngine,
  type AiPrompt,
  type AiSourceRow,
  type AiTrackerState,
} from "@/shared/ai-visibility";
import { EngineLabel } from "./EngineLabel";
import { EngineFilter } from "./EngineFilter";
import { aiEngineLabelPt, AiQueryError, aiVisibilityKey } from "./shared";

export function CitationsTab({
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
  const [groupBy, setGroupBy] = useState<"url" | "domain">("url");
  const [ownership, setOwnership] = useState<
    "all" | "own" | "competitor" | "other"
  >("all");
  const [selectedEngines, setSelectedEngines] = useState<AiEngine[] | null>(
    null,
  );
  const [cursor, setCursor] = useState<string | undefined>();
  const engines = selectedEngines ?? state.engines;
  const query = useQuery({
    queryKey: [
      ...aiVisibilityKey(projectId),
      "sources",
      runId,
      groupBy,
      ownership,
      engines,
      cursor,
    ],
    queryFn: () =>
      getAiVisibilitySources({
        data: {
          projectId,
          runId,
          groupBy,
          branded: "all",
          ownership,
          engines,
          cursor,
        },
      }),
    enabled: Boolean(runId),
  });
  const reset = () => setCursor(undefined);
  return (
    <>
      {runId && (
        <DataTableToolbar>
          <SegmentedToggle
            showLabels
            items={[
              { value: "url", label: "Páginas", icon: null },
              { value: "domain", label: "Domínios", icon: null },
            ]}
            value={groupBy}
            onChange={(value) => {
              setGroupBy(value);
              reset();
            }}
          />
          <Select
            items={OWNERSHIP_ITEMS}
            value={ownership}
            onValueChange={(value) => {
              const item = OWNERSHIP_ITEMS.find(
                (option) => option.value === value,
              );
              if (item) setOwnership(item.value);
              reset();
            }}
          >
            <SelectTrigger size="sm" aria-label="Filtrar titularidade da fonte">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {OWNERSHIP_ITEMS.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {state.engines.length > 1 && (
            <EngineFilter
              label="Filtrar fontes por mecanismo"
              engines={state.engines}
              value={engines}
              onChange={(next) => {
                setSelectedEngines(next);
                reset();
              }}
            />
          )}
        </DataTableToolbar>
      )}
      {!runId ? (
        <p className="p-10 text-center text-sm text-muted-foreground">
          Execute o{" "}
          <Link
            to="/p/$projectId/ai-visibility"
            params={{ projectId }}
            className="text-foreground underline underline-offset-4"
          >
            monitoramento de prompts
          </Link>{" "}
          para ver quais páginas as respostas de IA citam.
        </p>
      ) : query.isPending ? (
        <SkeletonTableRows rows={6} columns={5} className="p-4" />
      ) : query.isError ? (
        <AiQueryError
          error={query.error}
          retry={() => {
            void query.refetch();
          }}
        />
      ) : !query.data.rows.length ? (
        <p className="p-10 text-center text-sm text-muted-foreground">
          {collecting
            ? "Coletando respostas. As páginas citadas aparecem aqui conforme as respostas chegam."
            : "Nenhuma citação corresponde a estes filtros."}
        </p>
      ) : (
        <SourcesTable
          projectId={projectId}
          prompts={state.prompts}
          rows={query.data.rows}
          groupBy={groupBy}
          engines={state.engines}
        />
      )}
      {(cursor || query.data?.nextCursor) && (
        <div className="flex justify-end gap-2 border-t p-3 border-border">
          <Button
            variant="ghost"
            size="sm"
            disabled={!cursor}
            onClick={() => setCursor(undefined)}
          >
            Primeira página
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={!query.data?.nextCursor}
            onClick={() => setCursor(query.data?.nextCursor ?? undefined)}
          >
            Próxima página <ArrowRight />
          </Button>
        </div>
      )}
    </>
  );
}

const OWNERSHIP_ITEMS = [
  { value: "all", label: "Todos os domínios" },
  { value: "own", label: "Seus domínios" },
  { value: "competitor", label: "Domínios de concorrentes" },
  { value: "other", label: "Domínios de terceiros" },
] as const;

const OWNERSHIP_LABELS = {
  own: "Seu domínio",
  competitor: "Concorrente",
  other: "Terceiros",
} as const;

function SourcesTable({
  projectId,
  prompts,
  rows,
  groupBy,
  engines,
}: {
  projectId: string;
  prompts: AiPrompt[];
  rows: AiSourceRow[];
  groupBy: "url" | "domain";
  engines: AiEngine[];
}) {
  const columns = useMemo<ColumnDef<AiSourceRow>[]>(
    () => [
      {
        id: "page",
        header: groupBy === "domain" ? "Domínio" : "Página citada",
        accessorFn: (row) => row.title || row.url || row.domain,
        meta: { cellClassName: "min-w-60 max-w-lg whitespace-normal" },
        cell: ({ row: { original: row } }) => (
          <>
            <SafeExternalLink
              url={row.url || `https://${row.domain}`}
              label={row.title || row.url || row.domain}
              className="flex items-start gap-1.5 break-all text-sm text-primary hover:underline"
            />
            <p className="mt-1 text-xs text-muted-foreground">{row.domain}</p>
          </>
        ),
      },
      {
        id: "ownership",
        header: "Titularidade",
        accessorFn: (row) => row.ownership,
        meta: {
          cellClassName: "whitespace-nowrap text-xs",
          filter: {
            kind: "select",
            options: Object.entries(OWNERSHIP_LABELS).map(([value, label]) => ({
              value,
              label,
            })),
          },
        },
        cell: ({ row }) => OWNERSHIP_LABELS[row.original.ownership],
      },
      {
        accessorKey: "answerCount",
        header: "Respostas",
        meta: { filter: { kind: "number" } },
      },
      {
        accessorKey: "promptCount",
        header: "Prompts",
        meta: { filter: { kind: "number" } },
      },
      {
        id: "engines",
        header: "Mecanismos",
        accessorFn: (row) =>
          row.engines.reduce((total, item) => total + item.answerCount, 0),
        meta: { filter: { kind: "number" } },
        cell: ({ row: { original: row } }) => (
          <div className="flex flex-wrap items-center gap-3">
            {engines.map((tracked) => {
              const count = row.engines.find(
                (item) => item.engine === tracked,
              )?.answerCount;
              return (
                <span
                  key={tracked}
                  title={aiEngineLabelPt(tracked)}
                  className={`flex items-center gap-1 text-xs tabular-nums ${count ? "" : "text-muted-foreground/60"}`}
                >
                  <EngineLabel engine={tracked} />
                  {count ?? "–"}
                </span>
              );
            })}
          </div>
        ),
      },
      {
        id: "expand",
        enableSorting: false,
        enableColumnFilter: false,
        meta: { headerClassName: "w-10" },
        header: () => <span className="sr-only">Detalhes</span>,
        cell: ({ row }) => (
          // The click bubbles to the row, which does the toggling.
          <Button
            variant="ghost"
            size="icon-sm"
            aria-expanded={row.getIsExpanded()}
            aria-label={`Mostrar prompts que citaram ${row.original.title || row.original.url || row.original.domain}`}
          >
            {row.getIsExpanded() ? <ChevronDown /> : <ChevronRight />}
          </Button>
        ),
      },
    ],
    [groupBy, engines],
  );
  const table = useDataTable({
    data: rows,
    columns,
    withSorting: true,
    withFilters: true,
    withExpanded: true,
    getRowId: (row) => row.key,
  });
  return (
    <DataTable
      table={table}
      searchPlaceholder="Buscar página ou domínio"
      empty={{ title: "Nenhuma citação" }}
      onRowClick={(row, event) => {
        // Opening the cited page should not also toggle the row.
        if (!(event.target instanceof Element && event.target.closest("a")))
          row.toggleExpanded();
      }}
      renderExpandedRow={(row) => (
        <div className="-mx-2 -my-2">
          {prompts
            .filter((prompt) => row.original.promptIds.includes(prompt.id))
            .map((prompt) => (
              <Link
                key={prompt.id}
                to="/p/$projectId/ai-visibility/prompts/$promptId"
                params={{ projectId, promptId: prompt.id }}
                className="block py-1.5 pr-4 pl-8 text-sm whitespace-pre-wrap"
                data-ph-mask
              >
                {prompt.text}
              </Link>
            ))}
        </div>
      )}
    />
  );
}
