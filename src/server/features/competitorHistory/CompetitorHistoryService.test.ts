import { beforeEach, describe, expect, it, vi } from "vitest";
import { CompetitorHistoryService } from "@/server/features/competitorHistory/CompetitorHistoryService";
import type {
  KeywordGapCellStatus,
  KeywordGapReport,
} from "@/types/schemas/keywordGap";

// `vi.hoisted` runs before static imports so the in-memory SQLite client and
// Drizzle migrations are ready before the service module loads.
const { testDb, getGapReport } = await vi.hoisted(async () => {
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
  return {
    testDb: { client, db: drizzle(client) },
    getGapReport: vi.fn(),
  };
});

vi.mock("cloudflare:workers", () => ({ env: { DATABASE_PROVIDER: "d1" } }));
vi.mock("@/db", () => ({ db: testDb.db }));
vi.mock("@/db/runBatch", () => ({
  DB_BATCH_SIZE: 100,
  runBatch: async (
    build: (tx: typeof testDb.db) => readonly Promise<unknown>[],
  ) => {
    for (const statement of build(testDb.db)) await statement;
  },
}));
vi.mock("@/server/features/keywordGap/services/KeywordGapService", () => ({
  KeywordGapService: { getGapReport },
}));

const PROJECT_A = "11111111-1111-4111-8111-111111111111";
const PROJECT_B = "22222222-2222-4222-8222-222222222222";

const scopeContext = (projectId = PROJECT_A) => ({
  userId: "user-1",
  userEmail: "ana@jaleca.com.br",
  organizationId: "org-jaleca",
  projectId,
  project: { domain: "jaleca.com.br", locationCode: 2076, languageCode: "pt" },
});

type CellInput = {
  status: KeywordGapCellStatus;
  position: number | null;
  url: string | null;
};

function gapReport(items: KeywordGapReport["items"]): KeywordGapReport {
  return {
    projectId: PROJECT_A,
    targetDomain: "jaleca.com.br",
    competitorDomains: ["rival1.com.br", "rival2.com.br"],
    savedCompetitors: [],
    hasMinimumCompetitors: true,
    locationCode: 2076,
    languageCode: "pt",
    device: "mobile",
    minWeakDelta: 5,
    domainProfiles: [],
    summary: {
      totalKeywords: items.length,
      missingCount: 0,
      provenMissingCount: 0,
      incompleteSampleMissingCount: 0,
      weakCount: 0,
      sharedCount: items.length,
      exclusiveCount: 0,
    },
    totalMatchingCount: items.length,
    items,
    limitations: [],
  };
}

function gapRow(
  keyword: string,
  target: CellInput,
  rival1: CellInput,
): KeywordGapReport["items"][number] {
  const rivalSource =
    rival1.position !== null ? ("dataforseo_ranked_keywords" as const) : null;
  return {
    keyword,
    category: "shared",
    absenceCertainty: null,
    searchVolume: 1000,
    cpc: null,
    keywordDifficulty: null,
    targetPosition: target.position,
    targetUrl: target.url,
    targetSource: target.position !== null ? "gsc" : null,
    targetStatus: target.status,
    bestRivalDomain: rival1.position !== null ? "rival1.com.br" : null,
    bestRivalPosition: rival1.position,
    bestRivalUrl: rival1.url,
    bestRivalSource: rivalSource,
    positionDelta: null,
    rivalsRankingCount: rival1.position !== null ? 1 : 0,
    rivals: [{ domain: "rival1.com.br", ...rival1, source: rivalSource }],
  };
}

beforeEach(async () => {
  getGapReport.mockResolvedValue(gapReport([]));
  await testDb.client.executeMultiple(`
    DELETE FROM competitor_series_points;
    DELETE FROM rank_snapshots;
    DELETE FROM rank_check_runs;
    DELETE FROM rank_tracking_keywords;
    DELETE FROM rank_tracking_configs;
    DELETE FROM projects;
    DELETE FROM organization;

    INSERT INTO organization (id, name, slug, created_at) VALUES
      ('org-jaleca', 'Jaleca', 'jaleca', 0),
      ('org-outro', 'Outro', 'outro', 0);
    INSERT INTO projects (id, organization_id, name, domain, location_code, language_code) VALUES
      ('${PROJECT_A}', 'org-jaleca', 'Jaleca', 'jaleca.com.br', 2076, 'pt'),
      ('${PROJECT_B}', 'org-outro', 'Outro', 'outro.com.br', 2076, 'pt');
  `);
});

