import { sort } from "remeda";
import {
  TOPIC_SOURCES,
  type TopicIdea,
  type TopicIntent,
  type TopicSource,
  type TopicTrend,
} from "@/types/schemas/topicResearch";

// Saved topics live in the saved keyword list: the main keyword is a saved
// keyword tagged with TOPIC_TAG_NAME plus one tag naming where it came from.
export const TOPIC_TAG_NAME = "Pauta";

export const TOPIC_SOURCE_LABELS: Record<TopicSource, string> = {
  group: "Grupo da estratégia",
  suggestion: "Sugestão de palavras",
  serp_question: "Pergunta da SERP",
  gsc_query: "Consulta do Search Console",
  ai_citation: "Citação em IA",
};

export function topicSourceTagName(source: TopicSource): string {
  return `${TOPIC_TAG_NAME}: ${TOPIC_SOURCE_LABELS[source]}`;
}

export function sourceFromTagName(name: string): TopicSource | null {
  return (
    TOPIC_SOURCES.find((source) => topicSourceTagName(source) === name) ?? null
  );
}

/** Dedup key: case, accents, punctuation and spacing don't make a new topic. */
export function topicKey(keyword: string): string {
  return keyword
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

const QUESTION_PREFIXES: Record<string, string[]> = {
  pt: [
    "como",
    "o que",
    "oque",
    "qual",
    "quais",
    "quando",
    "onde",
    "por que",
    "porque",
    "quanto",
    "quantos",
    "quantas",
    "quem",
    "pode",
    "posso",
    "vale a pena",
    "e possivel",
    "precisa",
  ],
  en: [
    "how",
    "what",
    "which",
    "when",
    "where",
    "why",
    "who",
    "can",
    "is",
    "are",
    "does",
    "do",
    "should",
  ],
  es: [
    "como",
    "que",
    "cual",
    "cuales",
    "cuando",
    "donde",
    "por que",
    "cuanto",
    "quien",
    "puedo",
    "se puede",
  ],
};

function isQuestion(keyword: string, languageCode: string): boolean {
  if (keyword.includes("?")) return true;
  const key = topicKey(keyword);
  const prefixes =
    QUESTION_PREFIXES[languageCode.slice(0, 2).toLowerCase()] ??
    QUESTION_PREFIXES.en;
  return prefixes.some(
    (prefix) => key === prefix || key.startsWith(`${prefix} `),
  );
}

const COMMERCIAL_HINTS = [
  "melhor",
  "melhores",
  "comparativo",
  " vs ",
  "review",
  "best",
  "top",
];
const TRANSACTIONAL_HINTS = [
  "comprar",
  "preco",
  "loja",
  "barato",
  "promocao",
  "buy",
  "price",
  "comprar online",
];

export function inferTopicIntent(
  keyword: string,
  languageCode: string,
  reported?: string | null,
): TopicIntent {
  if (
    reported === "informational" ||
    reported === "commercial" ||
    reported === "transactional" ||
    reported === "navigational"
  ) {
    return reported;
  }
  if (isQuestion(keyword, languageCode)) return "informational";
  const key = ` ${topicKey(keyword)} `;
  if (TRANSACTIONAL_HINTS.some((hint) => key.includes(` ${hint.trim()} `)))
    return "transactional";
  if (COMMERCIAL_HINTS.some((hint) => key.includes(` ${hint.trim()} `)))
    return "commercial";
  return "informational";
}

function sumVolume(rows: Array<{ searchVolume: number }>): number {
  return rows.reduce((total, row) => total + row.searchVolume, 0);
}

/** Compares the last 3 months with the 3 before them. */
export function computeTrend(
  monthly: Array<{ year: number; month: number; searchVolume: number }>,
): TopicTrend {
  if (monthly.length < 6) return "unknown";
  const sorted = sort(
    monthly,
    (a, b) => a.year * 12 + a.month - (b.year * 12 + b.month),
  );
  const recent = sumVolume(sorted.slice(-3));
  const previous = sumVolume(sorted.slice(-6, -3));
  if (previous === 0) return recent > 0 ? "rising" : "stable";
  const change = (recent - previous) / previous;
  if (change >= 0.15) return "rising";
  if (change <= -0.15) return "falling";
  return "stable";
}

export type TopicCandidate = {
  keyword: string;
  source: TopicSource;
  searchVolume: number | null;
  intent: TopicIntent;
  trend: TopicTrend;
  /** Project page already answering this query (GSC or a group target). */
  existingPage: {
    url: string;
    position: number | null;
    clicks: number | null;
  } | null;
};

const SOURCE_PRIORITY: TopicSource[] = [
  "gsc_query",
  "serp_question",
  "suggestion",
  "group",
];

/**
 * Collapses candidates from every source into one idea per normalized keyword,
 * keeping every source that found it, the best metrics, and the first existing
 * page. Marks ideas already saved as topics or already covered by a page.
 */
export function mergeTopicIdeas(
  candidates: TopicCandidate[],
  options: {
    languageCode: string;
    savedTopicKeys: Map<string, TopicSource | null>;
  },
): TopicIdea[] {
  const byKey = new Map<string, TopicIdea>();
  for (const candidate of candidates) {
    const key = topicKey(candidate.keyword);
    if (!key) continue;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, {
        key,
        keyword: candidate.keyword.trim(),
        sources: [candidate.source],
        searchVolume: candidate.searchVolume,
        intent: candidate.intent,
        trend: candidate.trend,
        isQuestion: isQuestion(candidate.keyword, options.languageCode),
        existingPage: candidate.existingPage,
        coverage: "new",
        savedSource: null,
      });
      continue;
    }
    if (!existing.sources.includes(candidate.source))
      existing.sources.push(candidate.source);
    if (
      candidate.searchVolume != null &&
      (existing.searchVolume == null ||
        candidate.searchVolume > existing.searchVolume)
    )
      existing.searchVolume = candidate.searchVolume;
    if (existing.trend === "unknown") existing.trend = candidate.trend;
    existing.existingPage ??= candidate.existingPage;
  }

  const ideas = [...byKey.values()];
  for (const idea of ideas) {
    idea.sources = sort(
      idea.sources,
      (a, b) => SOURCE_PRIORITY.indexOf(a) - SOURCE_PRIORITY.indexOf(b),
    );
    if (options.savedTopicKeys.has(idea.key)) {
      idea.coverage = "saved_topic";
      idea.savedSource = options.savedTopicKeys.get(idea.key) ?? null;
    } else if (idea.existingPage) {
      idea.coverage = "existing_page";
    }
  }
  return sort(
    ideas,
    (a, b) =>
      Number(a.coverage !== "new") - Number(b.coverage !== "new") ||
      (b.searchVolume ?? -1) - (a.searchVolume ?? -1) ||
      a.keyword.localeCompare(b.keyword),
  );
}
