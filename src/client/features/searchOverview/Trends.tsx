import { useState } from "react";
import { Area, AreaChart, Line, LineChart } from "recharts";
import {
  ChartGrid,
  ChartXAxis,
  ChartYAxis,
} from "@/client/components/ChartAxes";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/client/components/ui/chart";
import type { SearchOverview } from "@/types/schemas/searchOverview";

type Series = SearchOverview["series"];

const AI_SERIES = [
  { key: "answers", label: "Respostas de IA", color: "var(--chart-1)" },
  { key: "mentions", label: "Menções à marca", color: "var(--chart-2)" },
] as const;

// Classes exclusivas por faixa. "notChecked" fica de fora: sem leitura não é queda.
// A faixa 21+ vem agregada da fonte; não dá para separar 21–50 de 51–100.
const BAND_SERIES = [
  { key: "top3", label: "Top 3", color: "var(--chart-1)" },
  { key: "top4to10", label: "4–10", color: "var(--chart-2)" },
  { key: "top11to20", label: "11–20", color: "var(--chart-3)" },
  { key: "over20", label: "21+", color: "var(--chart-4)" },
] as const;

function formatDay(value: string) {
  const [, month, day] = value.split("-");
  return `${day}/${month}`;
}

function LegendToggle({
  items,
  hidden,
  onToggle,
}: {
  items: ReadonlyArray<{ key: string; label: string; color: string }>;
  hidden: Set<string>;
  onToggle: (key: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((item) => (
        <button
          key={item.key}
          type="button"
          aria-pressed={!hidden.has(item.key)}
          onClick={() => onToggle(item.key)}
          className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs aria-[pressed=false]:opacity-50"
        >
          <span
            aria-hidden
            className="size-2 rounded-full"
            style={{ backgroundColor: item.color }}
          />
          {item.label}
        </button>
      ))}
    </div>
  );
}

function useHiddenSeries() {
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const toggle = (key: string) =>
    setHidden((current) => {
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  return { hidden, toggle };
}

function toConfig(
  items: ReadonlyArray<{ key: string; label: string; color: string }>,
) {
  const config: ChartConfig = {};
  for (const item of items) {
    config[item.key] = { label: item.label, color: item.color };
  }
  return config;
}

function EmptyChart({ message }: { message: string }) {
  return (
    <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
      {message}
    </p>
  );
}

/** Linhas de respostas de IA e menções. Dia sem coleta fica ausente, não vira zero. */
export function TrendsAiLines({ series }: { series: Series["aiVisibility"] }) {
  const { hidden, toggle } = useHiddenSeries();
  if (series.length === 0) {
    return <EmptyChart message="Sem coletas de IA no período." />;
  }
  return (
    <section className="space-y-3 rounded-2xl border bg-card p-4">
      <h3 className="text-sm font-medium">
        Visibilidade em IA ao longo do tempo
      </h3>
      <LegendToggle items={AI_SERIES} hidden={hidden} onToggle={toggle} />
      <ChartContainer config={toConfig(AI_SERIES)} className="h-56">
        <LineChart
          data={series}
          margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
        >
          <ChartGrid />
          <ChartXAxis dataKey="date" tickFormatter={formatDay} />
          <ChartYAxis allowDecimals={false} />
          <ChartTooltip content={<ChartTooltipContent />} />
          {AI_SERIES.filter((s) => !hidden.has(s.key)).map((s) => (
            <Line
              key={s.key}
              type="monotone"
              dataKey={s.key}
              stroke={`var(--color-${s.key})`}
              strokeWidth={2}
              dot={{ r: 2 }}
              connectNulls={false}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ChartContainer>
      <table className="sr-only">
        <caption>Respostas de IA e menções por dia</caption>
        <thead>
          <tr>
            <th>Data</th>
            <th>Respostas</th>
            <th>Menções</th>
          </tr>
        </thead>
        <tbody>
          {series.map((row) => (
            <tr key={row.date}>
              <td>{row.date}</td>
              <td>{row.answers}</td>
              <td>{row.mentions}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/** Áreas empilhadas de palavras monitoradas por faixa de posição. */
export function TrendsRankBands({ series }: { series: Series["rankBands"] }) {
  const { hidden, toggle } = useHiddenSeries();
  if (series.length === 0) {
    return <EmptyChart message="Sem leituras de posição no período." />;
  }
  return (
    <section className="space-y-3 rounded-2xl border bg-card p-4">
      <h3 className="text-sm font-medium">Palavras por faixa de posição</h3>
      <LegendToggle items={BAND_SERIES} hidden={hidden} onToggle={toggle} />
      <ChartContainer config={toConfig(BAND_SERIES)} className="h-56">
        <AreaChart
          data={series}
          margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
        >
          <ChartGrid />
          <ChartXAxis dataKey="date" tickFormatter={formatDay} />
          <ChartYAxis allowDecimals={false} />
          <ChartTooltip content={<ChartTooltipContent />} />
          {BAND_SERIES.filter((s) => !hidden.has(s.key)).map((s) => (
            <Area
              key={s.key}
              type="monotone"
              dataKey={s.key}
              stackId="bands"
              stroke={`var(--color-${s.key})`}
              fill={`var(--color-${s.key})`}
              fillOpacity={0.6}
              isAnimationActive={false}
            />
          ))}
        </AreaChart>
      </ChartContainer>
      <table className="sr-only">
        <caption>Palavras monitoradas por faixa de posição, por dia</caption>
        <thead>
          <tr>
            <th>Data</th>
            {BAND_SERIES.map((s) => (
              <th key={s.key}>{s.label}</th>
            ))}
            <th>Sem leitura</th>
          </tr>
        </thead>
        <tbody>
          {series.map((row) => (
            <tr key={row.date}>
              <td>{row.date}</td>
              {BAND_SERIES.map((s) => (
                <td key={s.key}>{row[s.key]}</td>
              ))}
              <td>{row.notChecked}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
