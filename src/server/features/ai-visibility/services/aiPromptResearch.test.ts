import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("cloudflare:workers", () => ({ waitUntil: vi.fn() }));

const {
  assertPaidPlan,
  mentionsSearch,
  generateText,
  billResearchSpend,
  isHosted,
  creditsDepleted,
  getCached,
  getTracker,
  listResearchKeywords,
  getGscConnection,
  getGscPerformance,
} = vi.hoisted(() => ({
  assertPaidPlan: vi.fn(),
  mentionsSearch: vi.fn(),
  generateText: vi.fn(),
  billResearchSpend: vi.fn(),
  isHosted: vi.fn(),
  creditsDepleted: vi.fn(),
  getCached: vi.fn(),
  getTracker: vi.fn(),
  listResearchKeywords: vi.fn(),
  getGscConnection: vi.fn(),
  getGscPerformance: vi.fn(),
}));

vi.mock("ai", () => ({
  generateText,
  Output: { object: (value: unknown) => value },
}));
vi.mock("@/server/lib/openrouter", () => ({
  buildChatAgentModel: vi.fn(),
  requireOpenRouterAccess: async () => ({ apiKey: "key" }),
}));
vi.mock("@/server/lib/chatAgent", () => ({
  requireOpenRouterCostUsd: () => 0.003,
}));
vi.mock("@/server/lib/runtime-env", () => ({
  getRequiredEnvValue: async () => "key",
  getOptionalEnvValue: vi.fn(),
  isHostedServerAuthMode: isHosted,
}));
vi.mock("@/server/billing/researchSpend", () => ({ billResearchSpend }));
vi.mock("@/server/billing/subscription", () => ({
  checkUsageCreditsDepleted: creditsDepleted,
}));
vi.mock("@/server/lib/dataforseo", () => ({
  CHATGPT_LANGUAGE_CODE: "en",
  CHATGPT_LOCATION_CODE: 2840,
  GOOGLE_BR_LANGUAGE_CODE: "pt",
  GOOGLE_BR_LOCATION_CODE: 2076,
  createDataforseoClient: () => ({ aiSearch: { mentionsSearch } }),
}));
vi.mock("@/server/lib/r2-cache", () => ({
  buildCacheKey: async (
    prefix: string,
    params: { locationCode?: number; languageCode?: string; platform?: string },
  ) =>
    `${prefix}:${params.locationCode ?? ""}:${params.languageCode ?? ""}:${params.platform ?? ""}`,
  getCached,
  setCached: async () => undefined,
}));
vi.mock("@/server/features/gsc/services/GscService", () => ({
  GscService: {
    getConnection: getGscConnection,
    getPerformance: getGscPerformance,
  },
}));
vi.mock("./aiVisibilityState", () => ({ getTracker }));
vi.mock("@/server/features/ai-search/services/access", () => ({
  assertPaidAiSearchPlan: assertPaidPlan,
}));
vi.mock("../repositories/AiVisibilityRepository", () => ({
  AiVisibilityRepository: { listResearchKeywords },
}));
vi.mock("@/server/features/projects/repositories/ProjectRepository", () => ({
  ProjectRepository: { getProjectForOrganization: async () => null },
}));
vi.mock(
  "@/server/features/project-context/repositories/ProjectContextRepository",
  () => ({ ProjectContextRepository: { listSections: async () => [] } }),
);

import { aiPromptResearchOutput } from "@/server/mcp/tools/ai-visibility-output-schemas";
import { researchAiPromptsSchema } from "@/types/schemas/aiPromptResearch";
import { listAiResearchKeywords, researchAiPrompts } from "./aiPromptResearch";
import { customer } from "./aiVisibilityTestFixtures";

const input = { projectId: "project", keyword: "seo tool" } as const;

