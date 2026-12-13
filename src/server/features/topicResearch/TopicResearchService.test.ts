import { beforeEach, describe, expect, it, vi } from "vitest";
import { StrategyService } from "@/server/features/strategy/services/StrategyService";
import {
  seedStrategyTestData,
  STRATEGY_CTX_A,
  STRATEGY_TEST_ORG_ID,
  STRATEGY_TEST_PROJECT_A,
  STRATEGY_TEST_PROJECT_B,
} from "@/server/features/strategy/strategyTestFixtures";
import { TopicResearchService } from "@/server/features/topicResearch/TopicResearchService";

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
  return {
    testDb: { client, db: drizzle(client) },
    getPerformance: vi.fn(),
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
vi.mock("@/server/features/gsc/services/GscService", () => ({
  GscService: { getPerformance },
}));

const context = (projectId: string) => ({
  organizationId: STRATEGY_TEST_ORG_ID,
  userEmail: "user@example.com",
  userId: "user-1",
  projectId,
  locationCode: 2076,
  languageCode: "pt",
});

describe("TopicResearchService", () => {
  let groupId: string;

  beforeEach(async () => {
    await testDb.client.executeMultiple(`
      DELETE FROM saved_keyword_tag_assignments;
      DELETE FROM saved_keyword_tags;
    `);
    await seedStrategyTestData(testDb.client, testDb.db);
    const group = await StrategyService.saveGroup(STRATEGY_CTX_A, {
      name: "Cuidados com jaleco",
      intent: "informational",
      pageType: "guide",
      targetType: "unassigned",
      targetUrl: null,
      status: "planned",
      notes: null,
      keywordIds: ["kw-a3"],
      primaryKeywordId: "kw-a3",
      groupingBasis: "manual",
      serpOverlapScore: null,
    });
    groupId = group.groupId;
    getPerformance.mockResolvedValue({
      rows: [
        // Same query as the group keyword, with accents: must merge.
        {
          keys: [
            "Como lavar jaleco branco",
            "https://jaleca.com.br/blog/lavar",
          ],
          clicks: 12,
          impressions: 300,
          ctr: 0.04,
          position: 6.3,
        },
        {
          keys: ["qual tecido de jaleco é melhor", "https://jaleca.com.br/p/x"],
          clicks: 0,
          impressions: 40,
          ctr: 0,
          position: 41,
        },
      ],
    });
  });

  it("merges sources, flags covered content, and saves a topic once with its source", async () => {
    const first = await TopicResearchService.getIdeas(
      context(STRATEGY_TEST_PROJECT_A),
      { groupId, includeGsc: true, includePaidSources: false },
    );
    expect(first.ideas).toHaveLength(2);
    const washing = first.ideas.find(
      (i) => i.key === "como lavar jaleco branco",
    );
    expect(washing?.sources).toEqual(["gsc_query", "group"]);
    expect(washing?.coverage).toBe("existing_page");
    expect(washing?.existingPage?.url).toBe("https://jaleca.com.br/blog/lavar");
    const fabric = first.ideas.find((i) => i.keyword.startsWith("qual tecido"));
    expect(fabric?.isQuestion).toBe(true);

    const saved = await TopicResearchService.saveTopic(
      context(STRATEGY_TEST_PROJECT_A),
      { keyword: "Qual tecido de jaleco é melhor", source: "gsc_query" },
    );
    expect(saved.alreadySaved).toBe(false);

    const again = await TopicResearchService.saveTopic(
      context(STRATEGY_TEST_PROJECT_A),
      { keyword: "qual tecido de jaleco e melhor", source: "suggestion" },
    );
    expect(again).toMatchObject({ alreadySaved: true, source: "gsc_query" });

    const second = await TopicResearchService.getIdeas(
      context(STRATEGY_TEST_PROJECT_A),
      { groupId, includeGsc: true, includePaidSources: false },
    );
    expect(second.savedTopics).toEqual([
      expect.objectContaining({
        keyword: "qual tecido de jaleco é melhor",
        source: "gsc_query",
      }),
    ]);
    expect(
      second.ideas.find((i) => i.keyword.startsWith("qual tecido"))?.coverage,
    ).toBe("saved_topic");
  });

  it("does not expose another project's group", async () => {
    await expect(
      TopicResearchService.getIdeas(context(STRATEGY_TEST_PROJECT_B), {
        groupId,
        includeGsc: false,
        includePaidSources: false,
      }),
    ).rejects.toThrow();
  });
});
