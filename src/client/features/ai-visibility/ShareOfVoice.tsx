import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { Button } from "@/client/components/ui/button";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { generateAiVisibilityReport } from "@/serverFunctions/ai-visibility";
import { Download, Info } from "lucide-react";
import { downloadFile } from "@/client/lib/download";
import { buildAiShareCsv } from "./aiVisibilityCsv";
import { SegmentedToggle } from "@/client/components/SegmentedToggle";
import { Skeleton } from "@/client/components/ui/skeleton";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import type { ColumnDef } from "@tanstack/react-table";
import { DataTable, useDataTable } from "@/client/components/table/DataTable";
import type { AiShare, AiShareGroup } from "@/shared/ai-visibility";
import {
  AiQueryError,
  aiEngineLabelPt,
  aiShareQueryOptions,
  DEFAULT_AI_TREND_DAYS,
  type AiShareGroupBy,
} from "./shared";

const periods = [
  { value: "7", icon: null, label: "7d" },
  { value: "28", icon: null, label: "28d" },
  { value: "90", icon: null, label: "90d" },
];
const dimensions = [
  { value: "engine", icon: null, label: "Mecanismo" },
  { value: "topic", icon: null, label: "Tema" },
  { value: "market", icon: null, label: "Mercado" },
];

const pct = (value: number | null) =>
  value === null ? "—" : `${value.toFixed(1)}%`;

function groupLabel(group: AiShareGroup) {
  return group.engine ? aiEngineLabelPt(group.engine) : group.label;
}

/** Presence and relative share of tracked brands in answered collections. */
export function ShareOfVoice({ projectId }: { projectId: string }) {
  const [days, setDays] = useState(DEFAULT_AI_TREND_DAYS);
  const [groupBy, setGroupBy] = useState<AiShareGroupBy>("engine");
  const query = useQuery(aiShareQueryOptions(projectId, days, groupBy));
  const share = query.data;
  const navigate = useNavigate();
  const report = useMutation({
    mutationFn: () => generateAiVisibilityReport({ data: { projectId, days } }),
    onSuccess: (result) => {
      if (!result.ok) return toast.error(result.message);
      toast.success(
        result.created ? "Relatório gerado" : "Relatório de hoje atualizado",
        {
          action: {
            label: "Abrir",
            onClick: () =>
              void navigate({
                to: "/p/$projectId/reports/$reportId",
                params: { projectId, reportId: result.reportId },
              }),
          },
        },
      );
    },
    onError: (error) => toast.error(getStandardErrorMessage(error)),
  });
  return (
    <div className="px-4 pb-6">
      <section className="space-y-3 rounded-lg border border-border p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-medium">Participação nas respostas</h2>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={!share || share.total.answers === 0}
              onClick={() =>
                share &&
                downloadFile(
                  buildAiShareCsv(share),
                  `participacao-ia-${share.groupBy}-${share.days}d-${share.end}.csv`,
                  "text/csv",
                )
              }
            >
              <Download />
              Exportar CSV
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={report.isPending}
              title="Usa só respostas já salvas, sem nova consulta aos mecanismos"
              onClick={() => report.mutate()}
            >
              Gerar relatório
            </Button>
            <SegmentedToggle
              showLabels
              items={dimensions}
              value={groupBy}
              onChange={(next) =>
                setGroupBy(
                  next === "topic"
                    ? "topic"
                    : next === "market"
                      ? "market"
                      : "engine",
                )
              }
            />
            <SegmentedToggle
              showLabels
              items={periods}
              value={String(days)}
              onChange={(next) =>
                setDays(next === "90" ? 90 : next === "28" ? 28 : 7)
              }
            />
          </div>
        </div>
        {query.isError && (
          <AiQueryError
            error={query.error}
            retry={() => {
              void query.refetch();
            }}
          />
        )}
        {query.isPending && <Skeleton className="h-[160px] w-full" />}
        {share && <ShareBody share={share} />}
        <Alert variant="info">
          <Info />
          <AlertDescription>
            Participação compara só as marcas monitoradas em respostas de IA
            concluídas, em prompts sem a marca. Cada marca conta uma vez por
            resposta; coletas com falha ou sem resposta ficam fora das taxas.
            Não é participação de mercado nem vendas.
          </AlertDescription>
        </Alert>
      </section>
    </div>
  );
}

type ShareRun = AiShare["runs"][number];
type ShareBrand = AiShareGroup["brands"][number];

