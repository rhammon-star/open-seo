import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { Badge } from "@/client/components/ui/badge";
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
import type { SearchOverview } from "@/types/schemas/searchOverview";
import {
  buildGrowthComparison,
  type GrowthDirection,
  type GrowthIndicatorRow,
} from "./SearchOverviewModel";
import {
  explanationLine,
  formatChange,
  formatPeriodRange,
  formatValue,
  sourceLine,
} from "./SummaryFormatters";

const DIRECTION_BADGE: Record<
  GrowthDirection,
  { label: string; className: string }
> = {
  gain: {
    label: "Em alta",
    className:
      "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
  },
  loss: {
    label: "Em queda",
    className:
      "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
  },
  flat: {
    label: "Estável",
    className: "bg-muted text-muted-foreground",
  },
  unavailable: {
    label: "Sem base",
    className: "bg-muted text-muted-foreground",
  },
};

function GrowthHighlightList({
  title,
  description,
  emptyMessage,
  rows,
  tone,
}: {
  title: string;
  description: string;
  emptyMessage: string;
  rows: ReadonlyArray<GrowthIndicatorRow>;
  tone: "gain" | "loss";
}) {
  const isGain = tone === "gain";
  return (
    <Card className="min-w-0">
      <CardHeader className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            {isGain ? (
              <ArrowUpRight
                className="size-4 text-emerald-600 dark:text-emerald-400"
                aria-hidden="true"
              />
            ) : (
              <ArrowDownRight
                className="size-4 text-rose-600 dark:text-rose-400"
                aria-hidden="true"
              />
            )}
            <CardTitle className="text-base">{title}</CardTitle>
          </div>
          <CardDescription>{description}</CardDescription>
        </div>
        <Badge
          variant="soft"
          className={
            isGain
              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
              : "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
          }
        >
          {rows.length} {rows.length === 1 ? "indicador" : "indicadores"}
        </Badge>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="rounded-xl border border-dashed p-5 text-center text-sm text-muted-foreground">
            {emptyMessage}
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {rows.map(({ indicator }) => {
              const change = formatChange(indicator);
              return (
                <li
                  key={indicator.key}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm font-medium text-foreground">
                      {indicator.label}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {sourceLine(indicator)}
                    </p>
                  </div>
                  <div className="text-right tabular-nums">
                    <p className="text-sm font-semibold text-foreground">
                      {formatValue(indicator.previous, indicator.unit)} →{" "}
                      <span className="text-indigo-600 dark:text-indigo-400">
                        {formatValue(indicator.value, indicator.unit)}
                      </span>
                    </p>
                    <p
                      className={
                        isGain
                          ? "text-xs font-medium text-emerald-600 dark:text-emerald-400"
                          : "text-xs font-medium text-rose-600 dark:text-rose-400"
                      }
                    >
                      {change.text}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

/**
 * Growth view comparing equivalent date windows and highlighting gaining and
 * losing indicators before the page-level movements table.
 */
export function SearchOverviewGrowth({
  overview,
}: {
  overview: SearchOverview;
}) {
  const growth = buildGrowthComparison(overview);
  const currentRange = formatPeriodRange(
    overview.period.startDate,
    overview.period.endDate,
  );
  const previousRange = formatPeriodRange(
    overview.period.previousStartDate,
    overview.period.previousEndDate,
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <h2 className="text-base font-semibold text-foreground">
            Comparação de períodos equivalentes
          </h2>
          <p className="text-xs text-muted-foreground">
            Período atual ({currentRange}) comparado ao período anterior
            equivalente ({previousRange}). Posição monitorada e posição média do
            Search Console são avaliadas separadamente (menor posição é melhor).
          </p>
        </div>
        <Badge
          variant="soft"
          className="bg-violet-100 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300"
        >
          {growth.winners.length} ganhadores · {growth.losers.length} perdedores
        </Badge>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <GrowthHighlightList
          title="Ganhadores"
          description="Indicadores com evolução positiva frente ao período anterior equivalente."
          emptyMessage="Nenhum indicador apresentou melhora comparável neste período."
          rows={growth.winners}
          tone="gain"
        />
        <GrowthHighlightList
          title="Perdedores"
          description="Indicadores que recuaram frente ao período anterior equivalente."
          emptyMessage="Nenhum indicador apresentou queda comparável neste período."
          rows={growth.losers}
          tone="loss"
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Todos os indicadores comparados
          </CardTitle>
          <CardDescription>
            Métricas sem base no período anterior permanecem sem variação para
            evitar falsos crescimentos.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableCaption className="sr-only">
              Comparação de todos os indicadores entre {previousRange} e{" "}
              {currentRange}
            </TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Indicador</TableHead>
                <TableHead scope="col" className="text-right">
                  Anterior ({previousRange})
                </TableHead>
                <TableHead scope="col" className="text-right">
                  Atual ({currentRange})
                </TableHead>
                <TableHead scope="col" className="text-right">
                  Variação
                </TableHead>
                <TableHead scope="col" className="text-right">
                  Situação
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {growth.all.map(({ indicator, direction }) => {
                const change = formatChange(indicator);
                const badge = DIRECTION_BADGE[direction];
                const explanation = explanationLine(indicator);
                return (
                  <TableRow key={indicator.key}>
                    <TableCell className="whitespace-normal">
                      <p className="font-medium text-foreground">
                        {indicator.label}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {sourceLine(indicator)}
                        {explanation ? ` · ${explanation}` : ""}
                      </p>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {indicator.previous === null
                        ? "—"
                        : formatValue(indicator.previous, indicator.unit)}
                    </TableCell>
                    <TableCell className="text-right font-semibold text-indigo-600 tabular-nums dark:text-indigo-400">
                      {formatValue(indicator.value, indicator.unit)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {change.text}
                    </TableCell>
                    <TableCell className="text-right">
                      <Badge variant="soft" className={badge.className}>
                        {direction === "flat" ? (
                          <Minus className="size-3" aria-hidden="true" />
                        ) : null}
                        {badge.label}
                      </Badge>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
