import { sort } from "remeda";
import { tokenizeTopicText } from "@/shared/personalDifficulty";
import {
  buildProposedTargetUrl,
  computeSerpOverlap,
  normalizeStrategyTargetUrl,
  STRATEGY_SERP_OVERLAP_THRESHOLD,
  STRATEGY_SERP_STRONG_OVERLAP_THRESHOLD,
} from "@/shared/strategy";
import type {
  StrategyExistingUrlOption,
  StrategyGroupMetrics,
  StrategyGroupingBasis,
  StrategyIntent,
  StrategyKeywordItem,
  StrategyKeywordTag,
  StrategyPageType,
  StrategySuggestedGroup,
  StrategyTargetType,
} from "@/types/schemas/strategy";

export type ClusterCandidateKeyword = {
  item: StrategyKeywordItem;
  serpUrls: string[];
};

type PairMergeSignal = {
  shouldMerge: boolean;
  basis: StrategyGroupingBasis;
  serpOverlap: number | null;
};

function singularizePtToken(token: string): string {
  if (token.length <= 4) return token;
  if (token.endsWith("oes") || token.endsWith("aes")) return `${token.slice(0, -3)}ao`;
  if (token.endsWith("is") && token.length > 5) return `${token.slice(0, -2)}l`;
  if (token.endsWith("s") && !token.endsWith("ss")) return token.slice(0, -1);
  return token;
}

function topicStemSet(text: string): Set<string> {
  return new Set(tokenizeTopicText(text).map(singularizePtToken));
}

function tokenOverlapRatio(left: Set<string>, right: Set<string>) {
  if (left.size === 0 || right.size === 0) {
    return { overlap: 0, jaccard: 0, shared: 0 };
  }
  let shared = 0;
  for (const token of left) {
    if (right.has(token)) shared += 1;
  }
  const union = left.size + right.size - shared;
  return {
    overlap: shared / Math.min(left.size, right.size),
    jaccard: union > 0 ? shared / union : 0,
    shared,
  };
}

function intentsCompatible(left: StrategyIntent, right: StrategyIntent): boolean {
  if (left === right || left === "unknown" || right === "unknown") return true;
  return (
    (left === "commercial" && right === "transactional") ||
    (left === "transactional" && right === "commercial")
  );
}

function sharedTagCount(
  left: StrategyKeywordTag[],
  right: StrategyKeywordTag[],
): number {
  if (left.length === 0 || right.length === 0) return 0;
  const leftIds = new Set(left.map((tag) => tag.id));
  return right.filter((tag) => leftIds.has(tag.id)).length;
}

function evaluatePairMerge(
  left: ClusterCandidateKeyword,
  right: ClusterCandidateKeyword,
  leftStems: Set<string>,
  rightStems: Set<string>,
): PairMergeSignal {
  if (left.serpUrls.length > 0 && right.serpUrls.length > 0) {
    const overlap = computeSerpOverlap(left.serpUrls, right.serpUrls);
    if (overlap >= STRATEGY_SERP_STRONG_OVERLAP_THRESHOLD) {
      return { shouldMerge: true, basis: "serp_overlap", serpOverlap: overlap };
    }
    if (
      overlap >= STRATEGY_SERP_OVERLAP_THRESHOLD &&
      intentsCompatible(left.item.intent, right.item.intent)
    ) {
      return { shouldMerge: true, basis: "serp_overlap", serpOverlap: overlap };
    }
    return { shouldMerge: false, basis: "manual", serpOverlap: overlap };
  }

  if (
    !intentsCompatible(left.item.intent, right.item.intent) ||
    left.item.inferredPageType !== right.item.inferredPageType
  ) {
    return { shouldMerge: false, basis: "manual", serpOverlap: null };
  }

  const lexical = tokenOverlapRatio(leftStems, rightStems);
  const commonTags = sharedTagCount(left.item.tags, right.item.tags);

  if (commonTags > 0 && lexical.shared >= 1 && lexical.jaccard >= 0.25) {
    return { shouldMerge: true, basis: "tag_intent", serpOverlap: null };
  }
  if (lexical.shared >= 2 && (lexical.overlap >= 0.6 || lexical.jaccard >= 0.45)) {
    return { shouldMerge: true, basis: "lexical_intent", serpOverlap: null };
  }
  return { shouldMerge: false, basis: "manual", serpOverlap: null };
}

class DisjointSet {
  private readonly parent: number[];
  constructor(size: number) {
    this.parent = Array.from({ length: size }, (_, i) => i);
  }
  find(index: number): number {
    let curr = index;
    while (this.parent[curr] !== curr) {
      this.parent[curr] = this.parent[this.parent[curr]];
      curr = this.parent[curr];
    }
    return curr;
  }
  union(left: number, right: number): void {
    const rootLeft = this.find(left);
    const rootRight = this.find(right);
    if (rootLeft !== rootRight) this.parent[rootRight] = rootLeft;
  }
}

