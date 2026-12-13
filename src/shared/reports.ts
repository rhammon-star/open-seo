// Paged, incremental export for tabular report sources. Memory stays bounded
// to one page: rows are turned into CSV text per page and handed to the caller
// as they arrive, never accumulated.

const REPORT_EXPORT_PAGE_SIZE = 1_000;
const REPORT_EXPORT_MAX_ROWS = 50_000;

export type ReportPage<Row> = {
  rows: Row[];
  /** Opaque cursor for the next page, or null when the source is exhausted. */
  nextCursor: string | null;
  /** Total rows in the source, or null when the source does not know it. */
  total: number | null;
};

type ReportExportSummary = {
  rowCount: number;
  /** True when the export stopped at the row cap with more data available. */
  truncated: boolean;
  /** Human-readable notice for the user, or null when the export is complete. */
  notice: string | null;
};

function csvCell(value: unknown): string {
  const text =
    typeof value === "string"
      ? value
      : typeof value === "number" || typeof value === "boolean"
        ? String(value)
        : "";
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/**
 * Walks `fetchPage` from the first page to the end (or `maxRows`), calling
 * `onChunk` with CSV text per page. Rows are keyed by `getKey`; a repeated key
 * (an unstable source shifting under offset paging) is skipped, so the output
 * never contains duplicates. Returns the summary, including a truncation
 * notice: when the source gives no total, hitting the cap is reported as
 * "possibly incomplete" rather than silently dropped.
 */
export async function exportReportCsv<Row>(params: {
  columns: { header: string; value: (row: Row) => unknown }[];
  getKey: (row: Row) => string;
  fetchPage: (
    cursor: string | null,
    pageSize: number,
  ) => Promise<ReportPage<Row>>;
  onChunk: (csv: string) => void | Promise<void>;
  pageSize?: number;
  maxRows?: number;
}): Promise<ReportExportSummary> {
  const pageSize = params.pageSize ?? REPORT_EXPORT_PAGE_SIZE;
  const maxRows = params.maxRows ?? REPORT_EXPORT_MAX_ROWS;
  const seen = new Set<string>();
  let cursor: string | null = null;
  let total: number | null = null;
  let hasMore = false;

  await params.onChunk(
    `${params.columns.map((c) => csvCell(c.header)).join(",")}\r\n`,
  );

  do {
    const page: ReportPage<Row> = await params.fetchPage(
      cursor,
      Math.min(pageSize, maxRows - seen.size),
    );
    total = page.total ?? total;
    let chunk = "";
    let hitCapInPage = false;
    for (const row of page.rows) {
      const key = params.getKey(row);
      if (seen.has(key)) continue;
      if (seen.size >= maxRows) {
        hitCapInPage = true;
        break;
      }
      seen.add(key);
      chunk += `${params.columns.map((c) => csvCell(c.value(row))).join(",")}\r\n`;
    }
    if (chunk) await params.onChunk(chunk);
    cursor = page.nextCursor;
    hasMore = hitCapInPage || cursor !== null;
  } while (hasMore && seen.size < maxRows);

  const truncated = hasMore;
  let notice: string | null = null;
  if (truncated) {
    notice =
      total === null
        ? `Exportação limitada a ${maxRows} linhas; a fonte não informa o total, então o resultado pode estar incompleto.`
        : `Exportação limitada a ${maxRows} de ${total} linhas.`;
  }
  return { rowCount: seen.size, truncated, notice };
}
