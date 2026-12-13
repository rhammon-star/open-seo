import { beforeEach, describe, expect, it, vi } from "vitest";
import { CannibalizationHistoryService } from "@/server/features/cannibalization/services/CannibalizationHistoryService";
import { CannibalizationImpactService } from "@/server/features/cannibalization/services/CannibalizationImpactService";
import { CannibalizationService } from "@/server/features/cannibalization/services/CannibalizationService";
import { GscNotConnectedError } from "@/server/lib/gscErrors";

// `vi.hoisted` runs before static imports so the in-memory SQLite client and
// Drizzle migrations initialize before the statically imported services load.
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
  const { GscNotConnectedError: MockNotConnected } =
    await import("@/server/lib/gscErrors");
  return {
    GscService: { getPerformance },
    GscNotConnectedError: MockNotConnected,
    isExpectedGrantFailure: () => false,
  };
});

const PROJECT_JALECA = "11111111-1111-4111-8111-111111111111";
const PROJECT_OTHER = "99999999-9999-4999-8999-999999999999";
const CONFIG_BR = "22222222-2222-4222-8222-222222222222";
const USER_ID = "user-seo-1";

const CAT_URL = "https://jaleca.com.br/categorias/jalecos-femininos";
const COL_URL = "https://jaleca.com.br/colecoes/jaleco-feminino-acinturado";
const COLOR_VARIANT_URL = "https://jaleca.com.br/jaleco-feminino-branco";

type MockGscRowInput = {
  page: string;
  impressions: number;
  clicks: number;
  position: number;
};

