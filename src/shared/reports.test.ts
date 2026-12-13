import { describe, expect, it } from "vitest";
import { exportReportCsv, type ReportPage } from "./reports";

const TOTAL = 30_000;
const columns = [
  { header: "id", value: (r: { id: number }) => r.id },
  { header: "nome", value: (r: { id: number }) => `a,"${r.id}"` },
];

function source(total: number | null, shift = false) {
  return async (
    cursor: string | null,
    size: number,
  ): Promise<ReportPage<{ id: number }>> => {
    const start = cursor ? Number(cursor) : 0;
    // `shift` re-sends the last row of the previous page, like offset paging
    // over a source that gained a row.
    const from = shift && start > 0 ? start - 1 : start;
    const end = Math.min(from + size, TOTAL);
    const rows = Array.from({ length: end - from }, (_, i) => ({
      id: from + i,
    }));
    return { rows, nextCursor: end < TOTAL ? String(end) : null, total };
  };
}

async function run(opts: {
  total: number | null;
  shift?: boolean;
  maxRows?: number;
}) {
  let lines = 0;
  let first = true;
  let maxChunk = 0;
  const ids = new Set<string>();
  const summary = await exportReportCsv({
    columns,
    getKey: (r) => String(r.id),
    fetchPage: source(opts.total, opts.shift),
    maxRows: opts.maxRows,
    onChunk: (csv) => {
      maxChunk = Math.max(maxChunk, csv.length);
      const skip = first;
      first = false;
      for (const line of csv.split("\r\n").slice(skip ? 1 : 0)) {
        if (line) {
          lines++;
          ids.add(line.split(",")[0]);
        }
      }
    },
  });
  return { summary, lines, ids, maxChunk };
}

describe("exportReportCsv", () => {
  it("exports 30k rows without loss or duplication, one page at a time", async () => {
    const { summary, lines, ids, maxChunk } = await run({
      total: TOTAL,
      shift: true,
    });
    expect(summary).toMatchObject({
      rowCount: TOTAL,
      truncated: false,
      notice: null,
    });
    expect(lines).toBe(TOTAL);
    expect(ids.size).toBe(TOTAL);
    expect(maxChunk).toBeLessThan(100_000);
  });

  it("flags truncation as possibly incomplete when the source has no total", async () => {
    const { summary, lines } = await run({ total: null, maxRows: 10_000 });
    expect(lines).toBe(10_000);
    expect(summary.truncated).toBe(true);
    expect(summary.notice).toContain("incompleto");
  });

  it("flags truncation when a final page exceeds maxRows even without a next cursor", async () => {
    const summary = await exportReportCsv({
      columns,
      getKey: (r: { id: number }) => String(r.id),
      maxRows: 2,
      fetchPage: async () => ({
        rows: [{ id: 1 }, { id: 2 }, { id: 3 }],
        nextCursor: null,
        total: null,
      }),
      onChunk: () => {},
    });
    expect(summary.rowCount).toBe(2);
    expect(summary.truncated).toBe(true);
    expect(summary.notice).toContain("incompleto");
  });
});