function averageRounded(values: number[]): number | null {
  return values.length > 0
    ? Math.round(values.reduce((s, v) => s + v, 0) / values.length)
    : null;
}

export function aggregateStrategyGroupMetrics(
  keywords: StrategyKeywordItem[],
): StrategyGroupMetrics {
  const totalSearchVolume = keywords.reduce((s, kw) => s + (kw.searchVolume ?? 0), 0);
  const kdValues = keywords.map((kw) => kw.keywordDifficulty).filter((v): v is number => v !== null);
  const pdValues = keywords.map((kw) => kw.personalDifficulty).filter((v): v is number => v !== null);
  const cachedSerpCount = keywords.filter((kw) => kw.hasCachedSerp).length;

  return {
    keywordCount: keywords.length,
    totalSearchVolume,
    avgKeywordDifficulty: averageRounded(kdValues),
    avgPersonalDifficulty: averageRounded(pdValues),
    personalDifficultyCoverage:
      keywords.length > 0 ? Math.round((pdValues.length / keywords.length) * 100) / 100 : 0,
    cachedSerpCoverage:
      keywords.length > 0 ? Math.round((cachedSerpCount / keywords.length) * 100) / 100 : 0,
  };
}

export function collectUniqueStrategyTags(
  keywords: StrategyKeywordItem[],
): StrategyKeywordTag[] {
  const byId = new Map<string, StrategyKeywordTag>();
  for (const kw of keywords) {
    for (const tag of kw.tags) {
      if (!byId.has(tag.id)) byId.set(tag.id, tag);
    }
  }
  return sort([...byId.values()], (a, b) => a.normalizedName.localeCompare(b.normalizedName));
}

function pickDominantValue<T extends string>(
  items: Array<{ value: T; weight: number }>,
  fallback: T,
): T {
  const scores = new Map<T, number>();
  for (const item of items) {
    if (item.value === "unknown") continue;
    scores.set(item.value, (scores.get(item.value) ?? 0) + item.weight);
  }
  let best = fallback;
  let bestScore = -1;
  for (const [value, score] of scores) {
    if (score > bestScore) {
      best = value;
      bestScore = score;
    }
  }
  return best;
}

function existingOptionMatchesPageType(
  option: StrategyExistingUrlOption,
  pageType: StrategyPageType,
): boolean {
  const lower = option.url.toLowerCase();
  const isInfo = /\/(blog|guia|artigo|dicas|como-|revista|conteudo)\b/.test(lower);
  const isComm = /\/(categoria|categorias|colecao|produto|produtos|loja|c\/|p\/)\b/.test(lower);
  if (pageType === "guide" || pageType === "comparison") {
    return !isComm && option.role !== "hub" && option.role !== "money";
  }
  if (pageType === "category" || pageType === "product" || pageType === "landing") {
    return !isInfo;
  }
  return true;
}

function pickSuggestedTarget(input: {
  keywords: StrategyKeywordItem[];
  pageType: StrategyPageType;
  primaryKeyword: string;
  projectDomain: string | null;
  existingUrls: StrategyExistingUrlOption[];
}): {
  targetType: StrategyTargetType;
  targetUrl: string | null;
  normalizedTargetUrl: string | null;
  targetReason: string;
} {
  const ranked = input.keywords.find((kw) => Boolean(kw.rankingUrl));
  if (ranked?.rankingUrl) {
    return {
      targetType: "existing",
      targetUrl: ranked.rankingUrl,
      normalizedTargetUrl: normalizeStrategyTargetUrl(ranked.rankingUrl, input.projectDomain),
      targetReason:
        ranked.rankingPosition !== null
          ? `URL existente já ranqueando em #${ranked.rankingPosition} para "${ranked.keyword}".`
          : "URL existente identificada no monitoramento de posições.",
    };
  }

  const clusterTokens = topicStemSet(input.keywords.map((kw) => kw.keyword).join(" "));
  let bestOption: StrategyExistingUrlOption | null = null;
  let bestScore = 0;

  for (const option of input.existingUrls) {
    if (!existingOptionMatchesPageType(option, input.pageType)) continue;
    const optionTokens = topicStemSet(`${option.url} ${option.label} ${option.topic ?? ""}`);
    const { overlap, shared } = tokenOverlapRatio(clusterTokens, optionTokens);
    const bonus = option.source === "key_page" ? 0.15 : 0;
    const score = shared >= 2 || overlap >= 0.5 ? overlap + bonus : 0;
    if (score > bestScore) {
      bestScore = score;
      bestOption = option;
    }
  }

  if (bestOption && bestScore >= 0.45) {
    const sourceText =
      bestOption.source === "key_page"
        ? "Página-chave do contexto do projeto"
        : bestOption.source === "audit"
          ? "Página existente encontrada na auditoria"
          : "Página existente do monitoramento";
    return {
      targetType: "existing",
      targetUrl: bestOption.url,
      normalizedTargetUrl: bestOption.normalizedUrl,
      targetReason: `${sourceText} com alta afinidade temática.`,
    };
  }

  const proposedUrl = buildProposedTargetUrl({
    domain: input.projectDomain,
    pageType: input.pageType,
    primaryKeyword: input.primaryKeyword,
  });
  return {
    targetType: "proposed",
    targetUrl: proposedUrl,
    normalizedTargetUrl: normalizeStrategyTargetUrl(proposedUrl, input.projectDomain),
    targetReason: "Nenhuma página existente aderente; URL proposta pelo tipo de página e termo principal.",
  };
}