const runColumns: ColumnDef<ShareRun>[] = [
  {
    id: "createdAt",
    header: "Execução",
    accessorFn: (run) => new Date(run.createdAt).getTime(),
    cell: ({ row }) =>
      new Date(row.original.createdAt).toLocaleDateString("pt-BR"),
    enableColumnFilter: false,
  },
  {
    accessorKey: "answers",
    header: "Respostas",
    meta: { cellClassName: "tabular-nums", filter: { kind: "number" } },
    cell: ({ row: { original: run } }) => (
      <>
        {run.answers}
        {run.failed > 0 && ` (+${run.failed} falhas)`}
      </>
    ),
  },
  {
    accessorKey: "presenceRate",
    header: "Presença",
    meta: { cellClassName: "tabular-nums", filter: { kind: "number" } },
    cell: ({ row }) => pct(row.original.presenceRate),
  },
  {
    accessorKey: "mentionShare",
    header: "Participação em menções",
    meta: { cellClassName: "tabular-nums", filter: { kind: "number" } },
    cell: ({ row }) => pct(row.original.mentionShare),
  },
];

function ShareBody({ share }: { share: AiShare }) {
  const points = share.runs.filter((run) => run.answers > 0);
  const runsTable = useDataTable({
    data: points,
    columns: runColumns,
    withSorting: true,
    withFilters: true,
    getRowId: (run) => run.runId,
  });
  if (!share.total.answers && !share.total.failed)
    return (
      <p className="text-sm text-muted-foreground">
        Não há execuções concluídas nos últimos {share.days} dias.
      </p>
    );
  return (
    <div className="space-y-4">
      <GroupTable group={share.total} title="Todos" />
      {share.groups.length > 1 &&
        share.groups.map((group) => (
          <GroupTable key={group.key} group={group} title={groupLabel(group)} />
        ))}
      {points.length > 1 && (
        <div className="space-y-1">
          <h3 className="text-xs font-medium text-muted-foreground">
            Tendência da sua marca por execução
          </h3>
          <DataTable table={runsTable} empty={{ title: "Sem execuções" }} />
        </div>
      )}
    </div>
  );
}

function GroupTable({ group, title }: { group: AiShareGroup; title: string }) {
  const columns = useMemo<ColumnDef<ShareBrand>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Marca",
        meta: {
          cellClassName: (row) =>
            row.original.own ? "font-medium" : undefined,
        },
        cell: ({ row: { original: brand } }) => (
          <>
            {brand.name}
            {brand.own && " (você)"}
          </>
        ),
      },
      {
        accessorKey: "mentions",
        header: "Menções",
        meta: { cellClassName: "tabular-nums", filter: { kind: "number" } },
        cell: ({ row }) => `${row.original.mentions}/${group.answers}`,
      },
      {
        accessorKey: "presenceRate",
        header: "Presença",
        meta: { cellClassName: "tabular-nums", filter: { kind: "number" } },
        cell: ({ row }) => pct(row.original.presenceRate),
      },
      {
        accessorKey: "mentionShare",
        header: "Participação em menções",
        meta: { cellClassName: "tabular-nums", filter: { kind: "number" } },
        cell: ({ row }) => pct(row.original.mentionShare),
      },
      {
        accessorKey: "citations",
        header: "Citações",
        meta: { cellClassName: "tabular-nums", filter: { kind: "number" } },
        cell: ({ row }) => `${row.original.citations}/${group.answers}`,
      },
      {
        accessorKey: "citationShare",
        header: "Participação em citações",
        meta: { cellClassName: "tabular-nums", filter: { kind: "number" } },
        cell: ({ row }) => pct(row.original.citationShare),
      },
    ],
    [group.answers],
  );
  const table = useDataTable({
    data: group.brands,
    columns,
    withSorting: true,
    withFilters: true,
    getRowId: (brand) => brand.domain,
  });
  return (
    <div className="space-y-1">
      <h3 className="text-xs font-medium">
        {title}{" "}
        <span className="font-normal text-muted-foreground">
          · {group.answers} respostas concluídas
          {group.noAnswer > 0 && `, ${group.noAnswer} sem resposta`}
          {group.failed > 0 && `, ${group.failed} falhas excluídas`} ·{" "}
          {group.totalMentions} menções e {group.totalCitations} citações entre
          as marcas
        </span>
      </h3>
      <DataTable
        table={table}
        searchPlaceholder="Buscar marca"
        empty={{ title: "Sem marcas" }}
      />
    </div>
  );
}
