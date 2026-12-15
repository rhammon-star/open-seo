import { useState } from "react";
import { sort } from "remeda";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import type { ColumnDef } from "@tanstack/react-table";
import { DataTable, useDataTable } from "@/client/components/table/DataTable";
import type { AiBrandSummary } from "@/shared/ai-visibility";
import { DomainFavicon } from "./DomainFavicon";
import { aiRate } from "./shared";

// Your brand plus the top three competitors.
const VISIBLE_BRANDS = 4;

function rateColumn(
  key: "mentions" | "citations",
  header: string,
): ColumnDef<AiBrandSummary> {
  return {
    id: key,
    header,
    accessorFn: (brand) =>
      brand.answers > 0 ? (brand[key] / brand.answers) * 100 : null,
    meta: { cellClassName: "tabular-nums", filter: { kind: "number" } },
    cell: ({ row: { original: brand } }) => (
      <span title={`${brand[key]} de ${brand.answers} respostas`}>
        {aiRate(brand[key], brand.answers)}
        {brand.answers > 0 && (
          <p className="text-xs text-muted-foreground">
            {brand[key]} de {brand.answers}
          </p>
        )}
      </span>
    ),
  };
}

const columns: ColumnDef<AiBrandSummary>[] = [
  {
    accessorKey: "name",
    header: "Marca",
    cell: ({ row: { original: brand } }) => (
      <span className="flex items-center gap-2">
        <DomainFavicon domain={brand.domain} />
        {brand.name}
        {brand.own && (
          <Badge variant="secondary" size="sm">
            Você
          </Badge>
        )}
      </span>
    ),
  },
  rateColumn("mentions", "Mencionada"),
  rateColumn("citations", "Citada"),
];

export function PromptSummary({ summaries }: { summaries: AiBrandSummary[] }) {
  const [expanded, setExpanded] = useState(false);
  // Most-mentioned competitors first, so the collapsed table shows the ones that matter.
  const ranked = sort(
    summaries,
    (a, b) =>
      Number(b.own) - Number(a.own) ||
      b.mentions - a.mentions ||
      b.citations - a.citations,
  );
  const visible = expanded ? ranked : ranked.slice(0, VISIBLE_BRANDS);
  const hiddenCount = ranked.length - visible.length;
  const table = useDataTable({
    data: visible,
    columns,
    withSorting: true,
    withFilters: true,
    getRowId: (brand) => brand.domain,
  });
  return (
    <div className="overflow-hidden rounded-lg border bg-card border-border">
      <h2 className="border-b px-4 py-2 text-sm font-medium border-border">
        Comparação de marcas
      </h2>
      <DataTable
        table={table}
        searchPlaceholder="Buscar marca"
        empty={{ title: "Sem evidência de marca" }}
      />
      {hiddenCount > 0 && (
        <div className="border-t px-4 py-2 border-border">
          <Button
            variant="link"
            size="xs"
            className="h-auto px-0 text-muted-foreground hover:text-foreground"
            onClick={() => setExpanded(true)}
          >
            Mostrar mais {hiddenCount}
          </Button>
        </div>
      )}
    </div>
  );
}
