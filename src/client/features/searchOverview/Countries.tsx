import type { ReactNode } from "react";
import { Checkbox } from "@/client/components/ui/checkbox";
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
  formatMarketLocation,
  formatRegion,
  weightedAveragePosition,
} from "./CountriesRegion";

const numberFormat = new Intl.NumberFormat("pt-BR");
const percentFormat = new Intl.NumberFormat("pt-BR", {
  maximumFractionDigits: 1,
});

function formatDecimal(value: number | null, suffix = "") {
  if (value === null) return "—";
  return `${percentFormat.format(value)}${suffix}`;
}

function CountryBadge({
  flag,
  code,
  name,
}: {
  flag: string;
  code: string;
  name: string;
}) {
  return (
    <span className="inline-flex items-center gap-2">
      {flag ? <span aria-hidden>{flag}</span> : null}
      <span className="font-medium">{code}</span>
      {name !== code ? (
        <span className="hidden text-xs text-muted-foreground sm:inline">
          {name}
        </span>
      ) : null}
    </span>
  );
}

function toggleKey(selected: ReadonlySet<string>, key: string) {
  const next = new Set(selected);
  if (!next.delete(key)) next.add(key);
  return next;
}

function CountriesCardShell({
  selectedCount,
  allSelected,
  onClearSelection,
  children,
}: {
  selectedCount: number;
  allSelected: boolean;
  onClearSelection: () => void;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium">Distribuição por país</h3>
        {selectedCount > 0 && !allSelected ? (
          <button
            type="button"
            onClick={onClearSelection}
            className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
          >
            Limpar seleção ({selectedCount})
          </button>
        ) : null}
      </div>
      {children}
    </section>
  );
}

type CountryRowModel = {
  key: string;
  region: { code: string; name: string; flag: string };
  cells: ReactNode;
};

