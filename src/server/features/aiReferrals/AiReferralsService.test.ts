import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeGa4Connection } from "@/server/features/ga4/services/ga4-test-fixtures";
import type {
  Ga4RunReportRequest,
  Ga4RunReportResponse,
} from "@/server/lib/ga4Client";
import { Ga4ReportError } from "@/server/lib/ga4Errors";
import { AiReferralsService } from "./AiReferralsService";

const mocks = vi.hoisted(() => ({
  getByProjectId: vi.fn(),
  runReport: vi.fn<(req: Ga4RunReportRequest) => Ga4RunReportResponse>(),
}));

vi.mock("@/server/features/ga4/repositories/Ga4ConnectionRepository", () => ({
  Ga4ConnectionRepository: { getByProjectId: mocks.getByProjectId },
}));
vi.mock("@/server/lib/ga4Client", () => ({
  createGa4DataClient: () => ({ runReport: mocks.runReport }),
}));

function row(dimension: string[], values: number[]) {
  return {
    dimensionValues: dimension.map((value) => ({ value })),
    metricValues: values.map((value) => ({ value: String(value) })),
  };
}

// Metric order: sessions, engagedSessions, keyEvents, transactions, revenue.
function mockReports(opts: { transactions: number; purchaseEvents: number }) {
  mocks.runReport.mockImplementation((req: Ga4RunReportRequest) => {
    const dimension = req.dimensions[0]?.name;
    if (req.metrics[0]?.name === "eventCount") {
      return {
        rows: opts.purchaseEvents ? [row([], [opts.purchaseEvents])] : [],
      };
    }
    if (dimension === "sessionSource") {
      return {
        rows: [
          row(["chatgpt.com"], [30, 20, 5, 0, 0]),
          row(["chat.openai.com"], [10, 6, 1, 0, 0]),
          row(["perplexity.ai"], [5, 3, 0, 0, 0]),
        ],
      };
    }
    if (dimension === "landingPage") {
      return { rows: [row(["/produto"], [45, 29, 6, 0, 0])] };
    }
    return {
      rows: [
        row([], [1000, 700, 50, opts.transactions, opts.transactions * 100]),
      ],
    };
  });
}

describe("AiReferralsService", () => {
  beforeEach(() => {
    mocks.getByProjectId.mockResolvedValue(makeGa4Connection());
  });

  it("groups chatgpt.com and chat.openai.com into one assistant", async () => {
    mockReports({ transactions: 0, purchaseEvents: 0 });
    const result = await AiReferralsService.getAiReferrals({
      projectId: "project_1",
    });

    expect(result.assistants.map((a) => [a.name, a.sessions])).toEqual([
      ["ChatGPT", 40],
      ["Perplexity", 5],
    ]);
    expect(result.totals.shareOfSessions).toBeCloseTo(0.045);
  });

  it("alerts on missing purchase when key events exist without transactions", async () => {
    mockReports({ transactions: 0, purchaseEvents: 0 });
    const result = await AiReferralsService.getAiReferrals({
      projectId: "project_1",
    });

    expect(result.health.alerts).toEqual([
      "no_purchase_event",
      "key_events_without_transactions",
    ]);
  });

  it("does not alert when purchases are recorded", async () => {
    mockReports({ transactions: 12, purchaseEvents: 12 });
    const result = await AiReferralsService.getAiReferrals({
      projectId: "project_1",
    });

    expect(result.health.alerts).toEqual([]);
  });

  it("orders the purchase report by its requested metric", async () => {
    mockReports({ transactions: 12, purchaseEvents: 12 });

    await AiReferralsService.getAiReferrals({ projectId: "project_1" });

    const purchaseRequest = mocks.runReport.mock.calls
      .map(([request]) => request)
      .find((request) => request.metrics[0]?.name === "eventCount");
    expect(purchaseRequest?.orderBys).toEqual([
      { metric: { metricName: "eventCount" }, desc: true },
    ]);
  });

  it("rejects a project without a GA4 connection", async () => {
    mocks.getByProjectId.mockResolvedValue(null);

    await expect(
      AiReferralsService.getAiReferrals({ projectId: "other_project" }),
    ).rejects.toBeInstanceOf(Ga4ReportError);
    expect(mocks.getByProjectId).toHaveBeenCalledWith("other_project");
    expect(mocks.runReport).not.toHaveBeenCalled();
  });
});
