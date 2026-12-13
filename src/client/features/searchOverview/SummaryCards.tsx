import { Info } from "lucide-react";
import { Badge } from "@/client/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/client/components/ui/card";
import { Separator } from "@/client/components/ui/separator";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/client/components/ui/tooltip";
import { EngineIcon } from "@/client/features/ai-visibility/EngineIcon";
import type {
  SearchOverview,
  SearchOverviewIndicator,
} from "@/types/schemas/searchOverview";
import {
  buildSeoIndicators,
  cardOf,
  engineDisplayLabel,
  explanationLine,
  formatChange,
  formatPeriodRange,
  formatValue,
  numberFormat,
  snapshotCoverage,
  snapshotIndicator,
  sortAiEngines,
  sourceLine,
  tooltipDetails,
  type ChangePresentation,
} from "./SummaryFormatters";

const CHANGE_TONE_CLASS: Record<ChangePresentation["tone"], string> = {
  positive: "text-emerald-600 dark:text-emerald-400",
  negative: "text-rose-600 dark:text-rose-400",
  neutral: "text-muted-foreground",
};

const GAUGE_RADIUS = 24;
const GAUGE_ARC_LENGTH = Math.PI * GAUGE_RADIUS;

function VisibilityGauge({ value }: { value: number | null }) {
  const clamped = value === null ? 0 : Math.min(100, Math.max(0, value));
  const offset = GAUGE_ARC_LENGTH * (1 - clamped / 100);
  return (
    <svg
      viewBox="0 0 64 36"
      className="h-9 w-16 shrink-0"
      role="meter"
      aria-label="Medidor de visibilidade em IA"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value === null ? undefined : clamped}
    >
      <path
        d="M 8 32 A 24 24 0 0 1 56 32"
        fill="none"
        stroke="currentColor"
        strokeWidth="6"
        strokeLinecap="round"
        className="text-muted"
      />
      {value !== null && clamped > 0 ? (
        <path
          d="M 8 32 A 24 24 0 0 1 56 32"
          fill="none"
          stroke="currentColor"
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={GAUGE_ARC_LENGTH}
          strokeDashoffset={offset}
          className="text-indigo-500 dark:text-indigo-400"
        />
      ) : null}
    </svg>
  );
}

function IndicatorTooltip({
  indicator,
}: {
  indicator: SearchOverviewIndicator;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        aria-label={`Explicação de ${indicator.label}`}
        className="inline-flex size-4 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <Info className="size-3.5" aria-hidden="true" />
      </TooltipTrigger>
      <TooltipContent>{tooltipDetails(indicator)}</TooltipContent>
    </Tooltip>
  );
}

function IndicatorTile({ indicator }: { indicator: SearchOverviewIndicator }) {
  const unavailable = indicator.value === null;
  const change = formatChange(indicator);
  const explanation = explanationLine(indicator);
  const fullValue =
    indicator.value !== null
      ? formatValue(indicator.value, indicator.unit, false)
      : undefined;

  return (
    <div className="flex min-w-0 flex-col gap-1.5 rounded-lg border border-border/80 bg-background/40 p-3 dark:bg-background/20">
      <div className="flex items-start justify-between gap-1.5">
        <p className="min-w-0 text-xs leading-snug font-medium break-words text-foreground/85">
          {indicator.label}
        </p>
        <IndicatorTooltip indicator={indicator} />
      </div>
      <p
        title={fullValue}
        className={
          unavailable
            ? "text-sm font-medium text-muted-foreground"
            : "text-2xl leading-tight font-semibold text-indigo-600 tabular-nums dark:text-indigo-400"
        }
      >
        {formatValue(indicator.value, indicator.unit, true)}
      </p>
      <p
        className={`text-xs leading-snug font-medium break-words ${CHANGE_TONE_CLASS[change.tone]}`}
      >
        {change.text}
      </p>
      <p className="text-[11px] leading-snug break-words text-muted-foreground">
        {sourceLine(indicator)}
      </p>
      {explanation ? (
        <p className="text-[11px] leading-snug break-words text-muted-foreground">
          {explanation}
        </p>
      ) : null}
    </div>
  );
}

