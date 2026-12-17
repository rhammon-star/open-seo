import type { InStatement } from "@libsql/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GscNotConnectedError } from "@/server/lib/gscErrors";
import { ActionPlanService } from "./actionPlanService";

const { testDb, sources } = await vi.hoisted(async () => {
  const { createAiVisibilityTestDb } =
    await import("@/server/features/ai-visibility/aiVisibilityTestDb");
  return {
    testDb: await createAiVisibilityTestDb(),
    sources: {
      paths: vi.fn(),
      weekly: vi.fn(),
      opportunities: vi.fn(),
      cannibalization: vi.fn(),
      latestAudit: vi.fn(),
      auditIssues: vi.fn(),
      gsc: vi.fn(),
    },
  };
});
vi.mock("cloudflare:workers", () => ({ env: { DATABASE_PROVIDER: "d1" } }));
vi.mock(
  "@/server/features/projects/repositories/ProjectNonCommercialPathRepository",
  () => ({
    ProjectNonCommercialPathRepository: { list: sources.paths },
  }),
);
vi.mock("@/db", () => ({ db: testDb.db }));
vi.mock("@/db/runBatch", () => ({
  runBatch: testDb.runBatch,
  DB_BATCH_SIZE: 100,
}));
vi.mock("@/server/features/top10Actions/top10ActionsService", () => ({
  Top10ActionsService: { getWeeklyActions: sources.weekly },
}));
vi.mock("@/server/features/ga4/services/SearchOpportunityService", () => ({
  SearchOpportunityService: { getOpportunities: sources.opportunities },
}));
vi.mock(
  "@/server/features/cannibalization/services/CannibalizationService",
  () => ({ CannibalizationService: { getReport: sources.cannibalization } }),
);
vi.mock("@/server/features/audit/repositories/AuditRepository", () => ({
  AuditRepository: {
    getLatestAuditForProject: sources.latestAudit,
    getIssuesForAudit: sources.auditIssues,
  },
}));
vi.mock("@/server/features/gsc/services/GscService", () => ({
  GscService: { getPerformance: sources.gsc },
}));

const project = {
  projectId: "project",
  domain: "jaleca.com.br",
  locationCode: 2076,
  languageCode: "pt",
};

const ctrRow = {
  page: "https://jaleca.com.br/jaleco-para-enfermagem",
  clicks: 4,
  impressions: 1696,
  ctr: 0.0024,
  position: 5.3,
  ga4: { keyEvents: 2, transactions: 0 },
  score: 84,
};

const urls = (...paths: string[]) =>
  paths.map((path) => ({ url: "https://jaleca.com.br" + path }));

const conflict = {
  query: "jaleco feminino",
  classification: "probable_conflict",
  severity: "high",
  recommendation: "Consolidar na categoria principal.",
  metrics: {
    urlCount: 2,
    gscTotalImpressions: 5889,
    gscTotalClicks: 24,
    secondaryUrlShare: 0.4,
    rankTrackingLatestUrl: null,
    rankTrackingLatestPosition: null,
  },
  urls: [
    { url: "https://jaleca.com.br/jaleco-feminino", gsc: { clicks: 20 } },
    { url: "https://jaleca.com.br/blog/jaleco-feminino", gsc: { clicks: 4 } },
  ],
};

const numbers = (items: { number: number }[]) =>
  items.map((i) => i.number).sort((a, b) => a - b);

const list = (status?: ("todo" | "queued" | "done" | "dismissed")[]) =>
  ActionPlanService.listActionPlan({
    projectId: "project",
    limit: 50,
    cursor: 0,
    status,
  });

beforeEach(async () => {
  await testDb.seedProject();
  await testDb.client.execute(
    `INSERT INTO projects (id, organization_id, name, domain)
      VALUES ('other', 'organization', 'Other', 'other.com')`,
  );
  sources.paths.mockResolvedValue([]);
  sources.auditIssues.mockResolvedValue([]);
  sources.weekly.mockResolvedValue({ groups: [], notes: [] });
  sources.opportunities.mockResolvedValue({ rows: [ctrRow] });
  sources.cannibalization.mockResolvedValue({
    items: [conflict],
    limitations: [],
  });
  sources.latestAudit.mockResolvedValue(null);
  sources.gsc.mockResolvedValue({ rows: [] });
});

