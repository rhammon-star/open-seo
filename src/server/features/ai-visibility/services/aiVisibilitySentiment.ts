import type {
  AiMentionSentiment,
  AiSentimentPolarity,
} from "@/shared/ai-visibility";

/**
 * Lexical sentiment of a brand's mentions in one saved answer. Each mention is
 * judged by the sentence around it; cue words (pt-BR and English) count toward
 * a side, and a nearby negation flips them. A sentence that also names another
 * tracked brand is "indeterminate": the cues cannot be attributed to one brand.
 * Only mentioned brands in answered collections are scored, so an absent brand
 * or a failed collection is never counted as neutral.
 */
const POSITIVE = [
  "bom",
  "boa",
  "bons",
  "boas",
  "ótimo",
  "ótima",
  "ótimos",
  "ótimas",
  "excelente",
  "excelentes",
  "melhor",
  "melhores",
  "recomendo",
  "recomendado",
  "recomendada",
  "recomendados",
  "recomendadas",
  "confiável",
  "confiáveis",
  "qualidade",
  "durável",
  "duráveis",
  "confortável",
  "confortáveis",
  "elegante",
  "elegantes",
  "destaque",
  "referência",
  "popular",
  "populares",
  "premiado",
  "premiada",
  "vantagem",
  "vantagens",
  "eficiente",
  "satisfeito",
  "satisfeitos",
  "great",
  "good",
  "best",
  "excellent",
  "recommended",
  "reliable",
  "quality",
  "durable",
  "comfortable",
  "popular",
  "trusted",
  "leading",
  "top",
];
const NEGATIVE = [
  "ruim",
  "ruins",
  "péssimo",
  "péssima",
  "pior",
  "piores",
  "caro",
  "cara",
  "caros",
  "caras",
  "problema",
  "problemas",
  "reclamação",
  "reclamações",
  "defeito",
  "defeitos",
  "atraso",
  "atrasos",
  "fraco",
  "fraca",
  "frágil",
  "desconfortável",
  "evite",
  "evitar",
  "golpe",
  "insatisfeito",
  "insatisfeitos",
  "limitado",
  "limitada",
  "desvantagem",
  "desvantagens",
  "decepcionante",
  "bad",
  "worst",
  "poor",
  "expensive",
  "complaints",
  "complaint",
  "avoid",
  "scam",
  "issues",
  "problems",
  "unreliable",
  "disappointing",
];
const NEGATIONS = ["não", "nem", "nunca", "sem", "not", "no", "never"];

const positive = new Set(POSITIVE);
const negative = new Set(NEGATIVE);
const negations = new Set(NEGATIONS);

type Span = { start: number; end: number };

function sentenceAround(text: string, span: Span): Span {
  const before = text.slice(0, span.start);
  const start =
    Math.max(
      before.lastIndexOf("."),
      before.lastIndexOf("!"),
      before.lastIndexOf("?"),
      before.lastIndexOf("\n"),
    ) + 1;
  const rest = text.slice(span.end).search(/[.!?\n]/);
  return { start, end: rest < 0 ? text.length : span.end + rest + 1 };
}

function cues(sentence: string) {
  const words = sentence.toLowerCase().match(/[\p{L}\p{M}]+/gu) ?? [];
  let pos = 0,
    neg = 0;
  words.forEach((word, i) => {
    const sign = positive.has(word) ? 1 : negative.has(word) ? -1 : 0;
    if (!sign) return;
    const negated = words
      .slice(Math.max(0, i - 3), i)
      .some((w) => negations.has(w));
    if (sign * (negated ? -1 : 1) > 0) pos++;
    else neg++;
  });
  return { pos, neg };
}

function excerptPolarity(
  pos: number,
  neg: number,
  shared: boolean,
): AiSentimentPolarity {
  if (!pos && !neg) return "neutral";
  if (shared) return "indeterminate";
  if (pos && neg) return "mixed";
  return pos ? "positive" : "negative";
}

export function aiMentionSentiment(
  text: string,
  spans: Span[],
  otherSpans: Span[],
): AiMentionSentiment {
  const excerpts = spans.map((span) => {
    const sentence = sentenceAround(text, span);
    const { pos, neg } = cues(text.slice(sentence.start, sentence.end));
    const shared = otherSpans.some(
      (o) => o.start >= sentence.start && o.end <= sentence.end,
    );
    return {
      ...sentence,
      polarity: excerptPolarity(pos, neg, shared),
      cueCount: pos + neg,
    };
  });
  const seen = new Set(excerpts.map((e) => e.polarity));
  const polar = excerpts.filter(
    (e) => e.polarity !== "neutral" && e.polarity !== "indeterminate",
  );
  const polarity: AiSentimentPolarity = !excerpts.length
    ? "indeterminate"
    : seen.has("mixed") || (seen.has("positive") && seen.has("negative"))
      ? "mixed"
      : seen.has("positive")
        ? "positive"
        : seen.has("negative")
          ? "negative"
          : seen.has("indeterminate")
            ? "indeterminate"
            : "neutral";
  const cueTotal = polar.reduce((sum, e) => sum + e.cueCount, 0);
  const confidence =
    polarity === "indeterminate"
      ? 0
      : polarity === "neutral"
        ? 0.5
        : Math.min(0.9, 0.4 + 0.15 * cueTotal);
  return {
    polarity,
    method: "lexical",
    confidence: Math.round(confidence * 100) / 100,
    excerpts: excerpts.map(({ cueCount: _, ...excerpt }) => excerpt),
  };
}