function AiSearchCard({ overview }: { overview: SearchOverview }) {
  const visibility = cardOf(overview, "ai_visibility");
  const cited = cardOf(overview, "ai_cited_urls");
  const engines = sortAiEngines(overview.aiEngines);
  const mentions = engines.reduce((sum, engine) => sum + engine.mentions, 0);
  const answers = engines.reduce((sum, engine) => sum + engine.answers, 0);
  const mentionsIndicator = snapshotIndicator({
    key: "ai_mentions",
    label: "Menções",
    value: answers > 0 ? mentions : null,
    unit: "count",
    source: "ai_visibility",
    asOf: visibility?.asOf ?? null,
    coverage:
      visibility?.coverage ??
      snapshotCoverage(false, "Sem respostas válidas no período."),
  });
  const citedIndicator = cited
    ? {
        ...cited,
        label: "Páginas citadas",
        coverage: {
          ...cited.coverage,
          note:
            cited.coverage.note ??
            "URLs distintas citadas nas respostas válidas do período.",
        },
      }
    : null;
  const visibilityChange = visibility ? formatChange(visibility) : null;
  const visibilityExplanation = visibility ? explanationLine(visibility) : "";
  const previousRange = formatPeriodRange(
    overview.period.previousStartDate,
    overview.period.previousEndDate,
  );

  return (
    <Card className="min-w-0">
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <Badge className="w-fit rounded-md bg-violet-100 px-2.5 py-1 text-xs font-semibold text-violet-700 dark:bg-violet-400/15 dark:text-violet-300">
          Pesquisa com IA
        </Badge>
        <span className="text-[11px] text-muted-foreground">
          vs {previousRange}
        </span>
      </CardHeader>

      <CardContent className="flex min-w-0 flex-col gap-4">
        {visibility ? (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-start justify-between gap-1.5">
              <p className="min-w-0 text-xs font-medium break-words text-foreground/85">
                {visibility.label}
              </p>
              <IndicatorTooltip indicator={visibility} />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <VisibilityGauge value={visibility.value} />
              <p
                className={
                  visibility.value === null
                    ? "text-base font-medium text-muted-foreground"
                    : "text-3xl leading-none font-semibold text-indigo-600 tabular-nums dark:text-indigo-400"
                }
              >
                {formatValue(visibility.value, visibility.unit)}
              </p>
            </div>
            {visibilityChange ? (
              <p
                className={`text-xs font-medium break-words ${CHANGE_TONE_CLASS[visibilityChange.tone]}`}
              >
                {visibilityChange.text}
              </p>
            ) : null}
            <p className="text-[11px] leading-snug break-words text-muted-foreground">
              {sourceLine(visibility)}
            </p>
            {visibilityExplanation ? (
              <p className="text-[11px] leading-snug break-words text-muted-foreground">
                {visibilityExplanation}
              </p>
            ) : null}
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <IndicatorTile indicator={mentionsIndicator} />
          {citedIndicator ? <IndicatorTile indicator={citedIndicator} /> : null}
        </div>

        <Separator />

        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs font-medium text-muted-foreground">
            <span>Por motor</span>
            <span>Menções · Visibilidade</span>
          </div>
          {engines.length > 0 ? (
            <ul className="flex flex-col gap-2">
              {engines.map((engine) => (
                <li
                  key={engine.engine}
                  className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm"
                >
                  <span className="inline-flex min-w-0 items-center gap-1.5 break-words">
                    <EngineIcon
                      engine={engine.engine}
                      className="size-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{engineDisplayLabel(engine.engine)}</span>
                  </span>
                  <span className="inline-flex items-center gap-2 text-xs tabular-nums">
                    <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                      {numberFormat.format(engine.mentions)} menções
                    </span>
                    <span className="text-muted-foreground">
                      ·{" "}
                      {engine.visibility === null
                        ? "Indisponível"
                        : formatValue(engine.visibility, "percent")}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              Sem respostas de IA no período.
            </p>
          )}
          <p className="text-[11px] leading-snug break-words text-muted-foreground">
            Páginas citadas consolidam URLs distintas no total. Google AI Mode
            ainda indisponível na coleta.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

function SeoSummaryCard({ overview }: { overview: SearchOverview }) {
  const indicators = buildSeoIndicators(overview);
  const currentRange = formatPeriodRange(
    overview.period.startDate,
    overview.period.endDate,
  );
  const previousRange = formatPeriodRange(
    overview.period.previousStartDate,
    overview.period.previousEndDate,
  );

  return (
    <Card className="min-w-0 lg:col-span-2">
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <Badge className="w-fit rounded-md bg-indigo-100 px-2.5 py-1 text-xs font-semibold text-indigo-700 dark:bg-indigo-400/15 dark:text-indigo-300">
          SEO
        </Badge>
        <span className="text-[11px] break-words text-muted-foreground">
          {currentRange} vs {previousRange}
        </span>
      </CardHeader>

      <CardContent className="flex min-w-0 flex-col gap-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {indicators.map((indicator) => (
            <IndicatorTile key={indicator.key} indicator={indicator} />
          ))}
        </div>
        <p className="border-t border-border pt-3 text-[11px] leading-snug break-words text-muted-foreground">
          Indicador de autoridade, participação de tráfego e métricas de
          tráfego/termos pagos ainda não têm fonte conectada e não são
          estimados.
        </p>
      </CardContent>
    </Card>
  );
}

/**
 * Summary cards for the search overview: AI search on the left third, SEO
 * indicators in a 4x2 grid on the right. Stacks on narrow screens.
 */
export function SearchOverviewSummary({
  overview,
}: {
  overview: SearchOverview;
}) {
  return (
    <TooltipProvider>
      <section
        aria-label="Resumo de Pesquisa com IA e SEO"
        className="grid grid-cols-1 gap-4 lg:grid-cols-3"
      >
        <AiSearchCard overview={overview} />
        <SeoSummaryCard overview={overview} />
      </section>
    </TooltipProvider>
  );
}
