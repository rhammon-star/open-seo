import { beforeEach, describe, expect, it, vi } from "vitest";
import { CannibalizationHistoryService } from "@/server/features/cannibalization/services/CannibalizationHistoryService";
import { CannibalizationService } from "@/server/features/cannibalization/services/CannibalizationService";

// `vi.hoisted` runs before static imports, so the in-memory SQLite client and
// Drizzle migrations must be loaded inside the hoisted factory while the
// modules under test remain statically imported above.
const { testDb, getPerformance } = await vi.hoisted(async () => {
  const [
    { readdirSync, readFileSync },
    { createClient },
    { drizzle },
    { sort },
  ] = await Promise.all([
    import("node:fs"),
    import("@libsql/client"),
    import("drizzle-orm/libsql"),
    import("remeda"),
  ]);
  const client = createClient({ url: "file::memory:" });
  const migrations = sort(
    readdirSync("drizzle/sqlite").filter((file) => file.endsWith(".sql")),
    (a, b) => a.localeCompare(b),
  );
  for (const file of migrations) {
    await client.executeMultiple(
      readFileSync(`drizzle/sqlite/${file}`, "utf8").replaceAll(
        "--> statement-breakpoint",
        "",
      ),
    );
  }
  const db = drizzle(client);
  const runBatch = async (
    build: (tx: typeof db) => readonly Promise<unknown>[],
  ) => {
    for (const stmt of build(db)) await stmt;
  };
  const executeInBatches = async <T>(
    items: T[],
    build: (tx: typeof db, item: T) => Promise<unknown>,
  ) => {
    for (const item of items) await build(db, item);
  };
  return {
    testDb: { client, db, runBatch, executeInBatches },
    getPerformance: vi.fn(),
  };
});

vi.mock("cloudflare:workers", () => ({ env: { DATABASE_PROVIDER: "d1" } }));
vi.mock("@/db", () => ({ db: testDb.db }));
vi.mock("@/db/runBatch", () => ({
  DB_BATCH_SIZE: 100,
  runBatch: testDb.runBatch,
  executeInBatches: testDb.executeInBatches,
}));
vi.mock("@/server/features/gsc/services/GscService", async () => {
  const { GscNotConnectedError } = await import("@/server/lib/gscErrors");
  return {
    GscService: { getPerformance },
    GscNotConnectedError,
    isExpectedGrantFailure: () => false,
  };
});

const PROJECT_JALECA = "11111111-1111-4111-8111-111111111111";
const PROJECT_OTHER = "99999999-9999-4999-8999-999999999999";
const CONFIG_BR = "22222222-2222-4222-8222-222222222222";
const USER_ID = "user-seo-1";

const CAT_URL = "https://jaleca.com.br/categorias/jalecos-femininos";
const COL_URL = "https://jaleca.com.br/colecoes/jaleco-feminino-acinturado";
const MASC_MAIN = "https://jaleca.com.br/jaleco-masculino";
const MASC_COLOR = "https://jaleca.com.br/jaleco-masculino-branco";

