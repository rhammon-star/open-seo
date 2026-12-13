import { useState } from "react";
import { Cell, Pie, PieChart } from "recharts";
import { Badge } from "@/client/components/ui/badge";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/client/components/ui/chart";

export {
  DistributionCitedSources,
  DistributionSerpFeatures,
  type OverlappingSerpFeature,
} from "./DistributionSources";

const numberFormat = new Intl.NumberFormat("pt-BR");
const percentFormat = new Intl.NumberFormat("pt-BR", {
  maximumFractionDigits: 1,
});

export type DistributionPositionBands = {
  top3: number | null;
  top4to10: number | null;
  top11to20: number | null;
  top21to50?: number | null;
  top51to100?: number | null;
  over20?: number | null;
  notFound: number | null;
  notChecked: number | null;
};

export type DistributionSnapshot = {
  asOf: string | null;
  bands: DistributionPositionBands;
};

type BandMeta = {
  key: Exclude<keyof DistributionPositionBands, "notChecked">;
  label: string;
  color: string;
  minRank: number;
};

// Apenas classes exclusivas entram na rosca. Recursos sobrepostos (AI Overviews e
// outros recursos de SERP) ficam em séries independentes. "notChecked" não é classe.
const GRANULAR_CLASSES: ReadonlyArray<BandMeta> = [
  { key: "top3", label: "Top 3", color: "var(--chart-4)", minRank: 1 },
  { key: "top4to10", label: "4–10", color: "var(--chart-1)", minRank: 4 },
  { key: "top11to20", label: "11–20", color: "var(--chart-3)", minRank: 11 },
  { key: "top21to50", label: "21–50", color: "#6366f1", minRank: 21 },
  { key: "top51to100", label: "51–100", color: "#a5b4fc", minRank: 51 },
  { key: "notFound", label: "Fora do ranking", color: "var(--chart-5)", minRank: 1 },
];

const AGGREGATED_CLASSES: ReadonlyArray<BandMeta> = [
  { key: "top3", label: "Top 3", color: "var(--chart-4)", minRank: 1 },
  { key: "top4to10", label: "4–10", color: "var(--chart-1)", minRank: 4 },
  { key: "top11to20", label: "11–20", color: "var(--chart-3)", minRank: 11 },
  { key: "over20", label: "21+", color: "#6366f1", minRank: 21 },
  { key: "notFound", label: "Fora do ranking", color: "var(--chart-5)", minRank: 1 },
];

function useControlledSet(
  controlled?: ReadonlySet<string>,
  onChange?: (next: Set<string>) => void,
) {
  const [internal, setInternal] = useState<Set<string>>(() => new Set());
  const active = controlled ?? internal;
  const toggle = (key: string) => {
    const next = new Set(active);
    if (!next.delete(key)) next.add(key);
    if (onChange) onChange(next);
    else setInternal(next);
  };
  return { active, toggle };
}

function formatShare(value: number, total: number) {
  if (total <= 0) return "—";
  return `${percentFormat.format((value / total) * 100)}%`;
}

/**
 * Rosca de distribuição das posições exclusivas na SERP.
 * Respeita `serpDepth` (faixas além da profundidade ficam indisponíveis, nunca zero),
 * exclui "sem leitura" e mantém recursos sobrepostos fora da rosca.
 */
