import { describe, expect, it, vi } from "vitest";
import { exportDimension } from "./searchPerformanceExport";
import type { SearchPerformanceTableRow } from "./SearchPerformanceColumns";

const { downloadFile, captureClientEvent, toastError, toastWarning } =
  vi.hoisted(() => ({
    downloadFile:
      vi.fn<(content: string, filename: string, mime: string) => void>(),
    captureClientEvent: vi.fn(),
    toastError: vi.fn(),
    toastWarning: vi.fn(),
  }));

vi.mock("@/client/lib/download", () => ({ downloadFile }));
vi.mock("@/client/lib/posthog", () => ({ captureClientEvent }));
vi.mock("sonner", () => ({
  toast: { error: toastError, warning: toastWarning, success: vi.fn() },
}));

const RANGE = {
  startDate: "2026-01-01",
  endDate: "2026-01-28",
  prevStartDate: "2025-12-04",
  prevEndDate: "2025-12-31",
};

function makeRow(index: number): SearchPerformanceTableRow {
  return {
    key: index === 0 ? "=SUM(A1)" : `query-${index}`,
    clicks: index,
    impressions: index * 10,
    ctr: 0.02345,
    position: 4.567,
  };
}

describe("exportDimension (csv)", () => {
  it("paginates 30k GSC rows without loss or duplication and sanitizes cells", async () => {
    const TOTAL = 30_000;
    const calls: Array<{ startRow: number; rowLimit: number }> = [];

    await exportDimension({
      dimension: "query",
      range: RANGE,
      target: "csv",
      showPosition: true,
      fetchPage: async (paging) => {
        const startRow = paging?.startRow ?? 0;
        const rowLimit = paging?.rowLimit ?? 0;
        calls.push({ startRow, rowLimit });
        // Simulate GSC offset shift repeating the last row of the previous page.
        const from = startRow > 0 ? startRow - 1 : 0;
        const end = Math.min(from + rowLimit, TOTAL);
        return Array.from({ length: Math.max(0, end - from) }, (_, i) =>
          makeRow(from + i),
        );
      },
    });

    expect(calls[0]).toEqual({ startRow: 0, rowLimit: 5_000 });
    expect(calls[1]).toEqual({ startRow: 5_000, rowLimit: 5_000 });
    expect(downloadFile).toHaveBeenCalledTimes(1);

    const [csv, filename, mime] = downloadFile.mock.calls[0];
    expect(filename).toBe(
      "search-performance-queries-2026-01-01-to-2026-01-28.csv",
    );
    expect(mime).toBe("text/csv");

    const lines = csv.split("\r\n").filter(Boolean);
    expect(lines[0]).toBe("Consulta,Cliques,Impressões,CTR (%),Posição");
    expect(lines[1]).toBe("'=SUM(A1),0,0,2.35,4.57");

    const dataLines = lines.slice(1);
    expect(dataLines).toHaveLength(TOTAL);
    expect(new Set(dataLines.map((line) => line.split(",")[0])).size).toBe(
      TOTAL,
    );
    expect(captureClientEvent).toHaveBeenCalledWith("data:export", {
      source_feature: "search_performance",
      format: "csv",
      result_count: TOTAL,
    });
    expect(toastWarning).not.toHaveBeenCalled();
  });

  it("warns when hitting the 50k cap on a GSC source with no total", async () => {
    await exportDimension({
      dimension: "page",
      range: RANGE,
      target: "csv",
      showPosition: false,
      fetchPage: async (paging) => {
        const startRow = paging?.startRow ?? 0;
        const rowLimit = paging?.rowLimit ?? 0;
        return Array.from({ length: rowLimit }, (_, i) =>
          makeRow(startRow + i),
        );
      },
    });

    const [csv, filename] = downloadFile.mock.calls[0];
    expect(filename).toBe(
      "search-performance-pages-2026-01-01-to-2026-01-28.csv",
    );
    const lines = csv.split("\r\n").filter(Boolean);
    expect(lines[0]).toBe("Página,Cliques,Impressões,CTR (%)");
    expect(lines.length - 1).toBe(50_000);
    expect(toastWarning).toHaveBeenCalledWith(
      expect.stringContaining("incompleto"),
    );
  });

  it("reports empty results without downloading", async () => {
    await exportDimension({
      dimension: "query",
      range: RANGE,
      target: "csv",
      showPosition: true,
      fetchPage: async () => [],
    });

    expect(toastError).toHaveBeenCalledTimes(1);
    expect(downloadFile).not.toHaveBeenCalled();
    expect(captureClientEvent).not.toHaveBeenCalled();
  });
});
