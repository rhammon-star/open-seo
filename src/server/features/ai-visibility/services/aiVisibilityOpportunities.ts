import { groupByProp, sort } from "remeda";
import { KeywordResearchRepository } from "@/server/features/keywords/repositories/KeywordResearchRepository";
import { AppError } from "@/server/lib/errors";
import type { AiEngine } from "@/shared/ai-visibility";
import { TOPIC_TAG_NAME, topicKey } from "@/shared/topicResearch";
import type {
  AiCitationOpportunities,
  AiCitationOpportunity,
  AiOpportunitiesInput,
  AiOpportunitySource,
  AiPlanOpportunityInput,
} from "@/types/schemas/ai-visibility";
import { getConfiguration } from "../repositories/aiVisibilityConfigurationRepository";
import { AiVisibilityOpportunityRepository as repo } from "../repositories/aiVisibilityOpportunityRepository";
import { listTrendRuns } from "../repositories/aiVisibilityTrendRepository";
import { ownedAiDomain } from "./aiVisibilityMatching";

const DAY_MS = 86_400_000;
const EVIDENCE_LIMIT = 5;
// Sits beside the 027 source tags ("Pauta: Grupo da estratégia", ...).
const AI_CITATION_TOPIC_TAG = `${TOPIC_TAG_NAME}: Citação em IA`;

/** Planning topics (saved keywords tagged "Pauta") of the tracker's market. */
async function listPlannedTopics(
  projectId: string,
  market: { locationCode: number; languageCode: string },
) {
  const result = await KeywordResearchRepository.listSavedKeywordsByProject({
    projectId,
    tagNames: [TOPIC_TAG_NAME],
    page: 1,
    pageSize: 500,
    sort: "createdAt",
    order: "desc",
  });
  const planned = new Map<
    string,
    { savedKeywordId: string; keyword: string }
  >();
  for (const { row } of result.rows)
    if (
      row.locationCode === market.locationCode &&
      row.languageCode === market.languageCode
    )
      planned.set(topicKey(row.keyword), {
        savedKeywordId: row.id,
        keyword: row.keyword,
      });
  return planned;
}

/**
 * Prompts whose answers cite tracked competitors but none of your pages, from
 * finished runs of the latest `days`. Recurring topics come first.
 */
