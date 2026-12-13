import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as PersonalDifficultyRepoModule from "@/server/features/personalDifficulty/repositories/PersonalDifficultyRepository";
import { StrategyService } from "@/server/features/strategy/services/StrategyService";
import {
  seedStrategyTestData,
  STRATEGY_CTX_A,
  STRATEGY_CTX_B,
  STRATEGY_TEST_PROJECT_A,
} from "@/server/features/strategy/strategyTestFixtures";
import { cannibalizationCases, cannibalizationCaseUrls } from "@/db/schema";

const { testDb, getCachedSerpItems, getCachedBacklinksProfile } =
  await vi.hoisted(async () => {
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
      getCachedSerpItems: vi.fn(),
      getCachedBacklinksProfile: vi.fn(),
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
vi.mock(
  "@/server/features/personalDifficulty/repositories/PersonalDifficultyRepository",
  async (importOriginal) => {
    const actual = await importOriginal<typeof PersonalDifficultyRepoModule>();
    return {
      PersonalDifficultyRepository: {
        ...actual.PersonalDifficultyRepository,
        getCachedSerpItems,
        getCachedBacklinksProfile,
      },
    };
  },
);

describe("StrategyService persistence, 020 signals, conflicts, and project isolation", () => {
  beforeEach(async () => {
    await seedStrategyTestData(testDb.client, testDb.db);
    getCachedBacklinksProfile.mockResolvedValue(null);
    getCachedSerpItems.mockImplementation(async (input: { keyword: string }) => {
      if (input.keyword.includes("jaleco feminino")) {
        return [
          {
            rank: 1,
            title: "Jaleco Feminino",
            url: "https://loja1.com.br/jaleco-feminino",
            domain: "loja1.com.br",
            description: "Jaleco feminino",
            referringDomains: 120,
            backlinks: 800,
          },
          {
            rank: 2,
            title: "Jaleco Feminino Acinturado",
            url: "https://jaleca.com.br/categorias/jaleco-feminino",
            domain: "jaleca.com.br",
            description: "Jaleco feminino acinturado",
            referringDomains: 75,
            backlinks: 520,
          },
        ];
      }
      return [];
    });
  });

  it("clusters saved keywords with 020 personal difficulty, persists mapping, and recovers it on reload", async () => {
    const initial = await StrategyService.getPlan(STRATEGY_CTX_A, {});
    expect(initial.groups).toHaveLength(0);
    expect(initial.projectContextSummary).toContain("jalecos profissionais");
    expect(initial.suggestedGroups).toHaveLength(2);

    const categorySuggestion = initial.suggestedGroups.find(
      (g) => g.primaryKeyword === "jaleco feminino",
    );
    expect(categorySuggestion?.groupingBasis).toBe("serp_overlap");
    expect(categorySuggestion?.targetType).toBe("existing");
    expect(categorySuggestion?.targetUrl).toBe(
      "https://jaleca.com.br/categorias/jaleco-feminino",
    );
    expect(categorySuggestion?.metrics.avgPersonalDifficulty).not.toBeNull();

    const applied = await StrategyService.applySuggestions(STRATEGY_CTX_A, {
      groups: initial.suggestedGroups.map((s) => ({
        name: s.name,
        intent: s.intent,
        pageType: s.pageType,
        targetType: s.targetType,
        targetUrl: s.targetUrl,
        status: "planned",
        notes: s.targetReason,
        keywordIds: s.keywords.map((k) => k.id),
        primaryKeywordId: s.primaryKeywordId,
        groupingBasis: s.groupingBasis,
        serpOverlapScore: s.serpOverlapScore,
      })),
    });
    expect(applied.createdCount).toBe(2);

    const reloaded = await StrategyService.getPlan(STRATEGY_CTX_A, {});
    expect(reloaded.groups).toHaveLength(2);
    expect(reloaded.suggestedGroups).toHaveLength(0);
    expect(reloaded.summary.mappedKeywordsCount).toBe(3);
    expect(reloaded.summary.totalPlannedVolume).toBe(4400);
  });

  it("detects duplicate destination URLs and active cannibalization conflicts on persisted groups", async () => {
    const now = new Date().toISOString();
    await testDb.db.insert(cannibalizationCases).values({
      id: "can-1",
      projectId: STRATEGY_TEST_PROJECT_A,
      caseKey: "jaleco-feminino-br",
      query: "jaleco feminino",
      normalizedQuery: "jaleco feminino",
      domain: "jaleca.com.br",
      locationCode: 2076,
      languageCode: "pt",
      device: "desktop",
      status: "open",
      latestClassification: "probable_conflict",
      latestSeverity: "high",
      latestConfidenceScore: 85,
      latestIsHypothesis: false,
      primaryUrl: "https://jaleca.com.br/categorias/jaleco-feminino",
      firstDetectedAt: now,
      lastEvaluatedAt: now,
      createdAt: now,
      updatedAt: now,
    });
    await testDb.db.insert(cannibalizationCaseUrls).values({
      id: "can-u1",
      caseId: "can-1",
      url: "https://jaleca.com.br/categorias/jaleco-feminino",
      normalizedUrl: "jaleca.com.br/categorias/jaleco-feminino",
      pageRole: "category",
      isPrimary: true,
      isActiveInLatest: true,
      firstSeenAt: now,
      lastSeenAt: now,
    });

    await StrategyService.saveGroup(STRATEGY_CTX_A, {
      name: "Categoria Jaleco Feminino",
      intent: "commercial",
      pageType: "category",
      targetType: "existing",
      targetUrl: "https://jaleca.com.br/categorias/jaleco-feminino",
      status: "planned",
      notes: null,
      keywordIds: ["kw-a1"],
      primaryKeywordId: "kw-a1",
      groupingBasis: "manual",
      serpOverlapScore: null,
    });
    await StrategyService.saveGroup(STRATEGY_CTX_A, {
      name: "Subcategoria Acinturado",
      intent: "commercial",
      pageType: "category",
      targetType: "existing",
      targetUrl: "/categorias/jaleco-feminino/",
      status: "planned",
      notes: null,
      keywordIds: ["kw-a2"],
      primaryKeywordId: "kw-a2",
      groupingBasis: "manual",
      serpOverlapScore: null,
    });

    const plan = await StrategyService.getPlan(STRATEGY_CTX_A, {});
    expect(plan.summary.conflictGroupsCount).toBe(2);
    const firstConflicts = plan.groups[0]?.conflicts.map((c) => c.type) ?? [];
    expect(firstConflicts).toContain("duplicate_target_url");
    expect(firstConflicts).toContain("cannibalization_case");
  });

  it("enforces strict project isolation across reads, updates, keyword attachment, and deletes", async () => {
    const { groupId } = await StrategyService.saveGroup(STRATEGY_CTX_A, {
      name: "Grupo Jaleca",
      intent: "commercial",
      pageType: "category",
      targetType: "proposed",
      targetUrl: "https://jaleca.com.br/categorias/jaleco-feminino",
      status: "planned",
      notes: null,
      keywordIds: ["kw-a1"],
      primaryKeywordId: "kw-a1",
      groupingBasis: "manual",
      serpOverlapScore: null,
    });

    const planB = await StrategyService.getPlan(STRATEGY_CTX_B, {});
    expect(planB.groups).toHaveLength(0);

    await expect(
      StrategyService.saveGroup(STRATEGY_CTX_B, {
        groupId,
        name: "Tentativa indevida",
        intent: "commercial",
        pageType: "category",
        targetType: "unassigned",
        targetUrl: null,
        status: "draft",
        notes: null,
        keywordIds: ["kw-b1"],
        primaryKeywordId: "kw-b1",
        groupingBasis: "manual",
        serpOverlapScore: null,
      }),
    ).rejects.toThrow("Grupo estratégico não encontrado.");

    await expect(
      StrategyService.deleteGroup(STRATEGY_CTX_B, { groupId }),
    ).rejects.toThrow("Grupo estratégico não encontrado.");

    await expect(
      StrategyService.saveGroup(STRATEGY_CTX_B, {
        name: "Grupo B com termo alheio",
        intent: "commercial",
        pageType: "landing",
        targetType: "proposed",
        targetUrl: "https://outro.com.br/crm",
        status: "planned",
        notes: null,
        keywordIds: ["kw-a1"],
        primaryKeywordId: "kw-a1",
        groupingBasis: "manual",
        serpOverlapScore: null,
      }),
    ).rejects.toThrow("não pertencem a este projeto");

    const planA = await StrategyService.getPlan(STRATEGY_CTX_A, {});
    expect(planA.groups).toHaveLength(1);
    expect(planA.groups[0]?.id).toBe(groupId);
  });
});
