import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Info, Scale } from "lucide-react";
import { CardShell } from "@/client/components/CardShell";
import { QueryState } from "@/client/components/QueryState";
import { SkeletonTableRows } from "@/client/components/SkeletonPresets";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/client/components/ui/table";
import { getSeoGeoComparison } from "@/serverFunctions/opportunities";
import { RecommendationBatches } from "./RecommendationBatches";
import type {
  SeoGeoGap,
  SeoGeoInput,
  SeoGeoRow,
} from "@/types/schemas/opportunities";

const GAP_LABELS: Record<SeoGeoGap, string> = {
  seo_gap: "Lacuna SEO",
  geo_gap: "Lacuna GEO",
  both: "Lacuna SEO e GEO",
  aligned: "Alinhado",
  incomparable: "Amostras incompatíveis",
};
const GAP_VARIANT: Record<
  SeoGeoGap,
  "warning" | "info" | "destructive" | "secondary" | "outline"
> = {
  seo_gap: "warning",
  geo_gap: "info",
  both: "destructive",
  aligned: "secondary",
  incomparable: "outline",
};
const GAP_FILTERS = [
  "all",
  "seo_gap",
  "geo_gap",
  "both",
  "incomparable",
] as const;
const DAYS: SeoGeoInput["days"][] = [7, 28, 90];
const GSC_RANGE = {
  7: "last_7_days",
  28: "last_28_days",
  90: "last_3_months",
} as const;

const fmtPosition = (value: number | null) =>
  value === null ? "—" : value.toFixed(1);