export function DistributionDonut({
  snapshot,
  serpDepth,
  hiddenKeys,
  onHiddenKeysChange,
}: {
  snapshot: DistributionSnapshot | null;
  serpDepth?: number;
  hiddenKeys?: ReadonlySet<string>;
  onHiddenKeysChange?: (next: Set<string>) => void;
}) {
  const { active: hidden, toggle } = useControlledSet(
    hiddenKeys,
    onHiddenKeysChange,
  );

  if (!snapshot) {
    return (
      <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
        <h3 className="text-sm font-medium">
          Distribuição das posições nas SERPs
        </h3>
        <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
          Sem leituras de posição para distribuir.
        </p>
      </section>
    );
  }

  const hasGranular =
    snapshot.bands.top21to50 !== undefined ||
    snapshot.bands.top51to100 !== undefined;
  const classes = hasGranular ? GRANULAR_CLASSES : AGGREGATED_CLASSES;

  const rows = classes.map((item) => {
    const outOfDepth =
      serpDepth !== undefined &&
      item.key !== "notFound" &&
      item.minRank > serpDepth;
    const rawValue = outOfDepth ? null : (snapshot.bands[item.key] ?? null);
    const available = !outOfDepth && rawValue !== null;
    return {
      ...item,
      value: rawValue,
      outOfDepth,
      available,
      visible: available && !hidden.has(item.key),
    };
  });

  const visibleSlices = rows.filter(
    (row): row is typeof row & { value: number } =>
      row.visible && row.value !== null,
  );
  const totalVisible = visibleSlices.reduce((sum, d) => sum + d.value, 0);
  const totalTracked = rows.reduce(
    (sum, d) => (d.available && d.value !== null ? sum + d.value : sum),
    0,
  );

  if (totalTracked === 0) {
    return (
      <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
        <h3 className="text-sm font-medium">
          Distribuição das posições nas SERPs
        </h3>
        <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
          Sem leituras de posição para distribuir.
        </p>
      </section>
    );
  }

  const config: ChartConfig = Object.fromEntries(
    rows.map((row) => [row.key, { label: row.label, color: row.color }]),
  );

  const notChecked = snapshot.bands.notChecked;

  return (
    <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-medium">
            Distribuição das posições nas SERPs
          </h3>
          <p className="text-xs text-muted-foreground">
            Apenas classes exclusivas (sem recursos sobrepostos)
          </p>
        </div>
        {serpDepth !== undefined ? (
          <Badge variant="soft">Profundidade top {serpDepth}</Badge>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Faixas na rosca">
        {rows.map((row) => {
          const pressed = row.available && !hidden.has(row.key);
          return (
            <button
              key={row.key}
              type="button"
              disabled={!row.available}
              aria-pressed={pressed}
              title={
                row.outOfDepth
                  ? `Fora da profundidade rastreada (top ${serpDepth})`
                  : row.value === null
                    ? "Sem coleta para esta faixa"
                    : undefined
              }
              onClick={() => toggle(row.key)}
              className="inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-0.5 text-xs transition-opacity disabled:cursor-not-allowed disabled:opacity-40 aria-[pressed=false]:opacity-50"
            >
              <span
                aria-hidden
                className="size-2 rounded-full"
                style={{ backgroundColor: row.color }}
              />
              {row.label}
            </button>
          );
        })}
      </div>

      {totalVisible > 0 ? (
        <ChartContainer
          config={config}
          className="mx-auto h-44"
          aria-label="Rosca de distribuição exclusiva das posições na SERP"
        >
          <PieChart>
            <ChartTooltip
              content={
                <ChartTooltipContent
                  hideLabel
                  nameKey="key"
                  valueFormatter={(value) => {
                    const numeric =
                      typeof value === "number" ? value : Number(value);
                    if (!Number.isFinite(numeric)) return String(value);
                    return `${numberFormat.format(numeric)} (${formatShare(numeric, totalVisible)})`;
                  }}
                />
              }
            />
            <Pie
              data={visibleSlices}
              dataKey="value"
              nameKey="key"
              innerRadius="60%"
              isAnimationActive={false}
            >
              {visibleSlices.map((slice) => (
                <Cell key={slice.key} fill={slice.color} />
              ))}
            </Pie>
          </PieChart>
        </ChartContainer>
      ) : (
        <p className="rounded-xl border border-dashed p-6 text-center text-xs text-muted-foreground">
          Selecione ao menos uma faixa com dados para exibir a rosca.
        </p>
      )}

      <table className="w-full text-xs">
        <caption className="sr-only">
          Palavras monitoradas por faixa exclusiva de posição em{" "}
          {snapshot.asOf ?? "data desconhecida"}
        </caption>
        <thead>
          <tr className="text-left text-muted-foreground">
            <th scope="col" className="py-1 font-medium">
              Faixa
            </th>
            <th scope="col" className="py-1 text-right font-medium">
              Palavras
            </th>
            <th scope="col" className="py-1 text-right font-medium">
              Participação
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.key}
              className={
                row.visible ? undefined : "text-muted-foreground opacity-60"
              }
            >
              <td className="flex items-center gap-1.5 py-0.5">
                <span
                  aria-hidden
                  className="size-2 rounded-full"
                  style={{ backgroundColor: row.color }}
                />
                <span>{row.label}</span>
                {row.outOfDepth ? (
                  <span className="text-[11px] text-muted-foreground">
                    (fora do top {serpDepth})
                  </span>
                ) : null}
              </td>
              <td className="text-right tabular-nums">
                {row.value === null ? "—" : numberFormat.format(row.value)}
              </td>
              <td className="text-right text-indigo-600 tabular-nums dark:text-indigo-400">
                {row.visible && row.value !== null
                  ? formatShare(row.value, totalVisible)
                  : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {notChecked !== null && notChecked > 0 ? (
        <p className="text-xs text-muted-foreground">
          Sem leitura na coleta: {numberFormat.format(notChecked)} palavras (fora
          da rosca e não contadas como queda).
        </p>
      ) : null}
    </section>
  );
}
