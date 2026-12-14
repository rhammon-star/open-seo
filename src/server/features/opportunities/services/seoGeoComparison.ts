import { groupByProp } from "remeda";
import type { BillingCustomerContext } from "@/server/billing/subscription";
import { ownedAiDomain } from "@/server/features/ai-visibility/services/aiVisibilityMatching";
import { resolveDateRange } from "@/server/features/gsc/searchAnalytics";
import { GscService } from "@/server/features/gsc/services/GscService";
import { SeoGeoRepository } from "@/server/features/opportunities/repositories/seoGeoRepository";
import { OpportunitiesService } from "@/server/features/opportunities/services/OpportunitiesService";
import { normalizeUrlForMatch } from "@/server/features/opportunities/services/opportunityModel";
import { GscNotConnectedError } from "@/server/lib/gscErrors";
import type { GscSearchAnalyticsRow } from "@/server/lib/gscClient";
import { aiMarketLabel } from "@/shared/ai-visibility";
import {
  getGscCountryCode,
  normalizeQueryText,
} from "@/shared/cannibalization";
import { resolveLabsMarket } from "@/shared/keyword-locations";
import { intentCovers, intentKey } from "@/shared/searchIntent";
import type {
  OpportunityItem,
  SeoGeoAi,
  SeoGeoAiState,
  SeoGeoComparison,
  SeoGeoGap,
  SeoGeoInput,
  SeoGeoOrganic,
  SeoGeoRow,
  SeoGeoSeoState,
} from "@/types/schemas/opportunities";

export type SeoGeoContext = BillingCustomerContext & {
  projectId: string;
  project: {
    domain: string | null;
    locationCode: number;
    languageCode: string;
  };
};

const GSC_RANGE = {
  7: "last_7_days",
  28: "last_28_days",
  90: "last_3_months",
} as const;
const SMALL_AI_SAMPLE = 5;
const SMALL_GSC_SAMPLE = 10;
const PROMPT_EVIDENCE_LIMIT = 5;

