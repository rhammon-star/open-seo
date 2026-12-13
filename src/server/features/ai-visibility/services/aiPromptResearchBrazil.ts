import { sortBy } from "remeda";
import { GscService } from "@/server/features/gsc/services/GscService";
import {
  CHATGPT_LANGUAGE_CODE,
  CHATGPT_LOCATION_CODE,
  GOOGLE_BR_LANGUAGE_CODE,
  GOOGLE_BR_LOCATION_CODE,
} from "@/server/lib/dataforseo";
import { normalizeAiSuggestion } from "@/shared/ai-prompt-suggestions";
import type {
  AiPromptResearchMarket,
  AiPromptResearchOrigin,
  AiPromptResearchResult,
} from "@/shared/ai-visibility";

// DataForSEO has ChatGPT prompt data only in US English. Brazil has Portuguese
// data only from Google AI Mentions (2076/pt), so it is a different source and
// is labelled as such. Never fall back silently to English for Brazil.
export const RESEARCH_MARKETS = {
  us: {
    request: {
      platform: "chat_gpt",
      locationCode: CHATGPT_LOCATION_CODE,
      languageCode: CHATGPT_LANGUAGE_CODE,
    },
    origin: "chatgpt_us" as const,
    originLabel: "ChatGPT (EUA · en-US)",
    source: "Perguntas sugeridas do ChatGPT (EUA, en-US)",
    notice:
      "Perguntas sugeridas em inglês dos EUA da base DataForSEO (ChatGPT). Não são prompts reais registrados e o volume de prompts reais é desconhecido.",
  },
  br: {
    request: {
      platform: "google",
      locationCode: GOOGLE_BR_LOCATION_CODE,
      languageCode: GOOGLE_BR_LANGUAGE_CODE,
    },
    origin: "google_br" as const,
    originLabel: "Google (BR · pt-BR)",
    source:
      "Perguntas sugeridas do Google (Brasil, pt-BR) — base nativa do ChatGPT indisponível no Brasil",
    notice:
      "O ChatGPT não possui base nativa de pesquisa para o Brasil. Exibindo perguntas sugeridas do Google em português (Brasil, pt-BR); não são prompts reais de IA e o volume de prompts reais é desconhecido.",
  },
} satisfies Record<
  AiPromptResearchMarket,
  {
    request: {
      platform: "chat_gpt" | "google";
      locationCode: number;
      languageCode: string;
    };
    origin: AiPromptResearchOrigin;
    originLabel: string;
    source: string;
    notice: string;
  }
>;

const GSC_BR_COUNTRY_CODE = "BRA";
const GSC_BR_FALLBACK_LIMIT = 10;
const GSC_BR_ORIGIN_LABEL = "Busca observada no Search Console (BR · pt-BR)";
const DERIVED_PT_BR_ORIGIN_LABEL = "Sugestão derivada (BR · pt-BR)";

const STOP_WORDS_BY_LANG: Record<string, readonly string[]> = {
  en: ["a", "an", "any", "the"],
  pt: ["o", "a", "os", "as", "um", "uma", "uns", "umas"],
};