export function buildSuggestedStrategyGroups(input: {
  candidates: ClusterCandidateKeyword[];
  projectDomain: string | null;
  existingUrls: StrategyExistingUrlOption[];
}): StrategySuggestedGroup[] {
  if (input.candidates.length === 0) return [];

  const sorted = sort(input.candidates, (a, b) => {
    const volDiff = (b.item.searchVolume ?? -1) - (a.item.searchVolume ?? -1);
    return volDiff !== 0 ? volDiff : a.item.keyword.localeCompare(b.item.keyword);
  });

  const stems = sorted.map((entry) => topicStemSet(entry.item.keyword));
  const uf = new DisjointSet(sorted.length);
  const edges: Array<{ left: number; right: number; basis: StrategyGroupingBasis; serpOverlap: number | null }> = [];

  for (let i = 0; i < sorted.length; i += 1) {
    for (let j = i + 1; j < sorted.length; j += 1) {
      const merge = evaluatePairMerge(sorted[i], sorted[j], stems[i], stems[j]);
      if (merge.shouldMerge) {
        uf.union(i, j);
        edges.push({ left: i, right: j, basis: merge.basis, serpOverlap: merge.serpOverlap });
      }
    }
  }

  const buckets = new Map<number, number[]>();
  for (let i = 0; i < sorted.length; i += 1) {
    const root = uf.find(i);
    const list = buckets.get(root) ?? [];
    list.push(i);
    buckets.set(root, list);
  }

  const suggestions: StrategySuggestedGroup[] = [];
  for (const [root, indices] of buckets) {
    const indexSet = new Set(indices);
    const clusterEdges = edges.filter((e) => indexSet.has(e.left) && indexSet.has(e.right));
    const serpEdges = clusterEdges.map((e) => e.serpOverlap).filter((v): v is number => v !== null);
    const serpOverlapScore =
      serpEdges.length > 0
        ? Math.round((serpEdges.reduce((s, v) => s + v, 0) / serpEdges.length) * 1000) / 1000
        : null;
    const groupingBasis: StrategyGroupingBasis =
      serpEdges.length > 0
        ? "serp_overlap"
        : clusterEdges.some((e) => e.basis === "tag_intent")
          ? "tag_intent"
          : "lexical_intent";

    const keywords = indices.map((idx, pos) => ({ ...sorted[idx].item, isPrimary: pos === 0 }));
    const primary = keywords[0];
    const dominantIntent = pickDominantValue(
      keywords.map((kw) => ({ value: kw.intent, weight: Math.max(kw.searchVolume ?? 10, 10) })),
      primary.intent,
    );
    const dominantPageType = pickDominantValue(
      keywords.map((kw) => ({ value: kw.inferredPageType, weight: Math.max(kw.searchVolume ?? 10, 10) })),
      primary.inferredPageType,
    );
    const target = pickSuggestedTarget({
      keywords,
      pageType: dominantPageType,
      primaryKeyword: primary.keyword,
      projectDomain: input.projectDomain,
      existingUrls: input.existingUrls,
    });
    const trimmedName = primary.keyword.trim();

    suggestions.push({
      suggestionKey: `suggestion-${root}-${primary.id}`,
      name: trimmedName ? trimmedName.charAt(0).toUpperCase() + trimmedName.slice(1) : "Grupo sem nome",
      intent: dominantIntent,
      pageType: dominantPageType,
      targetType: target.targetType,
      targetUrl: target.targetUrl,
      normalizedTargetUrl: target.normalizedTargetUrl,
      targetReason: target.targetReason,
      groupingBasis,
      serpOverlapScore,
      primaryKeyword: primary.keyword,
      primaryKeywordId: primary.id,
      metrics: aggregateStrategyGroupMetrics(keywords),
      tags: collectUniqueStrategyTags(keywords),
      keywords,
      conflicts: [],
    });
  }

  return sort(suggestions, (a, b) => {
    const volDiff = b.metrics.totalSearchVolume - a.metrics.totalSearchVolume;
    if (volDiff !== 0) return volDiff;
    const countDiff = b.metrics.keywordCount - a.metrics.keywordCount;
    return countDiff !== 0 ? countDiff : a.name.localeCompare(b.name);
  });
}
