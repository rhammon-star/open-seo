import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/client/components/ui/card";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/client/components/ui/table";
import type { SearchOverviewSourceMode } from "@/types/schemas/dashboard";
import type { SearchOverview } from "@/types/schemas/searchOverview";
import {
  buildCountryComparison,
  type CountryComparisonRow,
} from "./SearchOverviewModel";

const integerFormat = new Intl.NumberFormat("pt-BR");
const decimalFormat = new Intl.NumberFormat("pt-BR", {
  maximumFractionDigits: 1,
});

function formatCount(value: number | null): string {
  return value === null ? "—" : integerFormat.format(value);
}

function formatDecimal(value: number | null, suffix = ""): string {
  return value === null ? "—" : `${decimalFormat.format(value)}${suffix}`;
}

function CountryComparisonCard({
  row,
  source,
  leaders,
}: {
  row: CountryComparisonRow;
  source: SearchOverviewSourceMode;
  leaders: {
    aiVisibility: string | null;
    aiMentions: string | null;
    clicks: string | null;
    impressions: string | null;
    averagePosition: string | null;
  };
}) {
  const aiFirst = source === "ai";
  const isLeader = aiFirst
    ? leaders.aiVisibility === row.code || leaders.aiMentions === row.code
    : leaders.clicks === row.code || leaders.averagePosition === row.code;

  return (
    <Card className="min-w-0">
      <CardHeader className="flex flex-wrap items-start justify-between gap-2 pb-3">
        <div className="flex items-center gap-2">
          {row.flag ? (
            <span className="text-lg" aria-hidden="true">
              {row.flag}
            </span>
          ) : null}
          <div className="min-w-0">
            <CardTitle className="text-base">{row.code}</CardTitle>
            <CardDescription className="truncate">{row.name}</CardDescription>
          </div>
        </div>
        {isLeader ? (
          <Badge
            variant="soft"
            className="bg-violet-100 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300"
          >
            Destaque
          </Badge>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-3 text-xs">
        <div
          className={
            aiFirst
              ? "space-y-1.5 rounded-lg border border-violet-200/70 bg-violet-50/40 p-2.5 dark:border-violet-800/60 dark:bg-violet-950/20"
              : "space-y-1.5 rounded-lg border border-border/80 bg-background/40 p-2.5"
          }
        >
          <p className="font-semibold text-violet-700 dark:text-violet-300">
            Pesquisa com IA
          </p>
          <div className="flex justify-between gap-2 tabular-nums">
            <span className="text-muted-foreground">Visibilidade</span>
            <span className="font-semibold text-indigo-600 dark:text-indigo-400">
              {formatDecimal(row.aiVisibility, "%")}
            </span>
          </div>
          <div className="flex justify-between gap-2 tabular-nums">
            <span className="text-muted-foreground">Menções</span>
            <span className="font-medium text-foreground">
              {formatCount(row.aiMentions)}
            </span>
          </div>
          <div className="flex justify-between gap-2 tabular-nums">
            <span className="text-muted-foreground">Respostas</span>
            <span className="text-foreground">
              {formatCount(row.aiAnswers)}
            </span>
          </div>
        </div>

        <div
          className={
            !aiFirst
              ? "space-y-1.5 rounded-lg border border-indigo-200/70 bg-indigo-50/40 p-2.5 dark:border-indigo-800/60 dark:bg-indigo-950/20"
              : "space-y-1.5 rounded-lg border border-border/80 bg-background/40 p-2.5"
          }
        >
          <p className="font-semibold text-indigo-700 dark:text-indigo-300">
            Pesquisa Google (Search Console)
          </p>
          <div className="flex justify-between gap-2 tabular-nums">
            <span className="text-muted-foreground">Cliques</span>
            <span className="font-semibold text-indigo-600 dark:text-indigo-400">
              {formatCount(row.clicks)}
            </span>
          </div>
          <div className="flex justify-between gap-2 tabular-nums">
            <span className="text-muted-foreground">Impressões</span>
            <span className="text-foreground">
              {formatCount(row.impressions)}
            </span>
          </div>
          <div className="flex justify-between gap-2 tabular-nums">
            <span className="text-muted-foreground">CTR</span>
            <span className="text-foreground">
              {formatDecimal(row.ctr, "%")}
            </span>
          </div>
          <div className="flex justify-between gap-2 tabular-nums">
            <span className="text-muted-foreground">Posição média (GSC)</span>
            <span className="text-foreground">
              {formatDecimal(row.averagePosition)}
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

/**
 * Side-by-side comparison across countries and AI markets, synced with URL
 * selection state and preserving null vs zero semantics.
 */
export function SearchOverviewCountryCompare({
  overview,
  source,
  selectedCountries,
  onSelectedCountriesChange,
}: {
  overview: SearchOverview;
  source: SearchOverviewSourceMode;
  selectedCountries: ReadonlySet<string>;
  onSelectedCountriesChange: (next: Set<string>) => void;
}) {
  const comparison = buildCountryComparison(overview, selectedCountries);

  if (comparison.allRows.length === 0) {
    return (
      <div className="rounded-xl border border-dashed p-8 text-center">
        <p className="text-sm font-medium text-foreground">
          Nenhum país ou mercado disponível neste período
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Conecte o Search Console ou execute coletas de Pesquisa com IA em um
          ou mais mercados para comparar países lado a lado.
        </p>
      </div>
    );
  }

  const comparedCodes = new Set(comparison.comparedRows.map((row) => row.code));

  const toggleCountry = (code: string) => {
    const base = comparison.usingDefaultSelection
      ? new Set<string>()
      : new Set(comparedCodes);
    if (!base.delete(code)) base.add(code);
    onSelectedCountriesChange(base);
  };

  const matrixRows: Array<{
    key: string;
    label: string;
    total: string;
    renderValue: (row: CountryComparisonRow) => string;
    leaderCode: string | null;
  }> = [
    {
      key: "aiVisibility",
      label: "Visibilidade em IA",
      total: formatDecimal(comparison.totals.aiVisibility, "%"),
      renderValue: (row) => formatDecimal(row.aiVisibility, "%"),
      leaderCode: comparison.leaders.aiVisibility,
    },
    {
      key: "aiMentions",
      label: "Menções em IA",
      total: formatCount(comparison.totals.aiMentions),
      renderValue: (row) => formatCount(row.aiMentions),
      leaderCode: comparison.leaders.aiMentions,
    },
    {
      key: "aiAnswers",
      label: "Respostas válidas de IA",
      total: formatCount(comparison.totals.aiAnswers),
      renderValue: (row) => formatCount(row.aiAnswers),
      leaderCode: null,
    },
    {
      key: "clicks",
      label: "Cliques orgânicos (GSC)",
      total: formatCount(comparison.totals.clicks),
      renderValue: (row) => formatCount(row.clicks),
      leaderCode: comparison.leaders.clicks,
    },
    {
      key: "impressions",
      label: "Impressões orgânicas (GSC)",
      total: formatCount(comparison.totals.impressions),
      renderValue: (row) => formatCount(row.impressions),
      leaderCode: comparison.leaders.impressions,
    },
    {
      key: "ctr",
      label: "CTR (GSC)",
      total: "—",
      renderValue: (row) => formatDecimal(row.ctr, "%"),
      leaderCode: null,
    },
    {
      key: "averagePosition",
      label: "Posição média no Search Console",
      total: formatDecimal(comparison.totals.averagePosition),
      renderValue: (row) => formatDecimal(row.averagePosition),
      leaderCode: comparison.leaders.averagePosition,
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <h2 className="text-base font-semibold text-foreground">
            Comparação por país
          </h2>
          <p className="text-xs text-muted-foreground">
            Selecione países abaixo para comparar Pesquisa com IA e Search
            Console lado a lado. Ausência de coleta aparece como “—”.
          </p>
        </div>
        {!comparison.usingDefaultSelection ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onSelectedCountriesChange(new Set())}
          >
            Mostrar principais países
          </Button>
        ) : null}
      </div>

      <div
        role="group"
        aria-label="Selecionar países para comparar"
        className="flex flex-wrap gap-1.5"
      >
        {comparison.allRows.map((row) => {
          const active =
            !comparison.usingDefaultSelection && comparedCodes.has(row.code);
          return (
            <button
              key={row.code}
              type="button"
              aria-pressed={active}
              onClick={() => toggleCountry(row.code)}
              className={
                active
                  ? "inline-flex items-center gap-1.5 rounded-full border border-indigo-500 bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700 transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-200"
                  : "inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              }
            >
              {row.flag ? <span aria-hidden="true">{row.flag}</span> : null}
              <span>{row.code}</span>
              <span className="hidden sm:inline">· {row.name}</span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {comparison.comparedRows.map((row) => (
          <CountryComparisonCard
            key={row.code}
            row={row}
            source={source}
            leaders={comparison.leaders}
          />
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Tabela comparativa lado a lado
          </CardTitle>
          <CardDescription>
            Posição média refere-se ao Google Search Console (não à posição
            monitorada). Menor posição indica melhor colocação.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableCaption className="sr-only">
              Comparação lado a lado de métricas de IA e Search Console por país
            </TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Métrica</TableHead>
                <TableHead scope="col" className="text-right">
                  Todos os países
                </TableHead>
                {comparison.comparedRows.map((row) => (
                  <TableHead key={row.code} scope="col" className="text-right">
                    {row.flag ? `${row.flag} ` : ""}
                    {row.code}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {matrixRows.map((metric) => (
                <TableRow key={metric.key}>
                  <TableCell className="font-medium text-foreground">
                    {metric.label}
                  </TableCell>
                  <TableCell className="text-right text-muted-foreground tabular-nums">
                    {metric.total}
                  </TableCell>
                  {comparison.comparedRows.map((row) => {
                    const isMetricLeader = metric.leaderCode === row.code;
                    return (
                      <TableCell
                        key={row.code}
                        className={
                          isMetricLeader
                            ? "text-right font-semibold text-indigo-600 tabular-nums dark:text-indigo-400"
                            : "text-right tabular-nums"
                        }
                      >
                        {metric.renderValue(row)}
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
