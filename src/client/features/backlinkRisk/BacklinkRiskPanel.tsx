import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ShieldAlert } from "lucide-react";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/client/components/ui/card";
import { Spinner } from "@/client/components/ui/spinner";
import { getBacklinkRisk } from "@/serverFunctions/backlinkRisk";
import type {
  BacklinkRiskLevel,
  BacklinkRiskReason,
} from "@/shared/backlinkRisk";
import type { BacklinksTargetScope } from "@/types/schemas/backlinks";

const LEVEL_LABELS: Record<BacklinkRiskLevel, string> = {
  high: "Alto",
  moderate: "Moderado",
  low: "Baixo",
  unknown: "Desconhecido",
};

const REASON_LABELS: Record<BacklinkRiskReason, string> = {
  high_spam_score: "Spam score alto",
  moderate_spam_score: "Spam score moderado",
  suspicious_term: "Termo suspeito no domínio ou na âncora",
  repeated_anchor: "Âncora repetida em vários links",
};

type Props = {
  projectId: string;
  target: string;
  scope: BacklinksTargetScope;
};

/**
 * Consulta explícita (a listagem padrão oculta links com spam alto). Só
 * dispara ao clicar, pois faz chamadas pagas ao DataForSEO.
 */
export function BacklinkRiskPanel({ projectId, target, scope }: Props) {
  const [requested, setRequested] = useState(false);
  const query = useQuery({
    queryKey: ["backlinkRisk", projectId, target, scope],
    queryFn: () => getBacklinkRisk({ data: { projectId, target, scope } }),
    enabled: requested,
    staleTime: 5 * 60 * 1000,
  });
  const result = query.data;

  return (
    <Card className="gap-0 py-0">
      <CardHeader className="flex flex-row items-center justify-between py-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <ShieldAlert className="size-4" /> Risco dos backlinks
        </CardTitle>
        <Button
          size="sm"
          variant="outline"
          disabled={query.isFetching}
          onClick={() =>
            requested ? void query.refetch() : setRequested(true)
          }
        >
          {query.isFetching ? <Spinner /> : null}
          {result ? "Atualizar" : "Analisar risco"}
        </Button>
      </CardHeader>
      <CardContent className="space-y-3 pb-4 text-sm">
        {!requested ? (
          <p className="text-muted-foreground">
            A lista padrão oculta links com spam alto. Esta análise inclui esses
            links e não rejeita nada automaticamente: apenas aponta o que vale
            revisar.
          </p>
        ) : null}
        {query.isError ? (
          <p className="text-destructive">
            Não foi possível analisar o risco. Tente novamente.
          </p>
        ) : null}
        {result ? <RiskResult result={result} /> : null}
      </CardContent>
    </Card>
  );
}

function RiskResult({
  result,
}: {
  result: Awaited<ReturnType<typeof getBacklinkRisk>>;
}) {
  const { report, sample } = result;
  const { coverage } = report;
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Badge variant="outline">
          Saúde:{" "}
          {report.healthPercent == null
            ? "desconhecida"
            : `${report.healthPercent}% de domínios com risco baixo`}
        </Badge>
        {(["high", "moderate", "low", "unknown"] as const).map((level) => (
          <Badge key={level} variant="outline">
            {LEVEL_LABELS[level]}: {report.levelCounts[level]}
          </Badge>
        ))}
      </div>
      <p className="text-muted-foreground">
        Cobertura: {coverage.domainsWithScore} de {coverage.domainsTotal}{" "}
        domínios e {coverage.linksWithScore} de {coverage.linksTotal} links com
        spam score. Amostra dos {sample.sampleSize} de maior score
        {sample.domainsTotal != null
          ? ` (${sample.domainsTotal} domínios no total)`
          : ""}
        ; score ausente conta como desconhecido.
      </p>
      {report.reviewList.length === 0 ? (
        <p>Nenhum domínio na amostra precisa de revisão.</p>
      ) : (
        <ul className="divide-y rounded-md border">
          {report.reviewList.slice(0, 50).map((item) => (
            <li key={item.domain} className="space-y-1 px-3 py-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium">{item.domain}</span>
                <span className="text-muted-foreground">
                  {LEVEL_LABELS[item.level]}
                  {item.spamScore != null ? ` · ${item.spamScore}` : ""}
                </span>
              </div>
              <div className="text-muted-foreground">
                {item.reasons
                  .map((reason) => REASON_LABELS[reason])
                  .join(" · ")}
                {item.anchors.length > 0
                  ? ` (âncoras: ${item.anchors.join(", ")})`
                  : ""}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
