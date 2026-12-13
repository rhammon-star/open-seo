import { Cell, Pie, PieChart } from "recharts";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/client/components/ui/chart";
import type {
  SearchOverview,
  SearchOverviewPositionBands,
} from "@/types/schemas/searchOverview";

// Só classes exclusivas entram na rosca. Recursos sobrepostos (como AI Overviews)
// não somam 100% e ficam em séries próprias. "notChecked" não é posição.
const CLASSES = [
  { key: "top3", label: "Top 3", color: "var(--chart-1)" },
  { key: "top4to10", label: "4–10", color: "var(--chart-2)" },
  { key: "top11to20", label: "11–20", color: "var(--chart-3)" },
  { key: "over20", label: "21+", color: "var(--chart-4)" },
  { key: "notFound", label: "Fora do ranking", color: "var(--chart-5)" },
] as const satisfies ReadonlyArray<{
  key: keyof SearchOverviewPositionBands;
  label: string;
  color: string;
}>;

const config: ChartConfig = Object.fromEntries(
  CLASSES.map((c) => [c.key, { label: c.label, color: c.color }]),
);

export function DistributionDonut({
  snapshot,
}: {
  snapshot: SearchOverview["snapshots"]["positionBands"];
}) {
  const data = snapshot
    ? CLASSES.map((c) => ({ ...c, value: snapshot.bands[c.key] }))
    : [];
  const total = data.reduce((sum, d) => sum + d.value, 0);
  if (!snapshot || total === 0) {
    return (
      <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
        Sem leituras de posição para distribuir.
      </p>
    );
  }
  return (
    <div className="space-y-2">
      <ChartContainer config={config} className="mx-auto h-44">
        <PieChart>
          <ChartTooltip
            content={<ChartTooltipContent hideLabel nameKey="key" />}
          />
          <Pie
            data={data}
            dataKey="value"
            nameKey="key"
            innerRadius="60%"
            isAnimationActive={false}
          >
            {data.map((d) => (
              <Cell key={d.key} fill={d.color} />
            ))}
          </Pie>
        </PieChart>
      </ChartContainer>
      <table className="w-full text-xs">
        <caption className="sr-only">
          Palavras monitoradas por faixa de posição em{" "}
          {snapshot.asOf ?? "data desconhecida"}
        </caption>
        <tbody>
          {data.map((d) => (
            <tr key={d.key}>
              <td className="flex items-center gap-1.5 py-0.5">
                <span
                  aria-hidden
                  className="size-2 rounded-full"
                  style={{ backgroundColor: d.color }}
                />
                {d.label}
              </td>
              <td className="text-right">{d.value}</td>
              <td className="text-right text-muted-foreground">
                {((d.value / total) * 100).toFixed(0)}%
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Domínios mais citados pelas respostas de IA. */
export function DistributionCitedSources({
  sources,
}: {
  sources: SearchOverview["citedSources"];
}) {
  if (sources.domains.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Nenhuma fonte citada no período.
      </p>
    );
  }
  return (
    <table className="w-full text-sm">
      <caption className="sr-only">Fontes mais citadas</caption>
      <thead>
        <tr className="text-left text-xs text-muted-foreground">
          <th scope="col">Domínio</th>
          <th scope="col" className="text-right">
            URLs
          </th>
          <th scope="col" className="text-right">
            Citações
          </th>
        </tr>
      </thead>
      <tbody>
        {sources.domains.map((d) => (
          <tr key={d.domain}>
            <td className="truncate py-0.5">{d.domain}</td>
            <td className="text-right">{d.urls}</td>
            <td className="text-right">{d.citations}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
