import { Badge } from "@/client/components/ui/badge";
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

const numberFormat = new Intl.NumberFormat("pt-BR");
const percentFormat = new Intl.NumberFormat("pt-BR", {
  maximumFractionDigits: 1,
});

export type OverlappingSerpFeature = {
  key: string;
  label: string;
  count: number | null;
  totalKeywords: number | null;
  color?: string;
};

function formatShare(value: number, total: number) {
  if (total <= 0) return "—";
  return `${percentFormat.format((value / total) * 100)}%`;
}

/**
 * Recursos sobrepostos da SERP (como Visão geral criada por IA e outros recursos).
 * Mantidos em série independente da rosca exclusiva porque uma palavra pode
 * acionar vários recursos ao mesmo tempo.
 */
export function DistributionSerpFeatures({
  features,
}: {
  features: ReadonlyArray<OverlappingSerpFeature>;
}) {
  if (features.length === 0) {
    return (
      <section className="space-y-2 rounded-2xl border border-border bg-card p-4">
        <h3 className="text-sm font-medium">Recursos sobrepostos na SERP</h3>
        <p className="text-xs text-muted-foreground">
          Sem leitura de AI Overviews ou recursos de SERP no período.
        </p>
      </section>
    );
  }

  return (
    <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
      <div>
        <h3 className="text-sm font-medium">Recursos sobrepostos na SERP</h3>
        <p className="text-xs text-muted-foreground">
          Séries independentes: não somam 100% e não entram na rosca exclusiva.
        </p>
      </div>
      <table className="w-full text-xs">
        <caption className="sr-only">
          Frequência independente de AI Overviews e recursos sobrepostos na SERP
        </caption>
        <thead>
          <tr className="text-left text-muted-foreground">
            <th scope="col" className="py-1 font-medium">
              Recurso
            </th>
            <th scope="col" className="py-1 text-right font-medium">
              Ocorrências
            </th>
            <th scope="col" className="py-1 text-right font-medium">
              Presença
            </th>
          </tr>
        </thead>
        <tbody>
          {features.map((feature, index) => {
            const color =
              feature.color ?? (index === 0 ? "#d946ef" : "#22c55e");
            const hasShare =
              feature.count !== null &&
              feature.totalKeywords !== null &&
              feature.totalKeywords > 0;
            return (
              <tr key={feature.key}>
                <td className="py-1">
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      aria-hidden
                      className="size-2 rounded-full"
                      style={{ backgroundColor: color }}
                    />
                    {feature.label}
                  </span>
                </td>
                <td className="text-right tabular-nums">
                  {feature.count === null
                    ? "—"
                    : numberFormat.format(feature.count)}
                </td>
                <td className="text-right text-indigo-600 tabular-nums dark:text-indigo-400">
                  {hasShare &&
                  feature.count !== null &&
                  feature.totalKeywords !== null
                    ? formatShare(feature.count, feature.totalKeywords)
                    : "—"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

/** Domínios mais citados pelas respostas de IA, com seleção opcional pelo painel. */
export function DistributionCitedSources({
  sources,
  selectedDomain = null,
  onSelectDomain,
}: {
  sources: SearchOverview["citedSources"];
  selectedDomain?: string | null;
  onSelectDomain?: (domain: string | null) => void;
}) {
  if (sources.domains.length === 0) {
    return (
      <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
        <h3 className="text-sm font-medium">Principais fontes citadas</h3>
        <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
          Nenhuma fonte citada no período.
        </p>
      </section>
    );
  }

  return (
    <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-medium">Principais fontes citadas</h3>
        <Badge variant="soft">
          {numberFormat.format(sources.distinctUrls)} URLs distintas
        </Badge>
      </div>
      <Table>
        <TableCaption className="sr-only">
          Domínios mais citados nas respostas de IA
        </TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead scope="col">Domínio</TableHead>
            <TableHead scope="col" className="text-right">
              URLs
            </TableHead>
            <TableHead scope="col" className="text-right">
              Citações
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sources.domains.map((d) => {
            const isSelected = selectedDomain === d.domain;
            return (
              <TableRow
                key={d.domain}
                aria-selected={isSelected}
                data-state={isSelected ? "selected" : undefined}
              >
                <TableCell className="max-w-44 truncate">
                  {onSelectDomain ? (
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() =>
                        onSelectDomain(isSelected ? null : d.domain)
                      }
                      className="truncate text-left font-medium hover:text-indigo-600 hover:underline dark:hover:text-indigo-400"
                    >
                      {d.domain}
                    </button>
                  ) : (
                    d.domain
                  )}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {numberFormat.format(d.urls)}
                </TableCell>
                <TableCell className="text-right text-indigo-600 tabular-nums dark:text-indigo-400">
                  {numberFormat.format(d.citations)}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </section>
  );
}