/** Search Console and AI answers side by side for prioritized opportunities. */
export function SeoGeoPanel({ projectId }: { projectId: string }) {
  const [days, setDays] = useState<SeoGeoInput["days"]>(28);
  const [filter, setFilter] = useState<(typeof GAP_FILTERS)[number]>("all");
  const query = useQuery({
    queryKey: ["seoGeoComparison", projectId, days],
    queryFn: () => getSeoGeoComparison({ data: { projectId, days } }),
    placeholderData: keepPreviousData,
    staleTime: 5 * 60_000,
    retry: false,
  });
  return (
    <CardShell
      title="Orgânico × respostas de IA"
      icon={<Scale className="size-4 text-primary" />}
      action={
        <div className="flex gap-1">
          {DAYS.map((value) => (
            <Button
              key={value}
              type="button"
              size="xs"
              variant={days === value ? "secondary" : "outline"}
              onClick={() => setDays(value)}
            >
              {value}d
            </Button>
          ))}
        </div>
      }
    >
      <QueryState
        query={query}
        loading={<SkeletonTableRows rows={4} columns={5} />}
        errorFallback="Não foi possível comparar orgânico e IA"
      >
        {(data) => {
          const rows =
            filter === "all"
              ? data.rows
              : data.rows.filter((row) => row.gap === filter);
          return (
            <div className="flex flex-col gap-3">
              <p className="text-xs text-muted-foreground">
                {data.periodStart} a {data.periodEnd} nas duas fontes ·{" "}
                {data.aiAnswers} respostas de IA concluídas · cliques e posição
                vêm do Search Console; menções e citações contam respostas de IA
                e não se somam a cliques.
              </p>
              <div className="flex flex-wrap gap-1.5">
                {GAP_FILTERS.map((value) => (
                  <Button
                    key={value}
                    type="button"
                    size="xs"
                    variant={filter === value ? "default" : "outline"}
                    onClick={() => setFilter(value)}
                  >
                    {value === "all" ? "Todas" : GAP_LABELS[value]} (
                    {value === "all"
                      ? data.rows.length
                      : data.rows.filter((row) => row.gap === value).length}
                    )
                  </Button>
                ))}
              </div>
              <Alert variant="info">
                <Info />
                <AlertDescription className="text-foreground">
                  <ul className="list-disc space-y-0.5 pl-4 text-xs">
                    {data.limitations.map((limitation) => (
                      <li key={limitation}>{limitation}</li>
                    ))}
                  </ul>
                </AlertDescription>
              </Alert>
              {rows.length ? (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Termo e página</TableHead>
                        <TableHead>Orgânico (Search Console)</TableHead>
                        <TableHead>Respostas de IA</TableHead>
                        <TableHead>Lacuna</TableHead>
                        <TableHead>Evidências</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rows.map((row) => (
                        <SeoGeoTableRow
                          key={row.key}
                          projectId={projectId}
                          row={row}
                          days={days}
                        />
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  {data.rows.length
                    ? "Nenhuma oportunidade com esta lacuna."
                    : "Ainda sem oportunidades priorizadas para comparar."}
                </p>
              )}
            </div>
          );
        }}
      </QueryState>
      <div className="mt-4 flex flex-col">
        <RecommendationBatches projectId={projectId} days={days} />
      </div>
    </CardShell>
  );
}

function SeoGeoTableRow({
  projectId,
  row,
  days,
}: {
  projectId: string;
  row: SeoGeoRow;
  days: SeoGeoInput["days"];
}) {
  const { organic, ai } = row;
  return (
    <TableRow className="align-top">
      <TableCell className="max-w-xs whitespace-normal">
        <p className="text-sm font-medium">{row.keyword}</p>
        {row.url && (
          <p className="break-all font-mono text-xs text-muted-foreground">
            {row.url}
          </p>
        )}
      </TableCell>
      <TableCell className="whitespace-nowrap text-xs tabular-nums">
        {organic ? (
          <>
            <p>
              Termo: {organic.queryClicks} cliques · {organic.queryImpressions}{" "}
              impressões · posição {fmtPosition(organic.queryPosition)}
            </p>
            {organic.pageClicks !== null && (
              <p className="text-muted-foreground">
                Página: {organic.pageClicks} cliques · {organic.pageImpressions}{" "}
                impressões · posição {fmtPosition(organic.pagePosition)}
              </p>
            )}
          </>
        ) : (
          <span className="text-muted-foreground">Sem Search Console</span>
        )}
      </TableCell>
      <TableCell className="whitespace-nowrap text-xs tabular-nums">
        {ai.answers ? (
          <>
            <p>
              Menções: {ai.mentions} de {ai.answers} respostas
            </p>
            <p>
              Citações: {ai.citations} de {ai.answers} respostas
            </p>
            {row.url && (
              <p className="text-muted-foreground">
                Página citada em {ai.pageCitations}
              </p>
            )}
            {ai.competitorOnly > 0 && (
              <p className="text-muted-foreground">
                Só concorrentes citados em {ai.competitorOnly}
              </p>
            )}
          </>
        ) : (
          <span className="text-muted-foreground">Sem amostra</span>
        )}
      </TableCell>
      <TableCell className="max-w-56 whitespace-normal">
        <Badge variant={GAP_VARIANT[row.gap]}>{GAP_LABELS[row.gap]}</Badge>
        {row.sampleNotes.map((note) => (
          <p key={note} className="mt-1 text-xs text-muted-foreground">
            {note}
          </p>
        ))}
      </TableCell>
      <TableCell className="text-xs">
        <ul className="space-y-1">
          {organic && (
            <li>
              <Link
                to="/p/$projectId/search-performance"
                params={{ projectId }}
                search={{
                  tab: "queries",
                  range: GSC_RANGE[days],
                  queryText: row.keyword,
                  queryMatch: "equals",
                }}
                className="text-primary hover:underline"
              >
                Consultas no Search Console
              </Link>
            </li>
          )}
          {ai.promptIds.map((promptId, index) => (
            <li key={promptId}>
              <Link
                to="/p/$projectId/ai-visibility/prompts/$promptId"
                params={{ projectId, promptId }}
                className="text-primary hover:underline"
              >
                Prompt de IA {index + 1}
              </Link>
            </li>
          ))}
        </ul>
      </TableCell>
    </TableRow>
  );
}
