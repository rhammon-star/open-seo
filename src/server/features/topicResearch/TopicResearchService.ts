import { sort } from "remeda";
import { z } from "zod";
import type { BillingCustomerContext } from "@/server/billing/subscription";
import { GscService } from "@/server/features/gsc/services/GscService";
import { KeywordResearchRepository } from "@/server/features/keywords/repositories/KeywordResearchRepository";
import { SavedKeywordTagsRepository } from "@/server/features/keywords/repositories/SavedKeywordTagsRepository";
import { KeywordResearchService } from "@/server/features/keywords/services/KeywordResearchService";
import { StrategyService } from "@/server/features/strategy/services/StrategyService";
import { createDataforseoClient } from "@/server/lib/dataforseo";
import { AppError } from "@/server/lib/errors";
import { GscNotConnectedError } from "@/server/lib/gscErrors";
import {
  computeTrend,
  inferTopicIntent,
  mergeTopicIdeas,
  sourceFromTagName,
  TOPIC_TAG_NAME,
  topicKey,
  topicSourceTagName,
  type TopicCandidate,
} from "@/shared/topicResearch";
import type {
  GetTopicIdeasInput,
  SavedTopic,
  SaveTopicInput,
  SaveTopicResult,
  TopicIdeasResponse,
  TopicSource,
} from "@/types/schemas/topicResearch";

type TopicResearchContext = BillingCustomerContext & {
  projectId: string;
  locationCode: number;
  languageCode: string;
};

const GSC_ROW_LIMIT = 1000;
const MAX_SUGGESTIONS = 150;

// DataForSEO's SERP item schema passes unknown fields through; the "People
// also ask" block carries its questions as nested items with a title.
const peopleAlsoAskSchema = z.object({
  type: z.literal("people_also_ask"),
  items: z
    .array(z.object({ title: z.string().nullable().optional() }).passthrough())
    .nullable()
    .optional(),
});

async function listSavedTopics(
  context: TopicResearchContext,
): Promise<SavedTopic[]> {
  const result = await KeywordResearchRepository.listSavedKeywordsByProject({
    projectId: context.projectId,
    tagNames: [TOPIC_TAG_NAME],
    page: 1,
    pageSize: 500,
    sort: "createdAt",
    order: "desc",
  });
  return result.rows
    .filter(
      ({ row }) =>
        row.locationCode === context.locationCode &&
        row.languageCode === context.languageCode,
    )
    .map(({ row, tags }) => ({
      savedKeywordId: row.id,
      keyword: row.keyword,
      source:
        tags.map((tag) => sourceFromTagName(tag.name)).find((s) => s != null) ??
        null,
      createdAt: row.createdAt,
    }));
}

/** GSC queries containing the group's main term, with the page that ranks. */
async function fetchGscCandidates(
  projectId: string,
  term: string,
  languageCode: string,
): Promise<TopicCandidate[]> {
  const result = await GscService.getPerformance({
    projectId,
    dimensions: ["query", "page"],
    dateRange: "last_3_months",
    filters: [{ dimension: "query", operator: "contains", expression: term }],
    rowLimit: GSC_ROW_LIMIT,
  });
  // Keep the best-positioned page per query.
  const bestByQuery = new Map<string, TopicCandidate>();
  for (const row of result.rows) {
    const [query, page] = row.keys ?? [];
    if (!query) continue;
    const current = bestByQuery.get(query);
    if (
      current?.existingPage?.position != null &&
      current.existingPage.position <= row.position
    )
      continue;
    bestByQuery.set(query, {
      keyword: query,
      source: "gsc_query",
      searchVolume: null,
      intent: inferTopicIntent(query, languageCode),
      trend: "unknown",
      existingPage: page
        ? {
            url: page,
            position: Math.round(row.position * 10) / 10,
            clicks: row.clicks,
          }
        : null,
    });
  }
  return [...bestByQuery.values()];
}

async function fetchPaidCandidates(
  context: TopicResearchContext,
  seed: string,
): Promise<TopicCandidate[]> {
  const billing: BillingCustomerContext = {
    organizationId: context.organizationId,
    userEmail: context.userEmail,
    userId: context.userId,
    projectId: context.projectId,
  };
  const [research, serpItems] = await Promise.all([
    KeywordResearchService.research(
      {
        projectId: context.projectId,
        keywords: [seed],
        locationCode: context.locationCode,
        languageCode: context.languageCode,
        resultLimit: 150,
        mode: "auto",
        clickstream: false,
        groupKeywords: false,
      },
      billing,
    ),
    createDataforseoClient(billing).serp.live({
      keyword: seed,
      locationCode: context.locationCode,
      languageCode: context.languageCode,
      depth: 10,
    }),
  ]);

  const suggestions: TopicCandidate[] = research.rows
    .slice(0, MAX_SUGGESTIONS)
    .map((row) => ({
      keyword: row.keyword,
      source: "suggestion",
      searchVolume: row.searchVolume,
      intent: inferTopicIntent(row.keyword, context.languageCode, row.intent),
      trend: computeTrend(row.trend),
      existingPage: null,
    }));

  const questions: TopicCandidate[] = serpItems.flatMap((item) => {
    const parsed = peopleAlsoAskSchema.safeParse(item);
    if (!parsed.success) return [];
    return (parsed.data.items ?? []).flatMap((question) =>
      question.title
        ? [
            {
              keyword: question.title,
              source: "serp_question" as const,
              searchVolume: null,
              intent: "informational" as const,
              trend: "unknown" as const,
              existingPage: null,
            },
          ]
        : [],
    );
  });

  return [...suggestions, ...questions];
}