function resetDefaults() {
  assertPaidPlan.mockResolvedValue(undefined);
  isHosted.mockResolvedValue(true);
  creditsDepleted.mockResolvedValue({ depleted: false });
  getCached.mockResolvedValue(null);
  getGscConnection.mockResolvedValue(null);
  getGscPerformance.mockResolvedValue({
    siteUrl: "sc-domain:jaleca.com.br",
    connectedBy: null,
    request: {},
    rows: [],
  });
  getTracker.mockResolvedValue({
    brands: [{ own: true, name: "OpenSEO", domain: "openseo.so", aliases: [] }],
    prompts: [{ text: "Is Moz a good SEO tool?", archived: false }],
  });
  mentionsSearch.mockResolvedValue([
    {
      question: "what is the most accurate seo tool?",
      answer: "Ahrefs or OpenSEO.",
      ai_search_volume: 40,
      sources: [{ domain: "www.openseo.so", url: "https://www.openseo.so/a" }],
    },
    {
      question: "What is the most accurate SEO tool in 2026?",
      ai_search_volume: 138,
      sources: [{ domain: "forbes.com", url: "https://forbes.com/b" }],
    },
    { question: "is moz a good seo tool?", ai_search_volume: 71 },
    {
      question: "what does the seo tool and die company make?",
      ai_search_volume: 90,
    },
  ]);
  generateText.mockImplementation(
    async ({ onStepFinish }: { onStepFinish: (step: object) => unknown }) => {
      await onStepFinish({});
      return { output: { relevant: [0, 1, 2] } };
    },
  );
}

describe("researchAiPrompts (default US market & guards)", () => {
  beforeEach(resetDefaults);

  it("reads US English ChatGPT prompts by default, merges near-duplicates, and flags the project", async () => {
    const result = await researchAiPrompts(input, customer);

    expect(mentionsSearch).toHaveBeenCalledWith(
      expect.objectContaining({
        platform: "chat_gpt",
        locationCode: 2840,
        languageCode: "en",
      }),
    );
    expect(result).toMatchObject({
      market: "us",
      locationCode: 2840,
      languageCode: "en",
      origin: "chatgpt_us",
      fallbackUsed: false,
      realPromptVolumeUnknown: true,
    });
    expect(result.prompts).toMatchObject([
      {
        text: "What is the most accurate SEO tool in 2026?",
        variants: ["What is the most accurate seo tool?"],
        ownDomainCited: true,
        brandMentioned: true,
        tracked: false,
        origin: "chatgpt_us",
      },
      {
        text: "Is moz a good seo tool?",
        tracked: true,
        sources: [],
        origin: "chatgpt_us",
      },
    ]);
    expect(aiPromptResearchOutput.safeParse(result).success).toBe(true);
    expect(billResearchSpend).toHaveBeenCalledWith(
      expect.objectContaining({ projectId: "project" }),
      [expect.objectContaining({ provider: "openrouter", costUsd: 0.003 })],
    );
  });

  it("refuses research when hosted credits are used up before buying any data", async () => {
    creditsDepleted.mockResolvedValue({ depleted: true });
    await expect(researchAiPrompts(input, customer)).rejects.toMatchObject({
      code: "INSUFFICIENT_CREDITS",
    });
    expect(mentionsSearch).not.toHaveBeenCalled();
    expect(generateText).not.toHaveBeenCalled();
  });

  it("refuses research without the paid plan before buying any data", async () => {
    assertPaidPlan.mockRejectedValue(new Error("PAYMENT_REQUIRED"));
    await expect(researchAiPrompts(input, customer)).rejects.toThrow(
      "PAYMENT_REQUIRED",
    );
    expect(mentionsSearch).not.toHaveBeenCalled();
    expect(generateText).not.toHaveBeenCalled();
  });

  it("defaults market to us in input validation and rejects unknown markets", () => {
    const projectId = "00000000-0000-4000-8000-000000000001";
    expect(
      researchAiPromptsSchema.parse({ projectId, keyword: "jaleco" }).market,
    ).toBe("us");
    expect(
      researchAiPromptsSchema.parse({
        projectId,
        keyword: "jaleco",
        market: "br",
      }).market,
    ).toBe("br");
    expect(
      researchAiPromptsSchema.safeParse({
        projectId,
        keyword: "jaleco",
        market: "fr",
      }).success,
    ).toBe(false);
  });
});

describe("listAiResearchKeywords", () => {
  it("lists setup keywords, then tracker topics except General, without a provider call", async () => {
    getTracker.mockResolvedValue({
      topics: ["Backlinks", "General", "SEO tool"],
    });
    listResearchKeywords.mockResolvedValue(["Rank tracker", "seo tool"]);

    const result = await listAiResearchKeywords({ projectId: "project" });

    expect(result.keywords).toEqual(["rank tracker", "seo tool", "backlinks"]);
  });
});