async function seedJalecaBase() {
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
        ('${PROJECT_OTHER}', 'org-jaleca', 'Outro', 'outro.com.br', 2076, 'pt');
    INSERT INTO rank_tracking_configs (id, project_id, domain, location_code, language_code, devices, serp_depth, is_active)
      VALUES ('${CONFIG_BR}', '${PROJECT_JALECA}', 'jaleca.com.br', 2076, 'pt', 'mobile', 20, 1);
    INSERT INTO rank_tracking_keywords (id, config_id, keyword)
      VALUES ('kw-fem', '${CONFIG_BR}', 'jaleco feminino');
    INSERT INTO rank_check_runs (id, config_id, project_id, status, started_at, completed_at)
      VALUES
        ('run-b1', '${CONFIG_BR}', '${PROJECT_JALECA}', 'completed', '2026-08-10T10:00:00Z', '2026-08-10T10:05:00Z'),
        ('run-b2', '${CONFIG_BR}', '${PROJECT_JALECA}', 'completed', '2026-09-05T10:00:00Z', '2026-09-05T10:05:00Z'),
        ('run-b3', '${CONFIG_BR}', '${PROJECT_JALECA}', 'completed', '2026-09-20T10:00:00Z', '2026-09-20T10:05:00Z');
    INSERT INTO rank_snapshots (id, run_id, tracking_keyword_id, keyword, device, position, url, checked_at)
      VALUES
        (1, 'run-b1', 'kw-fem', 'jaleco feminino', 'mobile', 8, '${CAT_URL}', '2026-08-10T10:00:00Z'),
        (2, 'run-b2', 'kw-fem', 'jaleco feminino', 'mobile', 9, '${COL_URL}', '2026-09-05T10:00:00Z'),
        (3, 'run-b3', 'kw-fem', 'jaleco feminino', 'mobile', 7, '${CAT_URL}', '2026-09-20T10:00:00Z');
  `);
}

function setupGscByWindow(windows: Record<string, MockGscRowInput[]>) {
  getPerformance.mockImplementation(
    async (req: { startDate?: string; endDate?: string }) => {
      const key =
        req.startDate && req.endDate
          ? `${req.startDate}..${req.endDate}`
          : "default";
      const rows = windows[key] ?? windows.default ?? [];
      return {
        siteUrl: "sc-domain:jaleca.com.br",
        connectedBy: "ana@jaleca.com.br",
        request: {
          startDate: req.startDate ?? "2026-09-01",
          endDate: req.endDate ?? "2026-09-28",
        },
        rows: rows.map((r) => ({
          keys: ["jaleco feminino", r.page, "MOBILE"],
          impressions: r.impressions,
          clicks: r.clicks,
          ctr: r.impressions > 0 ? r.clicks / r.impressions : 0,
          position: r.position,
        })),
      };
    },
  );
}

async function createDetectedJalecoCase() {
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
  const caseId = report.items.find((i) => i.query === "jaleco feminino")
    ?.caseState?.caseId;
  if (!caseId) throw new Error("Expected persisted caseId for jaleco feminino");
  return caseId;
}

describe("CannibalizationImpactService.getCaseImpact", () => {
  beforeEach(async () => {
    await seedJalecaBase();
    setupGscByWindow({
      default: [
        { page: CAT_URL, impressions: 600, clicks: 40, position: 7.0 },
        { page: COL_URL, impressions: 400, clicks: 20, position: 9.0 },
      ],
    });
  });

  it("compares equivalent 28d and 56d windows and marks resolved after consolidation without claiming causality", async () => {
    const caseId = await createDetectedJalecoCase();
    await CannibalizationHistoryService.recordReview({
      projectId: PROJECT_JALECA,
      caseId,
      reviewerUserId: USER_ID,
      responsible: "Ana (SEO)",
      primaryUrl: CAT_URL,
      suggestedAction: "Redirect 301 da coleção para categoria principal",
      interventionType: "redirect_301",
      humanDecision: "apply_intervention",
      reviewedAt: "2026-09-28T14:00:00Z",
    });

    await testDb.client.executeMultiple(`
      INSERT INTO rank_check_runs (id, config_id, project_id, status, started_at, completed_at)
      VALUES
        ('run-a1', '${CONFIG_BR}', '${PROJECT_JALECA}', 'completed', '2026-10-08T10:00:00Z', '2026-10-08T10:05:00Z'),
        ('run-a2', '${CONFIG_BR}', '${PROJECT_JALECA}', 'completed', '2026-10-22T10:00:00Z', '2026-10-22T10:05:00Z'),
        ('run-a3', '${CONFIG_BR}', '${PROJECT_JALECA}', 'completed', '2026-11-12T10:00:00Z', '2026-11-12T10:05:00Z');
      INSERT INTO rank_snapshots (id, run_id, tracking_keyword_id, keyword, device, position, url, checked_at)
      VALUES
        (4, 'run-a1', 'kw-fem', 'jaleco feminino', 'mobile', 5, '${CAT_URL}', '2026-10-08T10:00:00Z'),
        (5, 'run-a2', 'kw-fem', 'jaleco feminino', 'mobile', 4, '${CAT_URL}', '2026-10-22T10:00:00Z'),
        (6, 'run-a3', 'kw-fem', 'jaleco feminino', 'mobile', 3, '${CAT_URL}', '2026-11-12T10:00:00Z');
    `);

    setupGscByWindow({
      // 28d before (2026-08-31..2026-09-27) & after (2026-09-29..2026-10-26)
      "2026-08-31..2026-09-27": [
        { page: COL_URL, impressions: 550, clicks: 25, position: 8.0 },
        { page: CAT_URL, impressions: 450, clicks: 35, position: 6.0 },
      ],
      "2026-09-29..2026-10-26": [
        { page: CAT_URL, impressions: 1100, clicks: 88, position: 4.0 },
        {
          page: COLOR_VARIANT_URL,
          impressions: 120,
          clicks: 8,
          position: 6.0,
        },
      ],
      // 56d before (2026-08-03..2026-09-27) & after (2026-09-29..2026-11-23)
      "2026-08-03..2026-09-27": [
        { page: COL_URL, impressions: 1000, clicks: 45, position: 8.0 },
        { page: CAT_URL, impressions: 1000, clicks: 75, position: 6.0 },
      ],
      "2026-09-29..2026-11-23": [
        { page: CAT_URL, impressions: 2400, clicks: 210, position: 3.5 },
      ],
    });

    const impact = await CannibalizationImpactService.getCaseImpact({
      projectId: PROJECT_JALECA,
      caseId,
      now: new Date("2026-11-28T12:00:00Z"),
    });

    expect(impact.hasIntervention).toBe(true);
    expect(impact.disclaimer.toLowerCase()).toContain(
      "não implica causalidade",
    );
    expect(impact.windows).toHaveLength(2);

    const w28 = impact.windows.find((w) => w.horizonDays === 28);
    expect(w28?.outcome).toBe("resolved");
    expect(w28?.before.windowStart).toBe("2026-08-31");
    expect(w28?.before.windowEnd).toBe("2026-09-27");
    expect(w28?.after.windowStart).toBe("2026-09-29");
    expect(w28?.after.windowEnd).toBe("2026-10-26");
    expect(w28?.before.winningUrl).toBe(COL_URL);
    expect(w28?.after.winningUrl).toBe(CAT_URL);
    expect(w28?.deltas.winningUrlChanged).toBe(true);
    expect(w28?.deltas.matchesPrimaryUrl).toBe(true);
    expect(w28?.deltas.clicks).toBe(36);
    expect(w28?.deltas.impressions).toBe(220);
    expect(w28?.deltas.gscPosition).toBeLessThan(0);
    expect(w28?.deltas.rankPosition).toBe(-3);

    const w56 = impact.windows.find((w) => w.horizonDays === 56);
    expect(w56?.outcome).toBe("resolved");
    expect(w56?.before.windowStart).toBe("2026-08-03");
    expect(w56?.after.windowEnd).toBe("2026-11-23");
    expect(w56?.deltas.clicks).toBe(90);
    expect(w56?.deltas.impressions).toBe(400);
    expect(w56?.deltas.rankPosition).toBe(-4);
  });

  it("enforces GSC 3-day lag for insufficient_data and detects persistent conflict when rivalry remains", async () => {
    const caseId = await createDetectedJalecoCase();
    await CannibalizationHistoryService.recordReview({
      projectId: PROJECT_JALECA,
      caseId,
      reviewerUserId: USER_ID,
      responsible: "Ana (SEO)",
      primaryUrl: CAT_URL,
      suggestedAction: "Diferenciar conteúdo entre categoria e coleção",
      interventionType: "differentiate_intent",
      humanDecision: "apply_intervention",
      reviewedAt: "2026-09-28T14:00:00Z",
    });

    // Day 30 after intervention (2026-10-28): maxGscDate is 2026-10-25, so afterEnd 2026-10-26 is still inside 3-day lag.
    const duringLag = await CannibalizationImpactService.getCaseImpact({
      projectId: PROJECT_JALECA,
      caseId,
      now: new Date("2026-10-28T12:00:00Z"),
    });
    expect(duringLag.windows.map((w) => w.outcome)).toEqual([
      "insufficient_data",
      "insufficient_data",
    ]);

    // Day 34 (2026-11-01): 28d GSC window is complete (maxGscDate 2026-10-29 >= 2026-10-26), 56d is still incomplete.
    setupGscByWindow({
      "2026-08-31..2026-09-27": [
        { page: CAT_URL, impressions: 600, clicks: 40, position: 6.0 },
        { page: COL_URL, impressions: 400, clicks: 20, position: 8.0 },
      ],
      "2026-09-29..2026-10-26": [
        { page: CAT_URL, impressions: 540, clicks: 35, position: 6.5 },
        { page: COL_URL, impressions: 460, clicks: 22, position: 7.5 },
      ],
    });
    const after28 = await CannibalizationImpactService.getCaseImpact({
      projectId: PROJECT_JALECA,
      caseId,
      now: new Date("2026-11-01T12:00:00Z"),
    });
    expect(after28.windows.find((w) => w.horizonDays === 28)?.outcome).toBe(
      "persistent",
    );
    expect(after28.windows.find((w) => w.horizonDays === 56)?.outcome).toBe(
      "insufficient_data",
    );
  });

  it("handles missing interventions, disconnected GSC hypothesis mode, and project isolation", async () => {
    const caseId = await createDetectedJalecoCase();

    const noIntervention = await CannibalizationImpactService.getCaseImpact({
      projectId: PROJECT_JALECA,
      caseId,
      now: new Date("2026-11-28T12:00:00Z"),
    });
    expect(noIntervention.hasIntervention).toBe(false);
    expect(noIntervention.windows).toEqual([]);

    await CannibalizationHistoryService.recordReview({
      projectId: PROJECT_JALECA,
      caseId,
      reviewerUserId: USER_ID,
      responsible: "Ana (SEO)",
      primaryUrl: CAT_URL,
      suggestedAction: "Consolidar URLs",
      interventionType: "canonical",
      humanDecision: "apply_intervention",
      reviewedAt: "2026-09-28T14:00:00Z",
    });

    getPerformance.mockRejectedValue(new GscNotConnectedError(PROJECT_JALECA));

    // Only 1 rank snapshot after -> insufficient_data in hypothesis mode (needs >= 2 to rule out alternation)
    await testDb.client.executeMultiple(`
      INSERT INTO rank_check_runs (id, config_id, project_id, status, started_at, completed_at)
      VALUES ('run-h1', '${CONFIG_BR}', '${PROJECT_JALECA}', 'completed', '2026-10-10T10:00:00Z', '2026-10-10T10:05:00Z');
      INSERT INTO rank_snapshots (id, run_id, tracking_keyword_id, keyword, device, position, url, checked_at)
      VALUES (10, 'run-h1', 'kw-fem', 'jaleco feminino', 'mobile', 5, '${CAT_URL}', '2026-10-10T10:00:00Z');
    `);

    const singleRankAfter = await CannibalizationImpactService.getCaseImpact({
      projectId: PROJECT_JALECA,
      caseId,
      now: new Date("2026-11-28T12:00:00Z"),
    });
    expect(singleRankAfter.gscStatus.connected).toBe(false);
    expect(singleRankAfter.windows[0]?.outcome).toBe("insufficient_data");
    expect(singleRankAfter.windows[0]?.after.gscClicks).toBeNull();

    // Add a second consistent rank snapshot in 28d -> resolved in hypothesis mode without fabricating clicks
    await testDb.client.executeMultiple(`
      INSERT INTO rank_check_runs (id, config_id, project_id, status, started_at, completed_at)
      VALUES ('run-h2', '${CONFIG_BR}', '${PROJECT_JALECA}', 'completed', '2026-10-20T10:00:00Z', '2026-10-20T10:05:00Z');
      INSERT INTO rank_snapshots (id, run_id, tracking_keyword_id, keyword, device, position, url, checked_at)
      VALUES (11, 'run-h2', 'kw-fem', 'jaleco feminino', 'mobile', 4, '${CAT_URL}', '2026-10-20T10:00:00Z');
    `);

    const twoRankAfter = await CannibalizationImpactService.getCaseImpact({
      projectId: PROJECT_JALECA,
      caseId,
      now: new Date("2026-11-28T12:00:00Z"),
    });
    expect(twoRankAfter.windows[0]?.outcome).toBe("resolved");
    expect(twoRankAfter.windows[0]?.after.gscClicks).toBeNull();
    expect(twoRankAfter.windows[0]?.after.winningUrl).toBe(CAT_URL);

    await expect(
      CannibalizationImpactService.getCaseImpact({
        projectId: PROJECT_OTHER,
        caseId,
        now: new Date("2026-11-28T12:00:00Z"),
      }),
    ).rejects.toThrow("Caso de canibalização não encontrado");
  });
});