export async function loadAiOpportunities(
  input: AiOpportunitiesInput,
): Promise<AiCitationOpportunities> {
  const end = Date.now();
  const start = new Date(end - input.days * DAY_MS).toISOString();
  const empty = {
    days: input.days,
    start,
    end: new Date(end).toISOString(),
    answered: 0,
    topics: [],
    rows: [],
  };
  const configuration = await getConfiguration(input.projectId);
  if (!configuration) return empty;
  const runIds = (await listTrendRuns(input.projectId, start)).map(
    (run) => run.id,
  );
  if (!runIds.length) return empty;
  const [answers, sources, brands, planned] = await Promise.all([
    repo.listAnswers(runIds),
    repo.listSources(runIds),
    repo.listBrands(runIds),
    listPlannedTopics(input.projectId, configuration.tracker),
  ]);
  const prompts = new Map(configuration.prompts.map((p) => [p.id, p]));
  const sourcesByAnswer = groupByProp(sources, "observationId");
  const brandsByAnswer = groupByProp(brands, "observationId");

  const rows = new Map<
    string,
    Omit<
      AiCitationOpportunity,
      "engines" | "sources" | "targetUrl" | "action"
    > & {
      engines: Set<AiEngine>;
      sources: Map<string, AiOpportunitySource>;
    }
  >();
  const answeredByPrompt = new Map<string, number>();
  // Own pages cited per topic, to point updates at an existing page.
  const ownPagesByTopic = new Map<string, Map<string, number>>();
  for (const answer of sort(answers, (a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  )) {
    const prompt = prompts.get(answer.promptId);
    if (!prompt) continue;
    answeredByPrompt.set(prompt.id, (answeredByPrompt.get(prompt.id) ?? 0) + 1);
    const answerBrands = brandsByAnswer[answer.observationId] ?? [];
    const own = answerBrands.find((b) => b.own);
    const competitors = answerBrands.filter((b) => !b.own);
    const cited = sourcesByAnswer[answer.observationId] ?? [];
    const ownCited = own
      ? cited.filter((s) => ownedAiDomain(s.domain, own.domain))
      : [];
    if (ownCited.length) {
      const pages =
        ownPagesByTopic.get(prompt.topic) ?? new Map<string, number>();
      for (const url of new Set(ownCited.map((s) => s.url)))
        pages.set(url, (pages.get(url) ?? 0) + 1);
      ownPagesByTopic.set(prompt.topic, pages);
      continue;
    }
    // Each competitor page once per answer, even when listed twice.
    const rival = new Map<string, AiOpportunitySource>();
    for (const source of cited) {
      const brand = competitors.find((b) =>
        ownedAiDomain(source.domain, b.domain),
      );
      if (brand && !rival.has(source.url))
        rival.set(source.url, {
          url: source.url,
          domain: source.domain,
          title: source.title,
          brand: brand.name,
          answers: 0,
        });
    }
    if (!rival.size) continue;
    const row = rows.get(prompt.id) ?? {
      promptId: prompt.id,
      promptText: prompt.text,
      topic: prompt.topic,
      answers: 0,
      answered: 0,
      engines: new Set<AiEngine>(),
      sources: new Map<string, AiOpportunitySource>(),
      evidence: [],
      plannedTopic: planned.get(topicKey(prompt.text)) ?? null,
    };
    row.answers++;
    row.engines.add(answer.engine);
    if (row.evidence.length < EVIDENCE_LIMIT)
      row.evidence.push({
        observationId: answer.observationId,
        engine: answer.engine,
        createdAt: answer.createdAt,
      });
    for (const source of rival.values()) {
      const entry = row.sources.get(source.url) ?? source;
      entry.answers++;
      row.sources.set(source.url, entry);
    }
    rows.set(prompt.id, row);
  }

  const list = [...rows.values()].map((row): AiCitationOpportunity => {
    const pages = ownPagesByTopic.get(row.topic);
    const targetUrl = pages
      ? (sort(
          [...pages],
          ([a, x], [b, y]) => y - x || a.localeCompare(b),
        )[0]?.[0] ?? null)
      : null;
    return {
      ...row,
      answered: answeredByPrompt.get(row.promptId) ?? row.answers,
      engines: [...row.engines],
      sources: sort(
        [...row.sources.values()],
        (a, b) => b.answers - a.answers || a.url.localeCompare(b.url),
      ),
      targetUrl,
      action: targetUrl ? "update" : "create",
    };
  });
  const topics = sort(
    Object.entries(groupByProp(list, "topic")).map(([topic, items]) => ({
      topic,
      prompts: items.length,
      answers: items.reduce((sum, row) => sum + row.answers, 0),
    })),
    (a, b) =>
      b.prompts - a.prompts ||
      b.answers - a.answers ||
      a.topic.localeCompare(b.topic),
  );
  const rank = new Map(topics.map((t, index) => [t.topic, index]));
  return {
    ...empty,
    answered: answers.filter((a) => prompts.has(a.promptId)).length,
    topics,
    rows: sort(
      list,
      (a, b) =>
        (rank.get(a.topic) ?? 0) - (rank.get(b.topic) ?? 0) ||
        b.answers - a.answers ||
        b.engines.length - a.engines.length ||
        a.promptText.localeCompare(b.promptText),
    ),
  };
}

/**
 * Takes a prompt to planning as a topic (saved keyword tagged "Pauta" in the
 * tracker's market). A prompt already planned returns the existing topic.
 */
export async function planAiOpportunity(input: AiPlanOpportunityInput) {
  const configuration = await getConfiguration(input.projectId);
  const prompt = configuration?.prompts.find((p) => p.id === input.promptId);
  if (!configuration || !prompt)
    throw new AppError("NOT_FOUND", "Prompt não encontrado neste projeto.");
  const market = {
    locationCode: configuration.tracker.locationCode,
    languageCode: configuration.tracker.languageCode,
  };
  const keyword = prompt.text.trim().toLowerCase();
  const existing = (await listPlannedTopics(input.projectId, market)).get(
    topicKey(keyword),
  );
  if (existing) return { ...existing, alreadySaved: true };
  const [row] = await KeywordResearchRepository.saveKeywordsToProject({
    projectId: input.projectId,
    keywords: [keyword],
    ...market,
  });
  if (!row)
    throw new AppError("INTERNAL_ERROR", "Não foi possível salvar a pauta.");
  await KeywordResearchRepository.addTagsToSavedKeywords({
    projectId: input.projectId,
    savedKeywordIds: [row.id],
    tagNames: [TOPIC_TAG_NAME, AI_CITATION_TOPIC_TAG],
  });
  return { savedKeywordId: row.id, keyword: row.keyword, alreadySaved: false };
}
