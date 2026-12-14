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
import { researchAiPrompts } from "./aiPromptResearch";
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

describe("researchAiPrompts (Brazil / pt-BR & cache segregation)", () => {
  beforeEach(resetDefaults);

  it("queries Google in Brazil (2076/pt) without falling back to US English", async () => {
    getTracker.mockResolvedValue({
      brands: [
        { own: true, name: "Jaleca", domain: "jaleca.com.br", aliases: [] },
      ],
      prompts: [],
    });
    mentionsSearch.mockResolvedValue([
      {
        question: "qual o melhor jaleco médico em 2026?",
        answer: "A Jaleca oferece modelos de tecido tecnológico.",
        ai_search_volume: 90,
        sources: [
          { domain: "jaleca.com.br", url: "https://jaleca.com.br/jalecos" },
        ],
      },
      {
        question: "qual melhor jaleco médico?",
        answer: "Modelos confortáveis de jaleco médico.",
        ai_search_volume: 30,
        sources: [],
      },
    ]);
    generateText.mockImplementation(
      async ({ onStepFinish }: { onStepFinish: (step: object) => unknown }) => {
        await onStepFinish({});
        return { output: { relevant: [0, 1] } };
      },
    );

    const result = await researchAiPrompts(
      { projectId: "project", keyword: "jaleco médico", market: "br" },
      customer,
    );

    expect(mentionsSearch).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        platform: "google",
        locationCode: 2076,
        languageCode: "pt",
      }),
    );
    expect(result).toMatchObject({
      market: "br",
      locationCode: 2076,
      languageCode: "pt",
      origin: "google_br",
      fallbackUsed: false,
      realPromptVolumeUnknown: true,
    });
    expect(result.notice).toContain("volume de prompts reais é desconhecido");
    expect(result.prompts).toMatchObject([
      {
        text: "Qual o melhor jaleco médico em 2026?",
        variants: ["Qual melhor jaleco médico?"],
        ownDomainCited: true,
        brandMentioned: true,
        origin: "google_br",
      },
    ]);
    expect(aiPromptResearchOutput.safeParse(result).success).toBe(true);
  });

  it("falls back to observed Brazilian Search Console queries with explicit origin when native BR coverage is absent", async () => {
    mentionsSearch.mockResolvedValue([]);
    getGscConnection.mockResolvedValue({
      projectId: "project",
      siteUrl: "sc-domain:jaleca.com.br",
    });
    getGscPerformance.mockResolvedValue({
      siteUrl: "sc-domain:jaleca.com.br",
      connectedBy: "team@jaleca.com.br",
      request: {},
      rows: [
        {
          keys: ["como lavar jaleco branco"],
          clicks: 25,
          impressions: 420,
          ctr: 0.06,
          position: 4,
        },
        {
          keys: ["qual tecido de jaleco não amassa"],
          clicks: 12,
          impressions: 310,
          ctr: 0.04,
          position: 6,
        },
      ],
    });
    getTracker.mockResolvedValue({
      brands: [],
      prompts: [{ text: "Como lavar jaleco branco", archived: false }],
    });

    const result = await researchAiPrompts(
      { projectId: "project", keyword: "jaleco", market: "br" },
      customer,
    );

    expect(mentionsSearch).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        platform: "google",
        locationCode: 2076,
        languageCode: "pt",
      }),
    );
    expect(generateText).not.toHaveBeenCalled();
    expect(getGscPerformance).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: "project",
        filters: [
          { dimension: "country", operator: "equals", expression: "BRA" },
          { dimension: "query", operator: "contains", expression: "jaleco" },
        ],
      }),
    );
    expect(result).toMatchObject({
      market: "br",
      locationCode: 2076,
      languageCode: "pt",
      origin: "gsc_br",
      fallbackUsed: true,
      realPromptVolumeUnknown: true,
    });
    expect(result.prompts).toMatchObject([
      { text: "Como lavar jaleco branco", tracked: true, origin: "gsc_br" },
      {
        text: "Qual tecido de jaleco não amassa",
        tracked: false,
        origin: "gsc_br",
      },
    ]);
  });

  it("derives explicit Portuguese suggestions when native BR coverage and GSC queries are absent, never falling back to English", async () => {
    mentionsSearch.mockResolvedValue([]);

    const result = await researchAiPrompts(
      { projectId: "project", keyword: "jaleco médico", market: "br" },
      customer,
    );

    expect(mentionsSearch).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        platform: "google",
        locationCode: 2076,
        languageCode: "pt",
      }),
    );
    expect(generateText).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      market: "br",
      locationCode: 2076,
      languageCode: "pt",
      origin: "derived_pt_br",
      fallbackUsed: true,
      realPromptVolumeUnknown: true,
    });
    expect(result.prompts.length).toBeGreaterThan(0);
    expect(
      result.prompts.every(
        (p) =>
          p.origin === "derived_pt_br" &&
          p.text.toLowerCase().includes("jaleco médico"),
      ),
    ).toBe(true);
  });

  it("segregates research and relevance caches by country and language", async () => {
    getCached.mockImplementation(async (key: string) => {
      if (key === "ai-visibility:prompt-research:2840:en:chat_gpt") {
        return {
          prompts: [
            {
              question: "which seo tool is free?",
              answer: "",
              volume: 45,
              sources: [],
            },
          ],
        };
      }
      if (key === "ai-visibility:prompt-relevance:2840:en:")
        return ["which seo tool is free?"];
      return null;
    });

    const usResult = await researchAiPrompts(input, customer);
    expect(mentionsSearch).not.toHaveBeenCalled();
    expect(usResult.prompts[0]?.text).toBe("Which seo tool is free?");

    mentionsSearch.mockResolvedValue([]);
    const brResult = await researchAiPrompts(
      { ...input, market: "br" },
      customer,
    );
    expect(mentionsSearch).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        platform: "google",
        locationCode: 2076,
        languageCode: "pt",
      }),
    );
    expect(brResult.origin).toBe("derived_pt_br");
    expect(brResult.prompts[0]?.text).not.toBe("Which seo tool is free?");
  });
});
