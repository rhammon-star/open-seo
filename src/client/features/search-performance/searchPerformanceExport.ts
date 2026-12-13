import { toast } from "sonner";
import type {
  Report,
  SearchPerformanceTableRow,
} from "@/client/features/search-performance/SearchPerformanceColumns";
import { normalizeExportValue, type CsvValue } from "@/client/lib/csv";
import { downloadFile } from "@/client/lib/download";
import { exportRows } from "@/client/lib/exportRows";
import { captureClientEvent } from "@/client/lib/posthog";
import { exportReportCsv, type ReportPage } from "@/shared/reports";
import type { SearchPerformanceTableDimension } from "@/types/schemas/search-performance";

export type ExportTarget = "csv" | "sheets";

type ExportTable = { filename: string; headers: string[]; rows: CsvValue[][] };

function strikingExportTable(report: Report): ExportTable {
  const stamp = `${report.range.startDate}-to-${report.range.endDate}`;
  return {
    filename: `search-performance-striking-distance-${stamp}`,
    headers: ["Consulta", "Página", "Impressões", "Cliques", "Posição"],
    rows: report.strikingDistance.map((row) => [
      row.query,
      row.page,
      row.impressions,
      row.clicks,
      row.position,
    ]),
  };
}

function dimensionExportColumns(
  dimension: SearchPerformanceTableDimension,
  showPosition: boolean,
): Array<{
  header: string;
  value: (row: SearchPerformanceTableRow) => CsvValue;
}> {
  return [
    {
      header: dimension === "page" ? "Página" : "Consulta",
      value: (row) => row.key,
    },
    { header: "Cliques", value: (row) => row.clicks },
    { header: "Impressões", value: (row) => row.impressions },
    {
      // CTR is a 0-1 ratio; exports keep two decimals, which would turn 0.0234
      // into 0.02. As a percentage the same precision reads 2.34.
      header: "CTR (%)",
      value: (row) => Math.round(row.ctr * 10_000) / 100,
    },
    ...(showPosition
      ? [
          {
            header: "Posição",
            value: (row: SearchPerformanceTableRow) => row.position,
          },
        ]
      : []),
  ];
}

function dimensionExportFilename(
  dimension: SearchPerformanceTableDimension,
  stamp: string,
): string {
  return `search-performance-${dimension === "page" ? "pages" : "queries"}-${stamp}`;
}

function dimensionExportTable(
  dimension: SearchPerformanceTableDimension,
  rows: SearchPerformanceTableRow[],
  stamp: string,
  showPosition: boolean,
): ExportTable {
  const columns = dimensionExportColumns(dimension, showPosition);
  return {
    filename: dimensionExportFilename(dimension, stamp),
    headers: columns.map((column) => column.header),
    rows: rows.map((row) => columns.map((column) => column.value(row))),
  };
}

function runExport(table: ExportTable, target: ExportTarget): Promise<void> {
  return exportRows({
    format: target,
    feature: "search_performance",
    ...table,
  });
}

export function exportStriking(
  report: Report,
  target: ExportTarget,
): Promise<void> {
  return runExport(strikingExportTable(report), target);
}

/** Export the full queries/pages dataset: CSV walks GSC with `startRow`/`rowLimit`
 *  via `exportReportCsv` (bounded memory, deduplicated, truncation notice);
 *  Sheets exports the default single page. */
export async function exportDimension(params: {
  dimension: SearchPerformanceTableDimension;
  range: Report["range"];
  target: ExportTarget;
  showPosition: boolean;
  fetchPage: (paging?: {
    startRow?: number;
    rowLimit?: number;
  }) => Promise<SearchPerformanceTableRow[]>;
}): Promise<void> {
  if (params.target === "csv") {
    await exportDimensionCsv(
      params.dimension,
      params.range,
      params.showPosition,
      (startRow, rowLimit) => params.fetchPage({ startRow, rowLimit }),
    );
    return;
  }
  const rows = await params.fetchPage();
  const stamp = `${params.range.startDate}-to-${params.range.endDate}`;
  await runExport(
    dimensionExportTable(params.dimension, rows, stamp, params.showPosition),
    params.target,
  );
}

const CSV_EXPORT_PAGE_SIZE = 5_000;

/** Paged CSV export of the whole queries/pages dataset: walks GSC with
 *  `startRow`/`rowLimit`, one page in memory at a time, and tells the user when
 *  the row cap was hit (GSC reports no total). */
async function exportDimensionCsv(
  dimension: SearchPerformanceTableDimension,
  range: Report["range"],
  showPosition: boolean,
  fetchPage: (
    startRow: number,
    rowLimit: number,
  ) => Promise<SearchPerformanceTableRow[]>,
): Promise<void> {
  const filename = dimensionExportFilename(
    dimension,
    `${range.startDate}-to-${range.endDate}`,
  );
  const columns = dimensionExportColumns(dimension, showPosition);
  const chunks: string[] = [];
  const summary = await exportReportCsv<SearchPerformanceTableRow>({
    columns: columns.map((column) => ({
      header: column.header,
      value: (row) => normalizeExportValue(column.value(row)),
    })),
    getKey: (row) => row.key,
    pageSize: CSV_EXPORT_PAGE_SIZE,
    fetchPage: async (
      cursor,
      pageSize,
    ): Promise<ReportPage<SearchPerformanceTableRow>> => {
      const startRow = cursor ? Number(cursor) : 0;
      const rows = await fetchPage(startRow, pageSize);
      return {
        rows,
        nextCursor:
          rows.length >= pageSize ? String(startRow + rows.length) : null,
        total: null,
      };
    },
    onChunk: (csv) => {
      chunks.push(csv);
    },
  });
  if (summary.rowCount === 0) {
    toast.error("Nenhum dado para exportar");
    return;
  }
  downloadFile(chunks.join(""), `${filename}.csv`, "text/csv");
  captureClientEvent("data:export", {
    source_feature: "search_performance",
    format: "csv",
    result_count: summary.rowCount,
  });
  if (summary.notice) toast.warning(summary.notice);
}