/** Protocol-free URL key, so http and https citations match the same page. */
export const pageKey = (url: string | null) =>
  normalizeUrlForMatch(url)?.replace(/^https?:\/\//, "") ?? null;
const round1 = (value: number) => Math.round(value * 10) / 10;

async function loadGsc(
  projectId: string,
  startDate: string,
  endDate: string,
  country: string | null,
) {
  try {
    const result = await GscService.getPerformance({
      projectId,
      dimensions: ["query", "page"],
      startDate,
      endDate,
      rowLimit: 5000,
      type: "web",
      dataState: "all",
      filters: country
        ? [{ dimension: "country", operator: "equals", expression: country }]
        : undefined,
    });
    return { status: "ready" as const, rows: result.rows };
  } catch (error) {
    return {
      status:
        error instanceof GscNotConnectedError
          ? ("not_connected" as const)
          : ("unavailable" as const),
      rows: [] as GscSearchAnalyticsRow[],
    };
  }
}

function sum(rows: GscSearchAnalyticsRow[]) {
  const clicks = rows.reduce((total, row) => total + row.clicks, 0);
  const impressions = rows.reduce((total, row) => total + row.impressions, 0);
  const weighted = rows.reduce(
    (total, row) => total + row.position * row.impressions,
    0,
  );
  return {
    clicks,
    impressions,
    position: impressions ? round1(weighted / impressions) : null,
  };
}

function organicFor(
  item: OpportunityItem,
  rows: GscSearchAnalyticsRow[],
): SeoGeoOrganic {
  const terms = new Set(
    [item.keyword, ...item.relatedKeywords].map(normalizeQueryText),
  );
  const query = sum(
    rows.filter((row) => terms.has(normalizeQueryText(row.keys?.[0] ?? ""))),
  );
  const target = pageKey(item.suggestedUrl);
  const page = target
    ? sum(rows.filter((row) => pageKey(row.keys?.[1] ?? null) === target))
    : null;
  return {
    queryClicks: query.clicks,
    queryImpressions: query.impressions,
    queryPosition: query.position,
    pageClicks: page?.clicks ?? null,
    pageImpressions: page?.impressions ?? null,
    pagePosition: page?.position ?? null,
  };
}

/** Top 10 with clicks. */
const ranks = (clicks: number | null, position: number | null) =>
  !!clicks && position !== null && position <= 10;

function seoStateOf(organic: SeoGeoOrganic | null): SeoGeoSeoState {
  if (!organic) return "unknown";
  if (
    ranks(organic.queryClicks, organic.queryPosition) ||
    ranks(organic.pageClicks, organic.pagePosition)
  )
    return "strong";
  return organic.queryImpressions || organic.pageImpressions
    ? "weak"
    : "absent";
}

function aiStateOf(ai: SeoGeoAi): SeoGeoAiState {
  if (!ai.answers) return "no_sample";
  if (ai.citations) return "cited";
  return ai.mentions ? "mentioned" : "absent";
}

function gapOf(
  seo: SeoGeoSeoState,
  ai: SeoGeoAiState,
  comparable: boolean,
): SeoGeoGap {
  if (!comparable || seo === "unknown" || ai === "no_sample")
    return "incomparable";
  const seoOk = seo === "strong";
  const aiOk = ai !== "absent";
  if (seoOk && aiOk) return "aligned";
  if (seoOk) return "geo_gap";
  return aiOk ? "seo_gap" : "both";
}

/**
 * Puts each prioritized opportunity's Search Console clicks and position next
 * to its AI mentions and citations over the same dates, without merging units.
 */
async function getSeoGeoComparison(input: {
  context: SeoGeoContext;
  days: SeoGeoInput["days"];
  /** Prioritized opportunities to compare; the dashboard card shows 30. */
  limit?: number;
}): Promise<SeoGeoComparison> {
  const { context } = input;
  const { projectId } = context;
  const { startDate, endDate } = resolveDateRange({
    dateRange: GSC_RANGE[input.days],
  });
  const until = new Date(`${endDate}T00:00:00.000Z`);
  until.setUTCDate(until.getUTCDate() + 1);
  const scope = {
    projectId,
    since: `${startDate}T00:00:00.000Z`,
    until: until.toISOString(),
  };
  const projectMarket = resolveLabsMarket({}, context.project);
  const gscCountry = getGscCountryCode(projectMarket.locationCode);
  const [report, gsc, answers, brands, sources, aiMarket] = await Promise.all([
    OpportunitiesService.getOpportunities({
      context,
      limit: input.limit ?? 30,
    }),
    loadGsc(projectId, startDate, endDate, gscCountry),
    SeoGeoRepository.listAiAnswers(scope),
    SeoGeoRepository.listAiBrands(scope),
    SeoGeoRepository.listAiSources(scope),
    SeoGeoRepository.getAiMarket(projectId),
  ]);
  const marketCompatible =
    !aiMarket ||
    (aiMarket.locationCode === projectMarket.locationCode &&
      aiMarket.languageCode === projectMarket.languageCode);
  const brandsByAnswer = groupByProp(brands, "observationId");
  const sourcesByAnswer = groupByProp(sources, "observationId");
  const answerKeys = answers.map((answer) => ({
    ...answer,
    topicKey: intentKey(answer.topic),
  }));

  const rows = report.items.map((item): SeoGeoRow => {
    const organic = gsc.status === "ready" ? organicFor(item, gsc.rows) : null;
    const terms = [item.keyword, ...item.relatedKeywords];
    const target = pageKey(item.suggestedUrl);
    const ai: SeoGeoAi = {
      answers: 0,
      mentions: 0,
      citations: 0,
      pageCitations: 0,
      competitorOnly: 0,
      promptIds: [],
    };
    for (const answer of answerKeys) {
      if (
        !terms.some(
          (term) =>
            intentCovers(answer.promptText, term) ||
            answer.topicKey === intentKey(term),
        )
      )
        continue;
      const answerBrands = brandsByAnswer[answer.observationId] ?? [];
      const own = answerBrands.find((brand) => brand.own);
      const cited = sourcesByAnswer[answer.observationId] ?? [];
      ai.answers++;
      if (own?.mentioned) ai.mentions++;
      if (own?.cited) ai.citations++;
      if (
        target &&
        cited.some(
          (source) =>
            pageKey(source.url) === target &&
            (!own || ownedAiDomain(source.domain, own.domain)),
        )
      )
        ai.pageCitations++;
      if (!own?.cited && answerBrands.some((b) => !b.own && b.cited))
        ai.competitorOnly++;
      if (
        ai.promptIds.length < PROMPT_EVIDENCE_LIMIT &&
        !ai.promptIds.includes(answer.promptId)
      )
        ai.promptIds.push(answer.promptId);
    }
    const seoState = seoStateOf(organic);
    const aiState = aiStateOf(ai);
    const sampleNotes: string[] = [];
    if (!marketCompatible && aiMarket)
      sampleNotes.push(
        `IA coletada em ${aiMarketLabel(aiMarket)}, projeto em ${aiMarketLabel(projectMarket)}.`,
      );
    if (!ai.answers)
      sampleNotes.push("Nenhum prompt de IA monitorado cobre este termo.");
    else if (ai.answers < SMALL_AI_SAMPLE)
      sampleNotes.push(`Amostra de IA pequena (${ai.answers} respostas).`);
    if (
      organic &&
      organic.queryImpressions < SMALL_GSC_SAMPLE &&
      (organic.pageImpressions ?? 0) < SMALL_GSC_SAMPLE
    )
      sampleNotes.push("Poucas impressões no Search Console.");
    return {
      key: item.key,
      keyword: item.keyword,
      url: item.suggestedUrl,
      action: item.action,
      organic,
      ai,
      seoState,
      aiState,
      gap: gapOf(seoState, aiState, marketCompatible),
      sampleNotes,
    };
  });

  const limitations = [
    gscCountry
      ? `O Search Console é filtrado pelo país do projeto (${aiMarketLabel(projectMarket)}) e soma todos os dispositivos.`
      : `O país do projeto (${aiMarketLabel(projectMarket)}) não tem código no Search Console: o lado orgânico soma todos os países.`,
    "Um prompt conta para o termo quando o texto ou o tema contém todas as palavras do termo, ignorando plural, acento, caixa e ordem.",
  ];
  if (gsc.status === "not_connected")
    limitations.push(
      "Search Console não conectado: lado orgânico indisponível.",
    );
  if (gsc.status === "unavailable")
    limitations.push("Não foi possível consultar o Search Console agora.");
  if (!aiMarket)
    limitations.push("Monitoramento de prompts de IA não configurado.");

  return {
    days: input.days,
    periodStart: startDate,
    periodEnd: endDate,
    gscStatus: gsc.status,
    aiAnswers: answers.length,
    market: {
      project: projectMarket,
      ai: aiMarket,
      compatible: marketCompatible,
    },
    rows,
    limitations,
  };
}

export const SeoGeoService = { getSeoGeoComparison } as const;