function SelectableCountryTable({
  caption,
  columns,
  rows,
  totalCells,
  selected,
  onSelectedChange,
}: {
  caption: string;
  columns: ReadonlyArray<string>;
  rows: ReadonlyArray<CountryRowModel>;
  totalCells: ReactNode;
  selected: ReadonlySet<string>;
  onSelectedChange: (selected: Set<string>) => void;
}) {
  const keys = rows.map((r) => r.key);
  const allSelected = keys.length > 0 && keys.every((k) => selected.has(k));
  const toggleAll = (checked: boolean) =>
    onSelectedChange(checked ? new Set(keys) : new Set());

  return (
    <CountriesCardShell
      selectedCount={selected.size}
      allSelected={allSelected}
      onClearSelection={() => onSelectedChange(new Set())}
    >
      <Table>
        <TableCaption className="sr-only">{caption}</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead className="w-8">
              <Checkbox
                aria-label="Selecionar todos os países"
                checked={allSelected}
                onCheckedChange={(checked) => toggleAll(Boolean(checked))}
              />
            </TableHead>
            <TableHead scope="col">Países</TableHead>
            {columns.map((col) => (
              <TableHead key={col} scope="col" className="text-right">
                {col}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow
            data-row="total"
            aria-selected={allSelected || selected.size === 0}
            className="bg-muted/40 font-medium"
          >
            <TableCell>
              <Checkbox
                aria-label="Selecionar todos os países na linha de total"
                checked={allSelected}
                onCheckedChange={(checked) => toggleAll(Boolean(checked))}
              />
            </TableCell>
            <TableCell>Todos os países</TableCell>
            {totalCells}
          </TableRow>
          {rows.map((row) => {
            const isSelected = selected.has(row.key);
            return (
              <TableRow
                key={row.key}
                aria-selected={isSelected}
                data-state={isSelected ? "selected" : undefined}
              >
                <TableCell>
                  <Checkbox
                    aria-label={`Selecionar ${row.region.name}`}
                    checked={isSelected}
                    onCheckedChange={() =>
                      onSelectedChange(toggleKey(selected, row.key))
                    }
                  />
                </TableCell>
                <TableCell>
                  <CountryBadge {...row.region} />
                </TableCell>
                {row.cells}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </CountriesCardShell>
  );
}

/**
 * Tabela de distribuição por país com linha de total e seleção controlada pelo painel.
 * No modo Google usa Search Console (posição média do GSC, não a posição monitorada);
 * no modo IA usa mercados coletados com visibilidade e menções.
 */
export function CountriesTable({
  countries,
  aiMarkets = [],
  mode = "google",
  selected,
  onSelectedChange,
}: {
  countries: SearchOverview["countries"];
  aiMarkets?: SearchOverview["aiMarkets"];
  mode?: "google" | "ai";
  selected: ReadonlySet<string>;
  onSelectedChange: (selected: Set<string>) => void;
}) {
  if (mode === "ai") {
    if (aiMarkets.length === 0) {
      return (
        <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
          <h3 className="text-sm font-medium">Distribuição por país</h3>
          <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
            Sem dados de mercados de IA no período.
          </p>
        </section>
      );
    }

    const totalAnswers = aiMarkets.reduce((sum, m) => sum + m.answers, 0);
    const totalMentions = aiMarkets.reduce((sum, m) => sum + m.mentions, 0);
    const totalVisibility =
      totalAnswers > 0
        ? Math.round((totalMentions / totalAnswers) * 1000) / 10
        : null;

    return (
      <SelectableCountryTable
        caption="Visibilidade em IA e menções por mercado coletado"
        columns={["Visibilidade", "Menções"]}
        selected={selected}
        onSelectedChange={onSelectedChange}
        totalCells={
          <>
            <TableCell className="text-right tabular-nums">
              {formatDecimal(totalVisibility, "%")}
            </TableCell>
            <TableCell className="text-right text-indigo-600 tabular-nums dark:text-indigo-400">
              {numberFormat.format(totalMentions)}
            </TableCell>
          </>
        }
        rows={aiMarkets.map((market) => ({
          key: String(market.locationCode),
          region: formatMarketLocation(market.locationCode),
          cells: (
            <>
              <TableCell className="text-right tabular-nums">
                {formatDecimal(market.visibility, "%")}
              </TableCell>
              <TableCell className="text-right text-indigo-600 tabular-nums dark:text-indigo-400">
                {numberFormat.format(market.mentions)}
              </TableCell>
            </>
          ),
        }))}
      />
    );
  }

  if (countries.length === 0) {
    return (
      <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
        <h3 className="text-sm font-medium">Distribuição por país</h3>
        <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
          Sem dados de países no período.
        </p>
      </section>
    );
  }

  const totalClicks = countries.reduce((sum, c) => sum + c.clicks, 0);
  const totalPosition = weightedAveragePosition(countries);

  return (
    <SelectableCountryTable
      caption="Cliques e posição média no Search Console por país (não é a posição monitorada)"
      columns={["Cliques", "Participação", "Posição média (GSC)"]}
      selected={selected}
      onSelectedChange={onSelectedChange}
      totalCells={
        <>
          <TableCell className="text-right text-indigo-600 tabular-nums dark:text-indigo-400">
            {numberFormat.format(totalClicks)}
          </TableCell>
          <TableCell className="text-right tabular-nums">
            {totalClicks > 0 ? "100%" : "—"}
          </TableCell>
          <TableCell className="text-right tabular-nums">
            {formatDecimal(totalPosition)}
          </TableCell>
        </>
      }
      rows={countries.map((c) => ({
        key: c.country,
        region: formatRegion(c.country),
        cells: (
          <>
            <TableCell className="text-right text-indigo-600 tabular-nums dark:text-indigo-400">
              {numberFormat.format(c.clicks)}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {totalClicks > 0
                ? formatDecimal((c.clicks / totalClicks) * 100, "%")
                : "—"}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {formatDecimal(c.averagePosition)}
            </TableCell>
          </>
        ),
      }))}
    />
  );
}