describe("CompetitorHistoryService", () => {
  it("captures without paid DataForSEO calls and avoids duplicate rows on repeat", async () => {
    getGapReport.mockResolvedValue(
      gapReport([
        gapRow(
          "jaleco feminino",
          { status: "ranked", position: 4, url: "https://jaleca.com.br/j" },
          { status: "ranked", position: 2, url: "https://rival1.com.br/j" },
        ),
      ]),
    );

    await CompetitorHistoryService.capture({
      context: scopeContext(),
      device: "mobile",
      capturedDate: "2026-12-10",
      includeTrackerHistory: false,
      limit: 200,
    });
    expect(getGapReport).toHaveBeenCalledWith(
      expect.objectContaining({ allowDataforseoFetch: false }),
    );

    // Repeating on the same day updates target in place and keeps rival ranked
    // instead of downgrading it to collection_failed.
    getGapReport.mockResolvedValue(
      gapReport([
        gapRow(
          "Jaleco Feminino",
          { status: "ranked", position: 3, url: "https://jaleca.com.br/j" },
          { status: "incomplete_sample", position: null, url: null },
        ),
      ]),
    );
    await CompetitorHistoryService.capture({
      context: scopeContext(),
      device: "mobile",
      capturedDate: "2026-12-10",
      includeTrackerHistory: false,
      limit: 200,
    });

    const stored = await testDb.client.execute(
      `SELECT domain, status, position FROM competitor_series_points WHERE project_id = '${PROJECT_A}' ORDER BY domain`,
    );
    expect(stored.rows).toHaveLength(2);
    expect(stored.rows).toEqual([
      expect.objectContaining({
        domain: "jaleca.com.br",
        status: "ranked",
        position: 3,
      }),
      expect.objectContaining({
        domain: "rival1.com.br",
        status: "ranked",
        position: 2,
      }),
    ]);
  });

  it("returns position/URL moves, exits, and collection failures while isolating projects", async () => {
    await CompetitorHistoryService.saveFromGapReport({
      projectId: PROJECT_A,
      capturedDate: "2026-12-01",
      report: gapReport([
        gapRow(
          "jaleco medico",
          { status: "ranked", position: 6, url: "https://jaleca.com.br/m" },
          { status: "ranked", position: 3, url: "https://rival1.com.br/m" },
        ),
        gapRow(
          "avental cirurgico",
          { status: "ranked", position: 5, url: "https://jaleca.com.br/a" },
          { status: "ranked", position: 4, url: "https://rival1.com.br/a" },
        ),
      ]),
    });
    await CompetitorHistoryService.saveFromGapReport({
      projectId: PROJECT_A,
      capturedDate: "2026-12-08",
      report: gapReport([
        gapRow(
          "jaleco medico",
          { status: "ranked", position: 2, url: "https://jaleca.com.br/m-pro" },
          { status: "proven_absent", position: null, url: null },
        ),
        gapRow(
          "avental cirurgico",
          { status: "ranked", position: 8, url: "https://jaleca.com.br/a" },
          { status: "incomplete_sample", position: null, url: null },
        ),
      ]),
    });

    const query = {
      fromDate: "2026-12-01",
      toDate: "2026-12-08",
      locationCode: 2076,
      languageCode: "pt",
      device: "mobile" as const,
      limit: 50,
    };
    const changesA = await CompetitorHistoryService.getChanges({
      ...query,
      projectId: PROJECT_A,
    });
    expect(changesA).toEqual([
      expect.objectContaining({
        domain: "jaleca.com.br",
        keyword: "avental cirurgico",
        kind: "moved",
        positionDelta: 3,
      }),
      expect.objectContaining({
        domain: "jaleca.com.br",
        keyword: "jaleco medico",
        kind: "url_changed",
        positionDelta: -4,
        fromUrl: "https://jaleca.com.br/m",
        toUrl: "https://jaleca.com.br/m-pro",
      }),
      expect.objectContaining({
        domain: "rival1.com.br",
        keyword: "avental cirurgico",
        kind: "collection_failed",
        fromStatus: "ranked",
        toStatus: "collection_failed",
      }),
      expect.objectContaining({
        domain: "rival1.com.br",
        keyword: "jaleco medico",
        kind: "exited",
        fromStatus: "ranked",
        toStatus: "not_ranked",
      }),
    ]);

    expect(
      await CompetitorHistoryService.getChanges({
        ...query,
        projectId: PROJECT_B,
      }),
    ).toEqual([]);
  });

  it("reuses compatible national tracker history and separates missing checks from exits", async () => {
    await testDb.client.executeMultiple(`
      INSERT INTO rank_tracking_configs (id, project_id, domain, location_code, language_code, devices, serp_depth, location_name, is_active) VALUES
        ('cfg-nat', '${PROJECT_A}', 'https://www.jaleca.com.br', 2076, 'pt', 'mobile', 20, NULL, 1),
        ('cfg-local', '${PROJECT_A}', 'jaleca.com.br', 2076, 'pt', 'mobile', 20, 'São Paulo', 1);
      INSERT INTO rank_tracking_keywords (id, config_id, keyword, created_at) VALUES
        ('kw-1', 'cfg-nat', 'jaleco feminino', '2026-11-30 00:00:00'),
        ('kw-2', 'cfg-nat', 'scrub medico', '2026-11-30 00:00:00'),
        ('kw-local', 'cfg-local', 'jaleco sp', '2026-11-30 00:00:00');
      INSERT INTO rank_check_runs (id, config_id, project_id, status, is_subset_run, started_at, completed_at) VALUES
        ('run-1', 'cfg-nat', '${PROJECT_A}', 'completed', 0, '2026-12-01 10:00:00', '2026-12-01 10:05:00'),
        ('run-2', 'cfg-nat', '${PROJECT_A}', 'completed', 0, '2026-12-08 10:00:00', '2026-12-08 10:05:00'),
        ('run-local', 'cfg-local', '${PROJECT_A}', 'completed', 0, '2026-12-01 10:00:00', '2026-12-01 10:05:00');
      INSERT INTO rank_snapshots (run_id, tracking_keyword_id, keyword, device, position, url, checked_at) VALUES
        ('run-1', 'kw-1', 'jaleco feminino', 'mobile', 4, 'https://jaleca.com.br/f', '2026-12-01 10:01:00'),
        ('run-1', 'kw-2', 'scrub medico', 'mobile', 7, 'https://jaleca.com.br/s', '2026-12-01 10:02:00'),
        ('run-2', 'kw-1', 'jaleco feminino', 'mobile', NULL, NULL, '2026-12-08 10:01:00'),
        ('run-local', 'kw-local', 'jaleco sp', 'mobile', 1, 'https://jaleca.com.br/sp', '2026-12-01 10:01:00');
    `);

    const syncInput = {
      projectId: PROJECT_A,
      domains: ["jaleca.com.br"],
      locationCode: 2076,
      languageCode: "pt",
      device: "mobile" as const,
    };
    const first = await CompetitorHistoryService.syncTrackerHistory(syncInput);
    await CompetitorHistoryService.syncTrackerHistory(syncInput);

    expect(first.dates).toEqual(["2026-12-01", "2026-12-08"]);
    const count = await testDb.client.execute(
      `SELECT count(*) AS n FROM competitor_series_points WHERE project_id = '${PROJECT_A}'`,
    );
    expect(count.rows[0]?.n).toBe(4);

    const changes = await CompetitorHistoryService.getChanges({
      projectId: PROJECT_A,
      fromDate: "2026-12-01",
      toDate: "2026-12-08",
      locationCode: 2076,
      languageCode: "pt",
      device: "mobile",
      limit: 50,
    });
    expect(changes).toEqual([
      expect.objectContaining({
        domain: "jaleca.com.br",
        keyword: "jaleco feminino",
        kind: "exited",
        toStatus: "not_ranked",
        source: "rank_tracking",
      }),
      expect.objectContaining({
        domain: "jaleca.com.br",
        keyword: "scrub medico",
        kind: "collection_failed",
        toStatus: "collection_failed",
        source: "rank_tracking",
      }),
    ]);
  });
});