async function seedJalecaProject() {
  await testDb.client.executeMultiple(`
    DELETE FROM cannibalization_case_reviews;
    DELETE FROM cannibalization_snapshot_urls;
    DELETE FROM cannibalization_case_snapshots;
    DELETE FROM cannibalization_case_urls;
    DELETE FROM cannibalization_cases;
    DELETE FROM rank_snapshots;
    DELETE FROM rank_check_runs;
    DELETE FROM rank_tracking_keywords;
    DELETE FROM rank_tracking_configs;
    DELETE FROM projects;
    DELETE FROM organization;
    DELETE FROM user;

    INSERT INTO user (id, name, email, email_verified)
      VALUES ('${USER_ID}', 'Ana SEO', 'ana@jaleca.com.br', 1);
    INSERT INTO organization (id, name, slug, created_at)
      VALUES ('org-jaleca', 'Jaleca', 'jaleca', 0);
    INSERT INTO projects (id, organization_id, name, domain, location_code, language_code)
      VALUES
        ('${PROJECT_JALECA}', 'org-jaleca', 'Jaleca BR', 'jaleca.com.br', 2076, 'pt'),
        ('${PROJECT_OTHER}', 'org-jaleca', 'Outro Projeto', 'outro.com.br', 2076, 'pt');
    INSERT INTO rank_tracking_configs (id, project_id, domain, location_code, language_code, devices, serp_depth, is_active)
      VALUES ('${CONFIG_BR}', '${PROJECT_JALECA}', 'jaleca.com.br', 2076, 'pt', 'mobile', 20, 1);
    INSERT INTO rank_tracking_keywords (id, config_id, keyword)
      VALUES
        ('kw-fem', '${CONFIG_BR}', 'jaleco feminino'),
        ('kw-masc', '${CONFIG_BR}', 'jaleco masculino');
    INSERT INTO rank_check_runs (id, config_id, project_id, status, started_at, completed_at)
      VALUES
        ('run-1', '${CONFIG_BR}', '${PROJECT_JALECA}', 'completed', '2026-09-10T10:00:00Z', '2026-09-10T10:05:00Z'),
        ('run-2', '${CONFIG_BR}', '${PROJECT_JALECA}', 'completed', '2026-09-20T10:00:00Z', '2026-09-20T10:05:00Z');
    INSERT INTO rank_snapshots (id, run_id, tracking_keyword_id, keyword, device, position, url, checked_at)
      VALUES
        (1, 'run-1', 'kw-fem', 'jaleco feminino', 'mobile', 7, '${CAT_URL}', '2026-09-10T10:00:00Z'),
        (2, 'run-2', 'kw-fem', 'jaleco feminino', 'mobile', 9, '${COL_URL}', '2026-09-20T10:00:00Z'),
        (3, 'run-2', 'kw-masc', 'jaleco masculino', 'mobile', 4, '${MASC_MAIN}', '2026-09-20T10:00:00Z');
  `);
}

function mockGscWindow(
  startDate: string,
  endDate: string,
  rows: Array<{
    query: string;
    page: string;
    impressions: number;
    clicks: number;
  }>,
) {
  getPerformance.mockResolvedValue({
    siteUrl: "sc-domain:jaleca.com.br",
    connectedBy: "ana@jaleca.com.br",
    request: { startDate, endDate },
    rows: rows.map((r) => ({
      keys: [r.query, r.page, "MOBILE"],
      impressions: r.impressions,
      clicks: r.clicks,
      ctr: r.impressions > 0 ? r.clicks / r.impressions : 0,
      position: 6.0,
    })),
  });
}

