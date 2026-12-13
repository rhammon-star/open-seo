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

const number = new Intl.NumberFormat("pt-BR");

/**
 * Tabela por país do Search Console com seleção controlada pelo painel.
 * A posição aqui é a média do Search Console, não a posição monitorada.
 */
export function CountriesTable({
  countries,
  selected,
  onSelectedChange,
}: {
  countries: SearchOverview["countries"];
  selected: ReadonlySet<string>;
  onSelectedChange: (selected: Set<string>) => void;
}) {
  if (countries.length === 0) {
    return (
      <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
        Sem dados de países no período.
      </p>
    );
  }
  const total = countries.reduce((sum, c) => sum + c.clicks, 0);
  const allSelected = countries.every((c) => selected.has(c.country));
  const toggle = (country: string) => {
    const next = new Set(selected);
    if (!next.delete(country)) next.add(country);
    onSelectedChange(next);
  };

  return (
    <Table>
      <TableCaption className="sr-only">
        Cliques por país no Search Console
      </TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead className="w-8">
            <Checkbox
              aria-label="Selecionar todos os países"
              checked={allSelected}
              onCheckedChange={(checked) =>
                onSelectedChange(
                  checked
                    ? new Set(countries.map((c) => c.country))
                    : new Set(),
                )
              }
            />
          </TableHead>
          <TableHead>País</TableHead>
          <TableHead className="text-right">Cliques</TableHead>
          <TableHead className="text-right">Participação</TableHead>
          <TableHead className="text-right">Posição média (GSC)</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {countries.map((c) => (
          <TableRow key={c.country}>
            <TableCell>
              <Checkbox
                aria-label={`Selecionar ${c.country}`}
                checked={selected.has(c.country)}
                onCheckedChange={() => toggle(c.country)}
              />
            </TableCell>
            <TableCell>{c.country}</TableCell>
            <TableCell className="text-right">
              {number.format(c.clicks)}
            </TableCell>
            <TableCell className="text-right">
              {total > 0
                ? `${((c.clicks / total) * 100).toFixed(1).replace(".", ",")}%`
                : "—"}
            </TableCell>
            <TableCell className="text-right">
              {c.averagePosition === null
                ? "—"
                : c.averagePosition.toFixed(1).replace(".", ",")}
            </TableCell>
          </TableRow>
        ))}
        <TableRow>
          <TableCell />
          <TableCell className="font-medium">Total</TableCell>
          <TableCell className="text-right font-medium">
            {number.format(total)}
          </TableCell>
          <TableCell colSpan={2} />
        </TableRow>
      </TableBody>
    </Table>
  );
}