describe("ActionPlanService", () => {
  it("filters direct opportunities and counts only commercial audit pages while keeping global GA4 alerts", async () => {
    sources.paths.mockResolvedValue(["/cid/", "/cid-*/", "/blog/"]);
    const city = "https://jaleca.com.br/cidade/jaleco-fortaleza";
    const pages = [
      "https://jaleca.com.br/cid-10/m76",
      "https://jaleca.com.br/blog/guia",
      city,
    ];
    sources.weekly.mockResolvedValue({
      groups: [
        {
          actions: pages.map((url) => ({
            query: url,
            url,
            priority: 80,
            evidence: [],
          })),
        },
      ],
      notes: [],
    });
    sources.opportunities.mockResolvedValue({
      rows: pages.map((page) => ({ ...ctrRow, page })),
    });
    sources.latestAudit.mockResolvedValue({ id: "audit" });
    sources.auditIssues.mockResolvedValue([
      ...pages.map((pageUrl) => ({
        pageUrl,
        issueType: "missing_title",
        severity: "warning",
      })),
      { pageUrl: pages[0], issueType: "missing_h1", severity: "critical" },
    ]);
    await ActionPlanService.refreshActionPlan(project);
    const { items } = await list();
    for (const kind of ["search_top10", "search_ctr"]) {
      expect(
        items.filter((i) => i.kind === kind).map((i) => i.targetUrl),
      ).toEqual([city]);
    }
    expect(items.filter((i) => i.kind === "technical")).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ targetUrl: null }),
        expect.objectContaining({
          targetUrl: city,
          score: 48,
          evidence: expect.stringContaining("1 página"),
          urls: [expect.objectContaining({ url: city })],
        }),
      ]),
    );
    expect(items.filter((i) => i.kind === "technical")).toHaveLength(2);
  });

  it("keeps a commercial rival even when the blog wins and drops exclusively non-commercial conflicts", async () => {
    sources.paths.mockResolvedValue(["/cid/", "/cid-*/", "/blog/"]);
    sources.cannibalization.mockResolvedValue({
      items: [
        { ...conflict, urls: urls("/blog/guia", "/jaleco-enfermeira") },
        { ...conflict, query: "cid", urls: urls("/cid-10/k05", "/cid-10/k06") },
      ],
      limitations: [],
    });
    await ActionPlanService.refreshActionPlan(project);
    const { items } = await list();
    expect(
      items.filter((i) => i.kind === "cannibalization").map((i) => i.targetUrl),
    ).toEqual(["https://jaleca.com.br/blog/guia"]);
  });

  it("refreshing twice keeps one item per finding and preserves its status", async () => {
    await ActionPlanService.refreshActionPlan(project);
    const first = await list();
    const ctr = first.items.find((item) => item.kind === "search_ctr");
    expect(ctr).toBeDefined();
    await ActionPlanService.setActionPlanItemStatus({
      projectId: "project",
      itemIds: [ctr?.id ?? ""],
      status: "queued",
      queuedRef: "091",
    });

    const second = await ActionPlanService.refreshActionPlan(project);
    const after = await list();

    expect(second.added).toBe(0);
    expect(after.totalCount).toBe(first.totalCount);
    expect(after.items.find((item) => item.id === ctr?.id)).toMatchObject({
      status: "queued",
      queuedRef: "091",
    });
    // Key events without purchases become a technical item.
    expect(after.counts.byKind.technical).toBe(1);
  });

  it("numbers items per project, keeps numbers on refresh and sets status by number", async () => {
    await ActionPlanService.refreshActionPlan(project);
    const first = await list();
    await ActionPlanService.refreshActionPlan(project);
    const again = await list();
    await ActionPlanService.refreshActionPlan({
      ...project,
      projectId: "other",
    });

    expect(numbers(first.items)).toEqual(first.items.map((_, i) => i + 1));
    expect(again.items.map((i) => [i.id, i.number])).toEqual(
      first.items.map((i) => [i.id, i.number]),
    );
    const otherPlan = await ActionPlanService.listActionPlan({
      projectId: "other",
      limit: 50,
      cursor: 0,
    });
    expect(numbers(otherPlan.items)[0]).toBe(1);

    const result = await ActionPlanService.setActionPlanItemStatus({
      projectId: "project",
      numbers: [1],
      status: "done",
    });
    expect(result.updated).toBe(1);
    expect(result.items[0]).toMatchObject({ number: 1, status: "done" });
    expect((await list(["todo"])).totalCount).toBe(first.items.length - 1);
  });

  it("names the winning page and the competing pages of a cannibalization", async () => {
    await ActionPlanService.refreshActionPlan(project);

    const { items } = await list();
    const item = items.find((i) => i.kind === "cannibalization");

    expect(item?.targetUrl).toBe("https://jaleca.com.br/jaleco-feminino");
    expect(item?.urls).toEqual([
      {
        url: "https://jaleca.com.br/blog/jaleco-feminino",
        role: "competing",
        label: "4 cliques",
      },
    ]);
  });

  it("retires large groups within D1's 100-parameter limit and keeps tracked items", async () => {
    sources.opportunities.mockResolvedValue({ rows: [] });
    sources.cannibalization.mockResolvedValue({ items: [], limitations: [] });
    const actions = Array.from({ length: 215 }, (_, i) => ({
      query: "cid " + i,
      url: "https://jaleca.com.br/cid-10/" + i,
      priority: 80,
      evidence: [],
    }));
    sources.weekly.mockResolvedValue({ groups: [{ actions }], notes: [] });
    await ActionPlanService.refreshActionPlan(project);
    await ActionPlanService.setActionPlanItemStatus({
      projectId: project.projectId,
      numbers: [1],
      status: "done",
    });
    await ActionPlanService.setActionPlanItemStatus({
      projectId: project.projectId,
      numbers: [2],
      status: "queued",
      queuedRef: "103",
    });

    sources.paths.mockResolvedValue(["/cid-*/"]);
    const execute = vi.spyOn(testDb.client, "execute");
    try {
      await ActionPlanService.refreshActionPlan(project);
      const sizes = execute.mock.calls.flatMap(
        ([stmt]: [InStatement, ...unknown[]]) =>
          typeof stmt !== "string" && /^update /i.test(stmt.sql)
            ? [Object.keys(stmt.args ?? {}).length]
            : [],
      );
      expect(sizes.length).toBeGreaterThan(0);
      expect(Math.max(...sizes)).toBeLessThanOrEqual(100);
    } finally {
      execute.mockRestore();
    }
    expect((await list()).counts.byStatus).toMatchObject({
      dismissed: 213,
      done: 1,
      queued: 1,
      todo: 0,
    });
  });

  it("keeps using the other sources when one fails and does not retire its items", async () => {
    await ActionPlanService.refreshActionPlan(project);
    sources.opportunities.mockRejectedValue(
      new GscNotConnectedError("project"),
    );
    sources.cannibalization.mockResolvedValue({ items: [], limitations: [] });

    const result = await ActionPlanService.refreshActionPlan(project);
    const todo = await list(["todo"]);

    expect(result.sources.search_ctr).toBe("not_connected");
    expect(result.notes.join(" ")).toContain("conexão ausente");
    expect(todo.counts.byStatus.dismissed).toBe(1);
    expect(todo.items.map((i) => i.kind)).toEqual(
      expect.arrayContaining(["search_ctr", "technical"]),
    );
    expect(todo.totalCount).toBe(2);
  });

  it("another project neither sees nor changes the plan", async () => {
    await ActionPlanService.refreshActionPlan(project);
    const { items } = await list();

    const result = await ActionPlanService.setActionPlanItemStatus({
      projectId: "other",
      itemIds: items.map((item) => item.id),
      status: "done",
    });
    const other = await ActionPlanService.listActionPlan({
      projectId: "other",
      limit: 50,
      cursor: 0,
    });

    expect(result.updated).toBe(0);
    expect(other.totalCount).toBe(0);
    expect((await list(["todo"])).totalCount).toBe(items.length);
  });
});