describe("CannibalizationHistoryService — persistence, idempotency, evolution, interventions & reopen", () => {
  beforeEach(async () => {
    await seedJalecaProject();
  });

  it("reprocesses the same window without duplicating cases, URLs, or snapshots", async () => {
    mockGscWindow("2026-09-01", "2026-09-28", [
      { query: "jaleco feminino", page: CAT_URL, impressions: 600, clicks: 40 },
      { query: "jaleco feminino", page: COL_URL, impressions: 400, clicks: 20 },
      {
        query: "jaleco masculino",
        page: MASC_MAIN,
        impressions: 700,
        clicks: 50,
      },
      {
        query: "jaleco masculino",
        page: MASC_COLOR,
        impressions: 120,
        clicks: 8,
      },
    ]);

    const reportInput = {
      projectId: PROJECT_JALECA,
      projectMarket: {
        domain: "jaleca.com.br",
        locationCode: 2076,
        languageCode: "pt",
      },
      device: "mobile" as const,
      dateRange: "last_28_days" as const,
      limit: 100,
      now: new Date("2026-09-28T12:00:00Z"),
    };

    const first = await CannibalizationService.getReport(reportInput);
    const second = await CannibalizationService.getReport(reportInput);

    expect(first.items).toHaveLength(2);
    expect(second.items[0]?.caseState?.caseId).toBe(
      first.items[0]?.caseState?.caseId,
    );

    const overview = await CannibalizationHistoryService.getHistoryOverview({
      projectId: PROJECT_JALECA,
      limit: 100,
    });
    expect(overview.totalCases).toBe(2);
    expect(overview.periodEvolution).toHaveLength(1);
    expect(overview.periodEvolution[0]?.casesCount).toBe(2);

    const femCaseId = first.items.find((i) => i.query === "jaleco feminino")
      ?.caseState?.caseId;
    expect(femCaseId).toBeDefined();
    const detail = await CannibalizationHistoryService.getCaseDetail({
      projectId: PROJECT_JALECA,
      caseId: femCaseId!,
    });
    expect(detail.snapshots).toHaveLength(1);
    expect(detail.snapshots[0]?.urls).toHaveLength(2);
    expect(detail.urls).toHaveLength(2);
  });

  it("persists human decisions, interventions, period evolution, and automatic reopening", async () => {
    const conflictRows = [
      { query: "jaleco feminino", page: CAT_URL, impressions: 600, clicks: 40 },
      { query: "jaleco feminino", page: COL_URL, impressions: 400, clicks: 20 },
    ];
    mockGscWindow("2026-09-01", "2026-09-28", conflictRows);

    const w1 = await CannibalizationService.getReport({
      projectId: PROJECT_JALECA,
      projectMarket: {
        domain: "jaleca.com.br",
        locationCode: 2076,
        languageCode: "pt",
      },
      device: "mobile",
      dateRange: "last_28_days",
      limit: 100,
      now: new Date("2026-09-28T12:00:00Z"),
    });
    const femCaseId = w1.items.find((i) => i.query === "jaleco feminino")
      ?.caseState?.caseId;
    if (!femCaseId) throw new Error("Expected caseId for jaleco feminino");

    await CannibalizationHistoryService.recordReview({
      projectId: PROJECT_JALECA,
      caseId: femCaseId,
      reviewerUserId: USER_ID,
      responsible: "Ana (SEO)",
      primaryUrl: CAT_URL,
      suggestedAction:
        "Aplicar redirect 301 da coleção para categoria principal",
      interventionType: "redirect_301",
      humanDecision: "apply_intervention",
      notes: "Ticket interno sem alterar o site automaticamente",
      reviewedAt: "2026-09-28T14:00:00Z",
    });

    const resolvedDetail = await CannibalizationHistoryService.recordReview({
      projectId: PROJECT_JALECA,
      caseId: femCaseId,
      reviewerUserId: USER_ID,
      responsible: "Ana (SEO)",
      primaryUrl: CAT_URL,
      suggestedAction: "Redirect 301 validado internamente",
      interventionType: "redirect_301",
      humanDecision: "mark_resolved",
      reviewedAt: "2026-09-28T16:00:00Z",
    });

    expect(resolvedDetail.status).toBe("resolved");
    expect(resolvedDetail.primaryUrl).toBe(CAT_URL);
    expect(resolvedDetail.urls.find((u) => u.url === CAT_URL)?.isPrimary).toBe(
      true,
    );
    expect(resolvedDetail.reviews).toHaveLength(2);

    // Reprocessing the exact same resolved window must NOT duplicate or reopen
    const sameWindowReport = await CannibalizationService.getReport({
      projectId: PROJECT_JALECA,
      projectMarket: {
        domain: "jaleca.com.br",
        locationCode: 2076,
        languageCode: "pt",
      },
      device: "mobile",
      dateRange: "last_28_days",
      limit: 100,
      now: new Date("2026-09-28T18:00:00Z"),
    });
    expect(
      sameWindowReport.items.find((i) => i.query === "jaleco feminino")
        ?.caseState?.status,
    ).toBe("resolved");

    // Period 2 (newer window) still detects conflict -> reopens automatically without duplicating on retry
    mockGscWindow("2026-10-01", "2026-10-28", conflictRows);
    const w2Input = {
      projectId: PROJECT_JALECA,
      projectMarket: {
        domain: "jaleca.com.br",
        locationCode: 2076,
        languageCode: "pt",
      },
      device: "mobile" as const,
      dateRange: "last_28_days" as const,
      limit: 100,
      now: new Date("2026-10-28T12:00:00Z"),
    };
    const w2First = await CannibalizationService.getReport(w2Input);
    const w2Retry = await CannibalizationService.getReport(w2Input);

    const w2State = w2Retry.items.find(
      (i) => i.query === "jaleco feminino",
    )?.caseState;
    expect(w2First.items[0]?.caseState?.status).toBe("reopened");
    expect(w2State?.status).toBe("reopened");
    expect(w2State?.reopenedCount).toBe(1);

    // Period 3: only primary URL remains in GSC (and rank snapshot settled) -> period evolution shows improvement
    await testDb.client.executeMultiple(`
      UPDATE rank_snapshots SET url = '${CAT_URL}' WHERE tracking_keyword_id = 'kw-fem';
    `);
    mockGscWindow("2026-11-01", "2026-11-28", [
      { query: "jaleco feminino", page: CAT_URL, impressions: 950, clicks: 72 },
    ]);
    await CannibalizationService.getReport({
      projectId: PROJECT_JALECA,
      projectMarket: {
        domain: "jaleca.com.br",
        locationCode: 2076,
        languageCode: "pt",
      },
      device: "mobile",
      dateRange: "last_28_days",
      limit: 100,
      now: new Date("2026-11-28T12:00:00Z"),
    });

    const finalDetail = await CannibalizationHistoryService.getCaseDetail({
      projectId: PROJECT_JALECA,
      caseId: femCaseId,
    });
    expect(finalDetail.snapshots).toHaveLength(3);
    expect(finalDetail.snapshots.map((s) => s.windowEnd)).toEqual([
      "2026-11-28",
      "2026-10-28",
      "2026-09-28",
    ]);
    expect(finalDetail.snapshots[0]?.classification).toBe("inconclusive");
    expect(finalDetail.snapshots[1]?.classification).toBe("probable_conflict");
    expect(
      finalDetail.reviews.filter((r) => r.eventSource === "system_reopen"),
    ).toHaveLength(1);

    const overview = await CannibalizationHistoryService.getHistoryOverview({
      projectId: PROJECT_JALECA,
      limit: 100,
    });
    expect(overview.totalInterventions).toBe(2);
    expect(overview.totalReopenings).toBe(1);
    expect(overview.periodEvolution).toHaveLength(3);
  });

  it("enforces project isolation for case detail, reviews, and history overview", async () => {
    mockGscWindow("2026-09-01", "2026-09-28", [
      { query: "jaleco feminino", page: CAT_URL, impressions: 600, clicks: 40 },
      { query: "jaleco feminino", page: COL_URL, impressions: 400, clicks: 20 },
    ]);

    const report = await CannibalizationService.getReport({
      projectId: PROJECT_JALECA,
      projectMarket: {
        domain: "jaleca.com.br",
        locationCode: 2076,
        languageCode: "pt",
      },
      device: "mobile",
      dateRange: "last_28_days",
      limit: 100,
      now: new Date("2026-09-28T12:00:00Z"),
    });
    const femCaseId = report.items[0]?.caseState?.caseId;
    if (!femCaseId) throw new Error("Expected caseId for isolation test");

    await expect(
      CannibalizationHistoryService.getCaseDetail({
        projectId: PROJECT_OTHER,
        caseId: femCaseId,
      }),
    ).rejects.toThrow("Caso de canibalização não encontrado");

    await expect(
      CannibalizationHistoryService.recordReview({
        projectId: PROJECT_OTHER,
        caseId: femCaseId,
        reviewerUserId: USER_ID,
        responsible: "Intruder",
        suggestedAction: "Cross-tenant write",
        interventionType: "none",
        humanDecision: "dismiss",
      }),
    ).rejects.toThrow("Caso de canibalização não encontrado");

    const otherOverview =
      await CannibalizationHistoryService.getHistoryOverview({
        projectId: PROJECT_OTHER,
        limit: 100,
      });
    expect(otherOverview.totalCases).toBe(0);
  });
});