/** Longest word of the main keyword: broad enough to catch GSC variations. */
function gscTerm(keyword: string): string {
  const words = topicKey(keyword)
    .split(" ")
    .filter((word) => word.length >= 3);
  return sort(words, (a, b) => b.length - a.length)[0] ?? keyword;
}

async function getIdeas(
  context: TopicResearchContext,
  input: Pick<
    GetTopicIdeasInput,
    "groupId" | "includeGsc" | "includePaidSources"
  >,
): Promise<TopicIdeasResponse> {
  const plan = await StrategyService.getPlan(
    {
      organizationId: context.organizationId,
      projectId: context.projectId,
      project: {
        domain: null,
        locationCode: context.locationCode,
        languageCode: context.languageCode,
      },
    },
    {},
  );
  const group = plan.groups.find((item) => item.id === input.groupId);
  if (!group) {
    throw new AppError(
      "NOT_FOUND",
      "Grupo de estratégia não encontrado neste projeto.",
    );
  }
  const seed = group.primaryKeyword ?? group.keywords[0]?.keyword ?? group.name;
  const limitations: string[] = [];

  const candidates: TopicCandidate[] = group.keywords.map((keyword) => ({
    keyword: keyword.keyword,
    source: "group",
    searchVolume: keyword.searchVolume,
    intent: inferTopicIntent(
      keyword.keyword,
      context.languageCode,
      keyword.intent,
    ),
    trend: "unknown",
    existingPage: keyword.rankingUrl
      ? {
          url: keyword.rankingUrl,
          position: keyword.rankingPosition,
          clicks: null,
        }
      : group.targetType === "existing" && group.targetUrl
        ? { url: group.targetUrl, position: null, clicks: null }
        : null,
  }));

  const [gsc, paid, savedTopics] = await Promise.all([
    input.includeGsc
      ? fetchGscCandidates(
          context.projectId,
          gscTerm(seed),
          context.languageCode,
        ).catch((error: unknown) => {
          limitations.push(
            error instanceof GscNotConnectedError
              ? "Search Console não conectado: consultas e páginas existentes do GSC ficaram de fora."
              : "Não foi possível consultar o Search Console agora.",
          );
          return [];
        })
      : Promise.resolve([]),
    input.includePaidSources
      ? fetchPaidCandidates(context, seed)
      : Promise.resolve([]),
    listSavedTopics(context),
  ]);

  if (!input.includePaidSources) {
    limitations.push(
      "Sugestões de palavras e perguntas da SERP não foram consultadas (consomem créditos).",
    );
  }
  if (input.includeGsc) {
    limitations.push(
      "O Search Console não separa por idioma; as consultas cobrem todos os países da propriedade.",
    );
  }

  const savedTopicKeys = new Map(
    savedTopics.map((topic) => [topicKey(topic.keyword), topic.source]),
  );

  return {
    groupId: group.id,
    groupName: group.name,
    locationCode: context.locationCode,
    languageCode: context.languageCode,
    ideas: mergeTopicIdeas([...candidates, ...gsc, ...paid], {
      languageCode: context.languageCode,
      savedTopicKeys,
    }),
    savedTopics,
    limitations,
  };
}

async function saveTopic(
  context: TopicResearchContext,
  input: Pick<SaveTopicInput, "keyword" | "source">,
): Promise<SaveTopicResult> {
  const keyword = input.keyword.trim().toLowerCase();
  const existing = (await listSavedTopics(context)).find(
    (topic) => topicKey(topic.keyword) === topicKey(keyword),
  );
  if (existing) {
    return {
      savedKeywordId: existing.savedKeywordId,
      keyword: existing.keyword,
      source: existing.source ?? input.source,
      alreadySaved: true,
    };
  }

  const [row] = await KeywordResearchRepository.saveKeywordsToProject({
    projectId: context.projectId,
    keywords: [keyword],
    locationCode: context.locationCode,
    languageCode: context.languageCode,
  });
  if (!row)
    throw new AppError("INTERNAL_ERROR", "Não foi possível salvar a pauta.");

  await SavedKeywordTagsRepository.addTagsToSavedKeywords({
    projectId: context.projectId,
    savedKeywordIds: [row.id],
    tagNames: [TOPIC_TAG_NAME, topicSourceTagName(input.source)],
  });
  return {
    savedKeywordId: row.id,
    keyword: row.keyword,
    source: input.source satisfies TopicSource,
    alreadySaved: false,
  };
}

export const TopicResearchService = { getIdeas, saveTopic } as const;
