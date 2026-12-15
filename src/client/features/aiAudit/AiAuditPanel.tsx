import type { ColumnDef } from "@tanstack/react-table";
import { DataTable, useDataTable } from "@/client/components/table/DataTable";
import { useQuery } from "@tanstack/react-query";
import { QueryState } from "@/client/components/QueryState";
import { Badge } from "@/client/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/client/components/ui/card";
import { getAiAudit } from "@/serverFunctions/aiAudit";
import type { AiAuditVerdict } from "@/shared/aiAudit";

const VERDICT_LABEL: Record<AiAuditVerdict, string> = {
  permitido: "Permitido",
  bloqueio_intencional: "Bloqueio intencional",
  falha: "Falha",
  sem_evidencia: "Sem evidência",
};

const VERDICT_VARIANT = {
  permitido: "secondary",
  bloqueio_intencional: "outline",
  falha: "destructive",
  sem_evidencia: "outline",
} as const;

const VERDICT_ORDER: AiAuditVerdict[] = [
  "falha",
  "sem_evidencia",
  "bloqueio_intencional",
  "permitido",
];

type Finding = Awaited<ReturnType<typeof getAiAudit>>["findings"][number];

const columns: ColumnDef<Finding>[] = [
  {
    id: "verdict",
    header: "Situação",
    accessorFn: (f) => VERDICT_LABEL[f.verdict],
    // Worst first, as the list was before sorting: failures lead.
    sortingFn: (a, b) =>
      VERDICT_ORDER.indexOf(a.original.verdict) -
      VERDICT_ORDER.indexOf(b.original.verdict),
    meta: { filter: { kind: "select" } },
    cell: ({ row: { original: f } }) => (
      <Badge variant={VERDICT_VARIANT[f.verdict]}>
        {VERDICT_LABEL[f.verdict]}
      </Badge>
    ),
  },
  {
    accessorKey: "agent",
    header: "Agente",
    meta: { filter: { kind: "select" } },
  },
  { accessorKey: "url", header: "URL", meta: { cellClassName: "break-all" } },
  {
    accessorKey: "rule",
    header: "Regra",
    meta: { cellClassName: "font-mono text-xs" },
  },
  { accessorKey: "recommendation", header: "Recomendação" },
];

function FindingsTable({ findings }: { findings: Finding[] }) {
  const table = useDataTable({
    data: findings,
    columns,
    withSorting: true,
    withFilters: true,
    initialState: { sorting: [{ id: "verdict", desc: false }] },
  });
  return (
    <DataTable
      table={table}
      searchPlaceholder="Buscar URL ou regra"
      empty={{ title: "Nenhum achado" }}
    />
  );
}

export function AiAuditPanel({
  projectId,
  auditId,
}: {
  projectId: string;
  auditId: string;
}) {
  const query = useQuery({
    queryKey: ["ai-audit", projectId, auditId],
    queryFn: () => getAiAudit({ data: { projectId, auditId } }),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-medium">
          Acesso técnico de mecanismos de IA
        </CardTitle>
        <CardDescription>
          Verifica se rastreadores de IA conseguem acessar e ler as páginas
          (robots.txt, status HTTP, indexabilidade, canonical, conteúdo e dados
          estruturados). Acesso liberado não garante citação, e bloqueios
          declarados devem ser respeitados.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <QueryState
          query={query}
          errorFallback="Falha ao carregar a auditoria de acesso de IA"
        >
          {(data) => <FindingsTable findings={data.findings} />}
        </QueryState>
      </CardContent>
    </Card>
  );
}
