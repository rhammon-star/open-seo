import { sort } from "remeda";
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
          {(data) => {
            const findings = sort(
              data.findings,
              (a, b) =>
                VERDICT_ORDER.indexOf(a.verdict) -
                VERDICT_ORDER.indexOf(b.verdict),
            );
            return (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-muted-foreground">
                    <tr>
                      <th className="py-2 pr-3 font-medium">Situação</th>
                      <th className="py-2 pr-3 font-medium">Agente</th>
                      <th className="py-2 pr-3 font-medium">URL</th>
                      <th className="py-2 pr-3 font-medium">Regra</th>
                      <th className="py-2 font-medium">Recomendação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {findings.map((f, i) => (
                      <tr
                        key={`${f.check}-${f.agent}-${f.url}-${i}`}
                        className="border-t align-top"
                      >
                        <td className="py-2 pr-3">
                          <Badge variant={VERDICT_VARIANT[f.verdict]}>
                            {VERDICT_LABEL[f.verdict]}
                          </Badge>
                        </td>
                        <td className="py-2 pr-3">{f.agent}</td>
                        <td className="py-2 pr-3 break-all">{f.url}</td>
                        <td className="py-2 pr-3 font-mono text-xs">
                          {f.rule}
                        </td>
                        <td className="py-2">{f.recommendation}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          }}
        </QueryState>
      </CardContent>
    </Card>
  );
}
