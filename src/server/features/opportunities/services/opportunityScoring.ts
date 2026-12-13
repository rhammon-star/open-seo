import { sort } from "remeda";
import { domainsMatch } from "@/shared/personalDifficulty";
import type {
  PersonalDifficultyEstimate,
  PersonalDifficultySerpItem,
} from "@/types/schemas/personalDifficulty";
import type {
  OpportunityAction,
  OpportunityCompetitor,
  OpportunityFactor,
  OpportunityItem,
  OpportunityProduct,
  OpportunitySource,
} from "@/types/schemas/opportunities";

const WEIGHTS = { demand: 0.45, chance: 0.35, confidence: 0.2 };
const NEUTRAL_SCORE = 50;
const PRODUCT_ID_PARAMS = [
  "sku",
  "product_id",
  "produto_id",
  "id_produto",
  "codigo_produto",
];
const PRODUCT_PATH = /\/(?:produtos?|products?|p)\/([^/?#]+)/i;
const VTEX_PRODUCT_PATH = /\/([^/?#]+)\/p\/?$/i;
const INLINE_PRODUCT_ID = /-p-(\d+)(?:\/|$)/i;

export type OpportunityCandidate = {
  key: string;
  keyword: string;
  relatedKeywords: string[];
  action: OpportunityAction;
  searchVolume: number | null;
  generalKd: number | null;
  targetPosition: number | null;
  competitor: OpportunityCompetitor | null;
  /** 0-100 confidence that the gap is real (null when not from the gap). */
  gapCertainty: number | null;
  conflictConfidence: number | null;
  suggestedUrl: string | null;
  suggestedUrlReason: string;
  conflictUrls: string[];
  sources: OpportunitySource[];
};

/** Canonical URL form used to match audit pages and prevent double counting. */
export function normalizeUrlForMatch(rawUrl: string | null): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/")) {
    const clean = trimmed.toLowerCase().replace(/\/+$/, "");
    return clean || "/";
  }
  try {
    const parsed = new URL(trimmed);
    const pathname = parsed.pathname.replace(/\/+$/, "") || "/";
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    return `${parsed.protocol.toLowerCase()}//${host}${pathname}${parsed.search}`;
  } catch {
    return trimmed.toLowerCase().replace(/\/+$/, "");
  }
}

/** Product identifier carried by the URL itself; null when there is none. */
export function productFromUrl(rawUrl: string | null): OpportunityProduct | null {
  if (!rawUrl) return null;
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return null;
  }
  for (const param of PRODUCT_ID_PARAMS) {
    const value = url.searchParams.get(param)?.trim();
    if (value) return { id: value, source: "sku_param" };
  }
  const inlineId = INLINE_PRODUCT_ID.exec(url.pathname)?.[1];
  if (inlineId) return { id: inlineId, source: "slug_id" };

  const lastSegment = url.pathname.replace(/\/+$/, "").split("/").pop() ?? "";
  const numericId = /(?:^|-)(\d{4,})$/.exec(lastSegment)?.[1];
  if (numericId) return { id: numericId, source: "slug_id" };

  const vtexSlug = VTEX_PRODUCT_PATH.exec(url.pathname)?.[1];
  if (vtexSlug) return { id: vtexSlug.toLowerCase(), source: "product_slug" };

  const slug = PRODUCT_PATH.exec(url.pathname)?.[1];
  return slug ? { id: slug.toLowerCase(), source: "product_slug" } : null;
}

function demandFactor(volume: number | null): OpportunityFactor {
  if (volume === null) {
    return {
      key: "demand",
      score: null,
      weight: WEIGHTS.demand,
      detail: "Sem volume de busca em cache.",
    };
  }
  // Log scale: 10 buscas ≈ 25, 100 ≈ 50, 10.000+ = 100.
  const score = Math.round(Math.min(1, Math.log10(volume + 1) / 4) * 100);
  return {
    key: "demand",
    score,
    weight: WEIGHTS.demand,
    detail: `${volume.toLocaleString("pt-BR")} buscas/mês.`,
  };
}

function chanceFactor(
  c: OpportunityCandidate,
  pd: PersonalDifficultyEstimate | null,
): OpportunityFactor {
  const factor = (score: number | null, detail: string): OpportunityFactor => ({
    key: "chance",
    score:
      score === null ? null : Math.round(Math.max(0, Math.min(100, score))),
    weight: WEIGHTS.chance,
    detail,
  });
  if (pd?.available && pd.personalizedDifficulty !== null) {
    return factor(
      100 - pd.personalizedDifficulty,
      `Dificuldade pessoal ${pd.personalizedDifficulty} (confiança ${pd.confidence.score}).`,
    );
  }
  if (c.generalKd !== null) {
    return factor(100 - c.generalKd, `KD geral ${c.generalKd}.`);
  }
  if (c.targetPosition !== null) {
    return factor(
      100 - (c.targetPosition - 1) * 2.5,
      `Site já ranqueia em #${c.targetPosition}.`,
    );
  }
  return factor(null, "Sem dificuldade nem posição conhecidas.");
}

function confidenceFactor(
  c: OpportunityCandidate,
  pd: PersonalDifficultyEstimate | null,
): OpportunityFactor {
  const parts: Array<[number, string]> = [];
  if (c.gapCertainty !== null) parts.push([c.gapCertainty, "lacuna"]);
  if (c.conflictConfidence !== null) {
    parts.push([c.conflictConfidence, "conflito"]);
  }
  if (pd?.available) parts.push([pd.confidence.score, "dificuldade"]);
  if (parts.length === 0) {
    return {
      key: "confidence",
      score: null,
      weight: WEIGHTS.confidence,
      detail: "Sem sinal de confiança.",
    };
  }
  const score = Math.round(
    parts.reduce((sum, [s]) => sum + s, 0) / parts.length,
  );
  return {
    key: "confidence",
    score,
    weight: WEIGHTS.confidence,
    detail: `Média de ${parts.map(([s, label]) => `${label} ${s}`).join(", ")}.`,
  };
}

function competitorFromSerp(
  serpItems: PersonalDifficultySerpItem[] | undefined,
  targetDomain: string | null | undefined,
): OpportunityCompetitor | null {
  if (!serpItems || serpItems.length === 0) return null;
  const top = sort(
    serpItems.filter(
      (i) => i.rank <= 10 && !domainsMatch(i.domain || i.url, targetDomain),
    ),
    (a, b) => a.rank - b.rank,
  )[0];
  if (!top || (!top.domain && !top.url)) return null;
  const domain =
    top.domain ||
    (() => {
      try {
        return new URL(top.url).hostname.replace(/^www\./, "");
      } catch {
        return "";
      }
    })();
  if (!domain) return null;
  return {
    domain,
    url: top.url || null,
    position: top.rank,
  };
}

/** Weighted priority; a missing factor counts as neutral 50 and stays visible. */
export function scoreOpportunity(
  c: OpportunityCandidate,
  enrichment: {
    personalDifficulty?: PersonalDifficultyEstimate | null;
    auditGaps?: string[];
    serpItems?: PersonalDifficultySerpItem[];
    targetDomain?: string | null;
  } = {},
): OpportunityItem {
  const pd = enrichment.personalDifficulty ?? null;
  const auditGaps = enrichment.auditGaps ?? [];
  const factors = [
    demandFactor(c.searchVolume),
    chanceFactor(c, pd),
    confidenceFactor(c, pd),
  ];
  const priority = Math.round(
    factors.reduce((sum, f) => sum + f.weight * (f.score ?? NEUTRAL_SCORE), 0),
  );
  const sources = [...c.sources];
  if (pd?.available && !sources.includes("personal_difficulty")) {
    sources.push("personal_difficulty");
  }
  if (auditGaps.length > 0 && !sources.includes("on_page")) {
    sources.push("on_page");
  }
  const competitor =
    c.competitor ??
    competitorFromSerp(enrichment.serpItems, enrichment.targetDomain);

  return {
    key: c.key,
    keyword: c.keyword,
    relatedKeywords: c.relatedKeywords,
    action: c.action,
    priority,
    factors,
    searchVolume: c.searchVolume,
    targetPosition: c.targetPosition,
    competitor,
    suggestedUrl: c.suggestedUrl,
    suggestedUrlReason: c.suggestedUrlReason,
    product:
      c.action === "create"
        ? null
        : (productFromUrl(c.suggestedUrl) ??
          c.conflictUrls.map(productFromUrl).find((p) => p !== null) ??
          null),
    conflictUrls: c.conflictUrls,
    auditGaps,
    sources,
  };
}

function factorScoreOrNeg(
  item: OpportunityItem,
  key: OpportunityFactor["key"],
): number {
  return item.factors.find((f) => f.key === key)?.score ?? -1;
}

/** Sorts by weighted priority, breaking ties by demand, chance, confidence. */
export function sortOpportunities(items: OpportunityItem[]): OpportunityItem[] {
  return sort(
    items,
    (a, b) =>
      b.priority - a.priority ||
      factorScoreOrNeg(b, "demand") - factorScoreOrNeg(a, "demand") ||
      factorScoreOrNeg(b, "chance") - factorScoreOrNeg(a, "chance") ||
      factorScoreOrNeg(b, "confidence") - factorScoreOrNeg(a, "confidence") ||
      (b.searchVolume ?? -1) - (a.searchVolume ?? -1) ||
      a.keyword.localeCompare(b.keyword, "pt-BR"),
  );
}