// The provider lowercases questions; tracked prompts read better as sentences.
export function capitalizePrompt(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Lowercase words with a trailing plural "s" removed. */
export function promptWords(text: string) {
  return normalizeAiSuggestion(text)
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((word) =>
      word.length > 3 && word.endsWith("s") && !word.endsWith("ss")
        ? word.slice(0, -1)
        : word,
    );
}

// "…most accurate?" and "…the most accurate?", or the same question with
// different years, ask the same thing. The highest-volume wording leads.
export function promptMergeKey(question: string, languageCode: string) {
  const stopWords = STOP_WORDS_BY_LANG[languageCode] ?? STOP_WORDS_BY_LANG.en;
  const yearPattern =
    languageCode === GOOGLE_BR_LANGUAGE_CODE
      ? /\b(?:em\s+|para\s+|de\s+)?(?:19|20)\d{2}\b/gi
      : /\b(?:in\s+|for\s+)?(?:19|20)\d{2}\b/gi;
  return promptWords(question.replace(yearPattern, " "))
    .filter((word) => !stopWords.includes(word))
    .join(" ");
}

/**
 * When DataForSEO has no native Brazilian Portuguese question coverage for a
 * keyword, never fall back silently to US English. First try observed Brazilian
 * queries from the project's connected Google Search Console (without mixing
 * metrics), then fall back to explicitly labelled Portuguese question templates.
 */
export async function buildBrazilianFallbackResult(input: {
  projectId: string;
  rawKeyword: string;
  normalizedKeyword: string;
  tracked: Set<string>;
}): Promise<AiPromptResearchResult> {
  const gscQueries = await loadBrazilianGscQueries(
    input.projectId,
    input.normalizedKeyword,
  );
  if (gscQueries.length > 0) {
    return {
      keyword: input.rawKeyword,
      market: "br",
      locationCode: GOOGLE_BR_LOCATION_CODE,
      languageCode: GOOGLE_BR_LANGUAGE_CODE,
      origin: "gsc_br",
      source:
        "Buscas observadas no Google Search Console (Brasil, pt-BR) — sem base nativa de prompts para esta consulta",
      fallbackUsed: true,
      realPromptVolumeUnknown: true,
      notice:
        "Sem base nativa de prompts de IA para este termo no Brasil (pt-BR). Exibindo buscas reais observadas no Google Search Console do projeto (país BRA), sem recorrer a dados em inglês. Não são prompts de IA e o volume de prompts reais é desconhecido.",
      prompts: gscQueries.map((group) => {
        const [top, ...rest] = group;
        return {
          text: capitalizePrompt(top),
          variants: rest.map(capitalizePrompt),
          sources: [],
          ownDomainCited: false,
          brandMentioned: false,
          tracked: group.some((item) =>
            input.tracked.has(normalizeAiSuggestion(item)),
          ),
          origin: "gsc_br",
          originLabel: GSC_BR_ORIGIN_LABEL,
        };
      }),
    };
  }

  const derived = derivePortugueseQuestions(input.rawKeyword);
  return {
    keyword: input.rawKeyword,
    market: "br",
    locationCode: GOOGLE_BR_LOCATION_CODE,
    languageCode: GOOGLE_BR_LANGUAGE_CODE,
    origin: "derived_pt_br",
    source:
      "Sugestões derivadas em português (Brasil, pt-BR) — sem base nativa de prompts para esta consulta",
    fallbackUsed: true,
    realPromptVolumeUnknown: true,
    notice:
      "Sem base nativa de prompts de IA para este termo no Brasil (pt-BR). Exibindo sugestões de perguntas derivadas em português com origem explícita, sem recorrer a dados em inglês. Não são prompts reais de IA e o volume de prompts reais é desconhecido.",
    prompts: derived.map((text) => ({
      text,
      variants: [],
      sources: [],
      ownDomainCited: false,
      brandMentioned: false,
      tracked: input.tracked.has(normalizeAiSuggestion(text)),
      origin: "derived_pt_br",
      originLabel: DERIVED_PT_BR_ORIGIN_LABEL,
    })),
  };
}

async function loadBrazilianGscQueries(
  projectId: string,
  normalizedKeyword: string,
): Promise<string[][]> {
  try {
    const connection = await GscService.getConnection(projectId);
    if (!connection) return [];
    const performance = await GscService.getPerformance({
      projectId,
      dimensions: ["query"],
      dateRange: "last_3_months",
      filters: [
        {
          dimension: "country",
          operator: "equals",
          expression: GSC_BR_COUNTRY_CODE,
        },
        {
          dimension: "query",
          operator: "contains",
          expression: normalizedKeyword,
        },
      ],
      rowLimit: 25,
    });
    const groups = new Map<string, string[]>();
    const ordered = sortBy(
      performance.rows,
      [(row) => row.impressions, "desc"],
      [(row) => row.clicks, "desc"],
    );
    for (const row of ordered) {
      const query = row.keys?.[0]?.trim();
      if (!query) continue;
      const key = promptMergeKey(query, GOOGLE_BR_LANGUAGE_CODE);
      if (!key) continue;
      const existing = groups.get(key) ?? [];
      if (
        !existing.some(
          (item) =>
            normalizeAiSuggestion(item) === normalizeAiSuggestion(query),
        )
      ) {
        groups.set(key, [...existing, query]);
      }
      if (groups.size >= GSC_BR_FALLBACK_LIMIT) break;
    }
    return [...groups.values()];
  } catch (error) {
    console.warn("ai-visibility.prompt-research.gsc-fallback-failed", error);
    return [];
  }
}

function derivePortugueseQuestions(rawKeyword: string): string[] {
  const term = rawKeyword.trim();
  return [
    `Quais são as melhores opções de ${term} no Brasil?`,
    `Como escolher ${term}?`,
    `O que avaliar antes de escolher ${term}?`,
    `Qual o preço médio de ${term} no Brasil?`,
    `Quais são as principais marcas e alternativas de ${term}?`,
    `Onde encontrar ${term} de qualidade no Brasil?`,
  ];
}
