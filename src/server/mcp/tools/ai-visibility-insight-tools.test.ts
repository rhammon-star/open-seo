import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  generateAiVisibilityReportTool,
  getAiCitationOpportunitiesTool,
  getAiVisibilityShareTool,
} from "./ai-visibility-insight-tools";
import { makeToolContext, textContent } from "./tool-test-support";

/** The validated payload, as text-only MCP clients also receive it. */
function payload(result: { content?: Array<{ type: string; text?: string }> }) {
  const parsed: unknown = JSON.parse(textContent(result).split("\n").at(-1) ?? "");
  return parsed;
}

const mocks = vi.hoisted(() => ({
  authorize: vi.fn(),
  service: {
    getShare: vi.fn(),
    getOpportunities: vi.fn(),
    generateReport: vi.fn(),
  },
}));
vi.mock("cloudflare:workers", () => ({ env: {}, waitUntil: vi.fn() }));
vi.mock("@/server/features/projects/services/ProjectService", () => ({
  ProjectService: { getProjectForOrganization: mocks.authorize },
}));
vi.mock("@/server/features/ai-visibility/services/AiVisibilityService", () => ({
  AiVisibilityService: mocks.service,
}));

const projectId = "00000000-0000-4000-8000-000000000001";
const context = makeToolContext();
const brand = (name: string, own = false) => ({
  name,
  domain: `${name}.com`,
  own,
  mentions: 1,
  citations: 0,
  presenceRate: 50,
  citationRate: 0,
  mentionShare: 50,
  citationShare: null,
});
const group = {
  key: "chatgpt",
  label: "ChatGPT",
  answers: 2,
  noAnswer: 0,
  failed: 0,
  totalMentions: 2,
  totalCitations: 0,
  brands: Array.from({ length: 12 }, (_, i) => brand(`b${i}`, i === 0)),
};
const opportunity = {
  promptId: "p",
  promptText: "melhor jaleco?",
  topic: "jalecos",
  answers: 1,
  answered: 2,
  engines: ["chatgpt"],
  action: "create",
  targetUrl: null,
  sources: [{ url: "https://x.com/a", domain: "x.com", title: null, brand: "X", answers: 1 }],
  evidence: [{ observationId: "o", engine: "chatgpt", createdAt: "2026-12-01" }],
  plannedTopic: null,
};

beforeEach(() => {
  mocks.authorize.mockResolvedValue({ id: projectId, domain: "example.com" });
  mocks.service.getShare.mockResolvedValue({
    days: 28,
    groupBy: "engine",
    start: "s",
    end: "e",
    total: group,
    groups: [group],
    runs: [],
  });
  mocks.service.getOpportunities.mockResolvedValue({
    days: 28,
    start: "s",
    end: "e",
    answered: 2,
    topics: [],
    rows: Array.from({ length: 25 }, () => opportunity),
  });
  mocks.service.generateReport.mockResolvedValue({
    reportId: "r",
    title: "Visibilidade em IA",
    created: true,
  });
});

describe("AI visibility insight tools", () => {
  it("refuses a project of another organization before reading", async () => {
    mocks.authorize.mockResolvedValue(null);
    await expect(
      getAiVisibilityShareTool.handler(
        { projectId, days: 28, groupBy: "engine" },
        context,
      ),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      getAiCitationOpportunitiesTool.handler({ projectId, days: 28 }, context),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      generateAiVisibilityReportTool.handler({ projectId, days: 28 }, context),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mocks.service.getShare).not.toHaveBeenCalled();
    expect(mocks.service.getOpportunities).not.toHaveBeenCalled();
    expect(mocks.service.generateReport).not.toHaveBeenCalled();
  });

  it("reads brand share with at most 10 brands per group", async () => {
    const result = await getAiVisibilityShareTool.handler(
      { projectId, days: 28, groupBy: "engine" },
      context,
    );
    expect(payload(result)).toMatchObject({
      data: { total: { brands: group.brands.slice(0, 10) } },
    });
  });

  it("lists up to 20 citation opportunities and reports the full count", async () => {
    const result = await getAiCitationOpportunitiesTool.handler(
      { projectId, days: 28 },
      context,
    );
    expect(payload(result)).toMatchObject({
      data: { totalCount: 25, rows: Array.from({ length: 20 }, () => ({})) },
    });
  });

  it("generates the report as the authenticated user of the organization", async () => {
    await generateAiVisibilityReportTool.handler({ projectId, days: 7 }, context);
    expect(mocks.service.generateReport).toHaveBeenCalledExactlyOnceWith({
      projectId,
      days: 7,
      organizationId: "org_123",
      userId: "user_123",
    });
  });
});
