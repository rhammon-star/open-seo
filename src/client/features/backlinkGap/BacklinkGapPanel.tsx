import { useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { GitCompare } from "lucide-react";
import {
  BACKLINK_GAP_RISK_LABELS,
  BACKLINK_GAP_RISK_REASON_LABELS,
  buildBacklinkGapExport,
} from "./export";
import { ExportMenu } from "@/client/components/ExportMenu";
import { QueryError } from "@/client/components/QueryState";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/client/components/ui/card";
import { exportRows, type ExportFormat } from "@/client/lib/exportRows";
import { getBacklinkGap } from "@/serverFunctions/backlinkGap";
import { parseRivalTargets } from "@/shared/backlinkGap";
import {
  BACKLINK_GAP_MAX_RIVALS,
  BACKLINK_GAP_MIN_RIVALS,
} from "@/types/schemas/backlinkGap";
import type { BacklinksTargetScope } from "@/types/schemas/backlinks";

const MAX_VISIBLE_ITEMS = 100;

type Props = {
  projectId: string;
  target: string;
  scope: BacklinksTargetScope;
};

/**
 * Compara domínios de referência com rivais. Cada consulta faz uma chamada
 * paga ao DataForSEO por site, então só dispara ao clicar.
 */
export function BacklinkGapPanel(props: Props) {
  return (
    <BacklinkGapPanelBody
      key={`${props.projectId}:${props.target}:${props.scope}`}
      {...props}
    />
  );
}

function BacklinkGapPanelBody({ projectId, target, scope }: Props) {
  const [rivalsText, setRivalsText] = useState("");
  const [minCoverage, setMinCoverage] = useState(1);
  const [hideHighRisk, setHideHighRisk] = useState(false);

  const isSubfolder = scope === "subfolder";
  const rivals = useMemo(
    () =>
      parseRivalTargets(rivalsText, scope === "exact_url" ? undefined : target),
    [rivalsText, scope, target],
  );
  const validCount =
    !isSubfolder &&
    rivals.length >= BACKLINK_GAP_MIN_RIVALS &&
    rivals.length <= BACKLINK_GAP_MAX_RIVALS;

  const mutation = useMutation({
    mutationFn: () =>
      getBacklinkGap({
        data: {
          projectId,
          own: { target, scope },
          rivals: rivals.map((rival) => ({ target: rival })),
        },
      }),
    onMutate: () => {
      setMinCoverage(1);
    },
  });
  const result = mutation.data;
  const resultRivalsCount = Math.max(1, (result?.sites.length ?? 2) - 1);

  const items = useMemo(
    () =>
      (result?.items ?? []).filter(
        (item) =>
          item.coverage >= minCoverage &&
          !(hideHighRisk && item.risk === "high"),
      ),
    [result, minCoverage, hideHighRisk],
  );

  const handleExport = (format: ExportFormat) => {
    const { headers, rows } = buildBacklinkGapExport(items);
    void exportRows({
      format,
      feature: "backlink_gap",
      headers,
      rows,
      filename: "backlink-gap",
    });
  };

  return (
    <Card className="gap-0 py-0">
      <CardHeader className="py-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <GitCompare className="size-4" /> Gap de backlinks
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 pb-4 text-sm">
        <p className="text-muted-foreground">
          Informe de {BACKLINK_GAP_MIN_RIVALS} a {BACKLINK_GAP_MAX_RIVALS}{" "}
          rivais (separados por vírgula ou linha) para ver os domínios que
          linkam para eles e não para {target}. A consulta usa créditos: uma
          chamada por site.
        </p>
        {isSubfolder ? (
          <p className="text-muted-foreground">
            O comparativo de domínios de referência não está disponível para o
            escopo Subpasta. Altere o escopo para Domínio, Subdomínios ou URL
            exata.
          </p>
        ) : null}
        <textarea
          className="min-h-16 w-full rounded-md border bg-background px-3 py-2 disabled:opacity-50"
          placeholder="rival1.com, rival2.com"
          value={rivalsText}
          disabled={isSubfolder}
          onChange={(event) => setRivalsText(event.target.value)}
        />
        <div className="flex flex-wrap items-center gap-3">
          <Button
            size="sm"
            variant="outline"
            pending={mutation.isPending}
            disabled={!validCount}
            onClick={() => mutation.mutate()}
          >
            Comparar
          </Button>
          {rivals.length > BACKLINK_GAP_MAX_RIVALS ? (
            <span className="text-xs text-destructive">
              Máximo de {BACKLINK_GAP_MAX_RIVALS} rivais distintos por consulta
              ({rivals.length} informados).
            </span>
          ) : null}
        </div>
        {mutation.isError ? (
          <QueryError
            variant="inline"
            error={mutation.error}
            fallback="Não foi possível comparar. Tente novamente."
          />
        ) : null}
        {result ? (
          <>
            <div className="flex flex-wrap gap-2">
              {(["high", "moderate", "low", "unknown"] as const).map(
                (level) => (
                  <Badge key={level} variant="outline">
                    Risco {BACKLINK_GAP_RISK_LABELS[level].toLowerCase()}:{" "}
                    {result.riskSummary.levelCounts[level]}
                  </Badge>
                ),
              )}
              {result.riskSummary.flaggedCount > 0 ? (
                <Badge variant="outline">
                  Sinais para revisão: {result.riskSummary.flaggedCount}
                </Badge>
              ) : null}
            </div>
            <p className="text-muted-foreground">
              Amostra dos {result.sampleSize} maiores domínios por site:{" "}
              {result.sites
                .map(
                  (site) =>
                    `${site.target} (${site.sampled}${site.domainsTotal != null ? ` de ${site.domainsTotal}` : ""})`,
                )
                .join(", ")}
              . Domínios fora da amostra própria podem ser falsos positivos;
              risco ausente é desconhecido.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-1">
                Cobertura mínima
                <select
                  className="rounded-md border bg-background px-2 py-1"
                  value={Math.min(minCoverage, resultRivalsCount)}
                  onChange={(event) =>
                    setMinCoverage(Number(event.target.value))
                  }
                >
                  {Array.from({ length: resultRivalsCount }, (_, index) => (
                    <option key={index} value={index + 1}>
                      {index + 1} rival{index > 0 ? "is" : ""}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={hideHighRisk}
                  onChange={(event) => setHideHighRisk(event.target.checked)}
                />
                Ocultar risco alto
              </label>
              <ExportMenu
                actions={["csv", "excel", "json", "copy-json"]}
                disabled={items.length === 0}
                onExport={(action) => handleExport(action)}
              />
              <Badge variant="outline">{items.length} domínios</Badge>
            </div>
            {items.length === 0 ? (
              <p>Nenhum domínio atende aos filtros.</p>
            ) : (
              <>
                <ul className="divide-y rounded-md border">
                  {items.slice(0, MAX_VISIBLE_ITEMS).map((item) => (
                    <li key={item.domain} className="space-y-1 px-3 py-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium">{item.domain}</span>
                        <span className="text-muted-foreground">
                          Risco{" "}
                          {BACKLINK_GAP_RISK_LABELS[item.risk].toLowerCase()}
                          {item.spamScore != null ? ` · ${item.spamScore}` : ""}
                        </span>
                      </div>
                      <div className="text-muted-foreground">
                        {item.coverage} rival(is), {item.totalBacklinks} links:{" "}
                        {item.rivals
                          .map((rival) =>
                            rival.backlinks != null
                              ? `${rival.target} (${rival.backlinks})`
                              : rival.target,
                          )
                          .join(", ")}
                      </div>
                      {item.riskReasons.length > 0 ? (
                        <div className="text-xs text-muted-foreground">
                          Sinais:{" "}
                          {item.riskReasons
                            .map(
                              (reason) =>
                                BACKLINK_GAP_RISK_REASON_LABELS[reason],
                            )
                            .join(" · ")}
                        </div>
                      ) : null}
                    </li>
                  ))}
                </ul>
                {items.length > MAX_VISIBLE_ITEMS ? (
                  <p className="text-xs text-muted-foreground">
                    Mostrando os {MAX_VISIBLE_ITEMS} primeiros de {items.length}{" "}
                    domínios; exporte para ver todos.
                  </p>
                ) : null}
              </>
            )}
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
