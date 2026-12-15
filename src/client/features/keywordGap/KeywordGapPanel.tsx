import { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { DataTable, useDataTable } from "@/client/components/table/DataTable";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { Info } from "lucide-react";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import { Card } from "@/client/components/ui/card";
import { Input } from "@/client/components/ui/input";
import { QueryError } from "@/client/components/QueryState";
import { getKeywordGapReport } from "@/serverFunctions/keywordGap";
import {
  GAP_CELL_STATUS_LABELS,
  GAP_DEVICE_LABELS,
  GAP_FILTER_LABELS,
  GAP_SAMPLE_STATUS_LABELS,
  GAP_SOURCE_LABELS,
} from "@/shared/keywordGap";
import {
  KEYWORD_GAP_DEVICES,
  KEYWORD_GAP_FILTERS,
  type KeywordGapCell,
  type KeywordGapDevice,
  type KeywordGapFilter,
  type KeywordGapReport,
  type KeywordGapRow,
} from "@/types/schemas/keywordGap";

function parseDomains(raw: string): string[] {
  return raw
    .split(/[\s,;]+/)
    .map((d) => d.trim())
    .filter(Boolean)
    .slice(0, 5);
}

function CellText({ cell }: { cell: KeywordGapCell }) {
  if (cell.position === null) {
    return (
      <span className="text-muted-foreground">
        {GAP_CELL_STATUS_LABELS[cell.status]}
      </span>
    );
  }
  return (
    <span title={cell.url ?? undefined}>
      #{cell.position}
      {cell.source ? (
        <span className="text-muted-foreground">
          {" "}
          ({GAP_SOURCE_LABELS[cell.source]})
        </span>
      ) : null}
    </span>
  );
}

const targetCell = (
  report: KeywordGapReport,
  row: KeywordGapRow,
): KeywordGapCell => ({
  domain: report.targetDomain ?? "",
  status: row.targetStatus,
  position: row.targetPosition,
  url: row.targetUrl,
  source: row.targetSource,
});

function cellColumn(
  id: string,
  header: string,
  cellOf: (row: KeywordGapRow) => KeywordGapCell | undefined,
): ColumnDef<KeywordGapRow> {
  return {
    id,
    header,
    // Unranked cells have no position, so they sort last and drop out of ranges.
    accessorFn: (row) => cellOf(row)?.position ?? null,
    meta: { filter: { kind: "number" } },
    cell: ({ row }) => {
      const cell = cellOf(row.original);
      return cell ? <CellText cell={cell} /> : null;
    },
  };
}

function KeywordGapTable({ report }: { report: KeywordGapReport }) {
  const columns = useMemo<ColumnDef<KeywordGapRow>[]>(
    () => [
      { accessorKey: "keyword", header: "Palavra-chave" },
      {
        id: "category",
        header: "Tipo",
        accessorFn: (row) => GAP_FILTER_LABELS[row.category],
        meta: { filter: { kind: "select" } },
      },
      {
        accessorKey: "searchVolume",
        header: "Volume",
        meta: { filter: { kind: "number" } },
        cell: ({ row }) => row.original.searchVolume ?? "-",
      },
      cellColumn("target", "Você", (row) => targetCell(report, row)),
      ...report.competitorDomains.map((domain, i) =>
        cellColumn(`rival:${domain}`, domain, (row) => row.rivals[i]),
      ),
    ],
    [report],
  );
  const table = useDataTable({
    data: report.items,
    columns,
    withSorting: true,
    withFilters: true,
    getRowId: (row) => row.keyword,
  });
  return (
    <DataTable
      table={table}
      searchPlaceholder="Buscar palavra-chave"
      empty={{ title: "Nenhuma lacuna encontrada" }}
    />
  );
}

export function KeywordGapPanel({ projectId }: { projectId: string }) {
  const [rivalsInput, setRivalsInput] = useState("");
  const [gapFilter, setGapFilter] = useState<KeywordGapFilter>("all");
  const [device, setDevice] = useState<KeywordGapDevice>("all");
  // Paid DataForSEO collection only runs after an explicit click.
  const [fetchRun, setFetchRun] = useState(0);
  const rivals = parseDomains(rivalsInput);

  const query = useQuery({
    queryKey: [
      "keyword-gap",
      projectId,
      rivals.join(","),
      gapFilter,
      device,
      fetchRun,
    ],
    queryFn: () =>
      getKeywordGapReport({
        data: {
          projectId,
          competitorDomains: rivals.length > 0 ? rivals : undefined,
          gapFilter,
          device,
          allowDataforseoFetch: fetchRun > 0,
        },
      }),
    staleTime: 5 * 60_000,
  });
  const report = query.data;

  return (
    <Card className="gap-3 p-4">
      <div>
        <h2 className="text-lg font-semibold">Lacunas de palavras-chave</h2>
        <p className="text-sm text-muted-foreground">
          Compare seu domínio com pelo menos 2 rivais no mesmo mercado, idioma e
          dispositivo.
        </p>
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <Input
          className="max-w-md"
          placeholder="rival1.com, rival2.com (vazio usa os concorrentes do projeto)"
          value={rivalsInput}
          onChange={(e) => setRivalsInput(e.target.value)}
        />
        <select
          aria-label="Filtro"
          className="h-9 rounded-md border bg-background px-2 text-sm"
          value={gapFilter}
          onChange={(e) =>
            setGapFilter(
              z.enum(KEYWORD_GAP_FILTERS).catch("all").parse(e.target.value),
            )
          }
        >
          {KEYWORD_GAP_FILTERS.map((f) => (
            <option key={f} value={f}>
              {GAP_FILTER_LABELS[f]}
            </option>
          ))}
        </select>
        <select
          aria-label="Dispositivo"
          className="h-9 rounded-md border bg-background px-2 text-sm"
          value={device}
          onChange={(e) =>
            setDevice(
              z.enum(KEYWORD_GAP_DEVICES).catch("all").parse(e.target.value),
            )
          }
        >
          {KEYWORD_GAP_DEVICES.map((d) => (
            <option key={d} value={d}>
              {GAP_DEVICE_LABELS[d]}
            </option>
          ))}
        </select>
        <Button
          variant="outline"
          disabled={query.isFetching}
          onClick={() => setFetchRun((n) => n + 1)}
        >
          Atualizar com DataForSEO (consome créditos)
        </Button>
      </div>

      {query.isError ? (
        <QueryError
          error={query.error}
          fallback="Falha ao comparar lacunas."
          onRetry={() => void query.refetch()}
          isRetrying={query.isFetching}
        />
      ) : null}
      {query.isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando...</p>
      ) : null}

      {report ? (
        <>
          <div className="flex flex-wrap gap-2 text-sm">
            {report.domainProfiles.map((p) => (
              <Badge key={p.domain} variant="outline">
                {p.domain}: {GAP_SAMPLE_STATUS_LABELS[p.sampleStatus]} (
                {p.loadedKeywordsCount}
                {p.totalAvailableCount !== null
                  ? `/${p.totalAvailableCount}`
                  : ""}
                )
              </Badge>
            ))}
          </div>
          {report.limitations.map((l) => (
            <Alert key={l} variant="info">
              <Info />
              <AlertDescription className="text-foreground">
                {l}
              </AlertDescription>
            </Alert>
          ))}
          {report.items.length > 0 ? (
            <KeywordGapTable report={report} />
          ) : report.hasMinimumCompetitors ? (
            <p className="text-sm text-muted-foreground">
              Nenhuma lacuna encontrada com os dados coletados.
            </p>
          ) : null}
        </>
      ) : null}
    </Card>
  );
}
