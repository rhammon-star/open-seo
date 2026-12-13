import { beforeEach, describe, expect, it, vi } from "vitest";
import { CompetitorHistoryService } from "@/server/features/competitorHistory/CompetitorHistoryService";
import type { KeywordGapReport } from "@/types/schemas/keywordGap";

const { testDb } = await vi.hoisted(async () => {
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
  return { testDb: { client, db: drizzle(client) } };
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

const PROJECT_A = "11111111-1111-4111-8111-111111111111";
const PROJECT_B = "22222222-2222-4222-8222-222222222222";
const TAG_A = "33333333-3333-4333-8333-333333333333";
const TAG_B = "44444444-4444-4444-8444-444444444444";

function makeGapReport(items: KeywordGapReport["items"]): KeywordGapReport {
  return {
    projectId: PROJECT_A,
    targetDomain: "jaleca.com.br",
    competitorDomains: ["rival1.com.br"],
    savedCompetitors: [],
    hasMinimumCompetitors: false,
    locationCode: 2076,
    languageCode: "pt",
    device: "all",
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

function makeItem(
  keyword: string,
  rivalPos: number | null,
  rivalUrl: string | null,
): KeywordGapReport["items"][number] {
  return {
    keyword,
    category: "shared",
    absenceCertainty: null,
    searchVolume: 500,
    cpc: null,
    keywordDifficulty: null,
    targetPosition: 5,
    targetUrl: "https://jaleca.com.br/p",
    targetSource: "gsc",
    targetStatus: "ranked",
    bestRivalDomain: rivalPos !== null ? "rival1.com.br" : null,
    bestRivalPosition: rivalPos,
    bestRivalUrl: rivalUrl,
    bestRivalSource: rivalPos !== null ? "dataforseo_ranked_keywords" : null,
    positionDelta: null,
    rivalsRankingCount: rivalPos !== null ? 1 : 0,
    rivals: [
      {
        domain: "rival1.com.br",
        status: rivalPos !== null ? "ranked" : "proven_absent",
        position: rivalPos,
        url: rivalUrl,
        source: rivalPos !== null ? "dataforseo_ranked_keywords" : null,
      },
    ],
  };
}

beforeEach(async () => {
  await testDb.client.executeMultiple(`
    DELETE FROM competitor_series_points;
    DELETE FROM saved_keyword_tag_assignments;
    DELETE FROM saved_keyword_tags;
    DELETE FROM saved_keywords;
    DELETE FROM project_competitors;
    DELETE FROM projects;
    DELETE FROM organization;

    INSERT INTO organization (id, name, slug, created_at) VALUES
      ('org-jaleca', 'Jaleca', 'jaleca', 0),
      ('org-outro', 'Outro', 'outro', 0);
    INSERT INTO projects (id, organization_id, name, domain, location_code, language_code) VALUES
      ('${PROJECT_A}', 'org-jaleca', 'Jaleca', 'jaleca.com.br', 2076, 'pt'),
      ('${PROJECT_B}', 'org-outro', 'Outro', 'outro.com.br', 2076, 'pt');
    INSERT INTO project_competitors (id, project_id, domain, name, updated_by) VALUES
      ('comp-1', '${PROJECT_A}', 'rival2.com.br', 'Rival 2', 'user'),
      ('comp-b', '${PROJECT_B}', 'secreto.com.br', 'Secreto', 'user');
    INSERT INTO saved_keywords (id, project_id, keyword, location_code, language_code) VALUES
      ('sk-1', '${PROJECT_A}', 'Jaleco Médico', 2076, 'pt'),
      ('sk-b', '${PROJECT_B}', 'Outro Termo', 2076, 'pt');
    INSERT INTO saved_keyword_tags (id, project_id, name, normalized_name) VALUES
      ('${TAG_A}', '${PROJECT_A}', 'Jalecos', 'jalecos'),
      ('${TAG_B}', '${PROJECT_B}', 'Grupo B', 'grupo b');
    INSERT INTO saved_keyword_tag_assignments (saved_keyword_id, tag_id) VALUES
      ('sk-1', '${TAG_A}'),
      ('sk-b', '${TAG_B}');
  `);
});

describe("CompetitorHistoryService overview and term groups", () => {
  it("lists single vs multiple dates, project-scoped rivals, and term groups", async () => {
    await CompetitorHistoryService.saveFromGapReport({
      projectId: PROJECT_A,
      capturedDate: "2026-12-01",
      report: makeGapReport([
        makeItem("jaleco medico", 8, "https://rival1.com.br/m"),
        makeItem("avental", 4, "https://rival1.com.br/a"),
      ]),
    });

    const single = await CompetitorHistoryService.getOverview({
      projectId: PROJECT_A,
      projectDefaults: {
        domain: "jaleca.com.br",
        locationCode: 2076,
        languageCode: "pt",
      },
      device: "all",
    });
    expect(single.dates).toEqual(["2026-12-01"]);
    expect(single.domains).toEqual([
      { domain: "jaleca.com.br", isTarget: true, label: null },
      { domain: "rival1.com.br", isTarget: false, label: null },
      { domain: "rival2.com.br", isTarget: false, label: "Rival 2" },
    ]);
    expect(single.termGroups).toEqual([
      expect.objectContaining({ id: TAG_A, name: "Jalecos", keywordCount: 1 }),
    ]);

    await CompetitorHistoryService.saveFromGapReport({
      projectId: PROJECT_A,
      capturedDate: "2026-12-08",
      report: makeGapReport([
        makeItem("jaleco medico", 3, "https://rival1.com.br/m"),
        makeItem("avental", 7, "https://rival1.com.br/a"),
      ]),
    });

    const filtered = await CompetitorHistoryService.getChanges({
      projectId: PROJECT_A,
      fromDate: "2026-12-01",
      toDate: "2026-12-08",
      locationCode: 2076,
      languageCode: "pt",
      device: "all",
      tagId: TAG_A,
      limit: 50,
    });
    expect(filtered).toEqual([
      expect.objectContaining({
        domain: "rival1.com.br",
        keyword: "jaleco medico",
        kind: "moved",
        positionDelta: -5,
      }),
    ]);

    const crossTenant = await CompetitorHistoryService.getChanges({
      projectId: PROJECT_A,
      fromDate: "2026-12-01",
      toDate: "2026-12-08",
      locationCode: 2076,
      languageCode: "pt",
      device: "all",
      tagId: TAG_B,
      limit: 50,
    });
    expect(crossTenant).toEqual([]);
  });
});
