import { sort } from "remeda";
import { normalizeQueryText } from "@/shared/cannibalization";
import { tokenizeTopicText } from "@/shared/personalDifficulty";
import type { CannibalizationCaseListItem } from "@/types/schemas/cannibalization";
import type { KeywordGapRow } from "@/types/schemas/keywordGap";
import type {
  OpportunityAction,
  OpportunityCompetitor,
  OpportunitySource,
} from "@/types/schemas/opportunities";
import {
  normalizeUrlForMatch,
  type OpportunityCandidate,
} from "@/server/features/opportunities/services/opportunityScoring";

export {
  normalizeUrlForMatch,
  productFromUrl,
  scoreOpportunity,
  sortOpportunities,
  type OpportunityCandidate,
} from "@/server/features/opportunities/services/opportunityScoring";

const CONSOLIDATE_CLASSIFICATIONS = new Set([
  "probable_conflict",
  "duplication",
]);
const CLOSED_CASE_STATUSES = new Set(["resolved", "ignored"]);
const ACTION_PRECEDENCE: Record<OpportunityAction, number> = {
  consolidate: 3,
  improve: 2,
  create: 1,
};

export type LocalKeywordMetricLookup = Map<
  string,
  { searchVolume: number | null; keywordDifficulty: number | null }
>;

export type LocalRankLookup = Map<
  string,
  { position: number; url: string | null; checkedAt: string }
>;

function slugify(keyword: string): string {
  const tokens = tokenizeTopicText(keyword);
  return `/${tokens.join("-") || normalizeQueryText(keyword).replace(/\s+/g, "-")}`;
}

function gapCertainty(row: KeywordGapRow): number {
  if (row.category === "weak") return 80;
  if (row.absenceCertainty === "proven_absent") return 80;
  if (row.absenceCertainty === "mixed") return 60;
  return 40;
}

/** Title fully covering the keyword means the page exists but doesn't rank. */
function pageCoveringKeyword(
  keyword: string,
  auditPages: Array<{ url: string; title: string | null }>,
): string | null {
  const tokens = tokenizeTopicText(keyword);
  if (tokens.length === 0) return null;
  const page = auditPages.find((p) => {
    const titleTokens = new Set(tokenizeTopicText(p.title ?? ""));
    return tokens.every((t) => titleTokens.has(t));
  });
  return page?.url ?? null;
}

function pickBetterCompetitor(
  a: OpportunityCompetitor | null,
  b: OpportunityCompetitor | null,
): OpportunityCompetitor | null {
  if (!a) return b;
  if (!b) return a;
  const posA = a.position ?? Number.POSITIVE_INFINITY;
  const posB = b.position ?? Number.POSITIVE_INFINITY;
  return posB < posA ? b : a;
}

function dedupeUrls(urls: string[], excludeUrl: string | null): string[] {
  const excludeNorm = normalizeUrlForMatch(excludeUrl);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const url of urls) {
    const norm = normalizeUrlForMatch(url);
    if (!norm || norm === excludeNorm || seen.has(norm)) continue;
    seen.add(norm);
    out.push(url);
  }
  return out;
}

function mergeRelatedKeywords(
  primaryKeyword: string,
  candidates: Array<{ keyword: string; relatedKeywords: string[] }>,
): string[] {
  const primaryNorm = normalizeQueryText(primaryKeyword);
  const seen = new Set<string>([primaryNorm]);
  const related: string[] = [];
  for (const c of candidates) {
    for (const kw of [c.keyword, ...c.relatedKeywords]) {
      const norm = normalizeQueryText(kw);
      if (!norm || seen.has(norm)) continue;
      seen.add(norm);
      related.push(kw);
    }
  }
  return related;
}

function maxNullable(a: number | null, b: number | null): number | null {
  if (a === null) return b;
  if (b === null) return a;
  return Math.max(a, b);
}

function minNullable(a: number | null, b: number | null): number | null {
  if (a === null) return b;
  if (b === null) return a;
  return Math.min(a, b);
}

function fromGapRow(
  row: KeywordGapRow,
  auditPages: Array<{ url: string; title: string | null }>,
): OpportunityCandidate {
  const competitor = row.bestRivalDomain
    ? {
        domain: row.bestRivalDomain,
        url: row.bestRivalUrl,
        position: row.bestRivalPosition,
      }
    : null;
  const base = {
    key: normalizeQueryText(row.keyword),
    keyword: row.keyword,
    relatedKeywords: [],
    searchVolume: row.searchVolume,
    generalKd: row.keywordDifficulty,
    targetPosition: row.targetPosition,
    competitor,
    gapCertainty: gapCertainty(row),
    conflictConfidence: null,
    conflictUrls: [],
    sources: ["keyword_gap"] satisfies OpportunitySource[],
  };

  if (row.category === "weak" && row.targetUrl) {
    return {
      ...base,
      action: "improve",
      suggestedUrl: row.targetUrl,
      suggestedUrlReason: `Página que já ranqueia em #${row.targetPosition ?? "?"}.`,
    };
  }
  const existing = pageCoveringKeyword(row.keyword, auditPages);
  if (existing) {
    return {
      ...base,
      action: "improve",
      suggestedUrl: existing,
      suggestedUrlReason:
        "Página auditada cujo title já cobre o termo, mas não ranqueia.",
    };
  }
  return {
    ...base,
    action: "create",
    suggestedUrl: slugify(row.keyword),
    suggestedUrlReason: competitor?.url
      ? `Nova página; referência: ${competitor.url}.`
      : "Nova página; nenhuma página auditada cobre o termo.",
  };
}

function mergeTwoCandidates(
  existing: OpportunityCandidate,
  incoming: OpportunityCandidate,
): OpportunityCandidate {
  const incomingWinsAction =
    ACTION_PRECEDENCE[incoming.action] > ACTION_PRECEDENCE[existing.action];
  const sameAction = incoming.action === existing.action;
  const incomingHigherDemand =
    (incoming.searchVolume ?? -1) > (existing.searchVolume ?? -1);

  const lead =
    incomingWinsAction || (sameAction && incomingHigherDemand)
      ? incoming
      : existing;
  const secondary = lead === incoming ? existing : incoming;
  const primaryUrl = lead.suggestedUrl ?? secondary.suggestedUrl;
  const primaryKeyword = incomingHigherDemand
    ? incoming.keyword
    : existing.keyword;

  const combinedConflictUrls =
    lead.action === "consolidate"
      ? dedupeUrls(
          [
            ...existing.conflictUrls,
            ...incoming.conflictUrls,
            ...(existing.action !== "create" && existing.suggestedUrl
              ? [existing.suggestedUrl]
              : []),
            ...(incoming.action !== "create" && incoming.suggestedUrl
              ? [incoming.suggestedUrl]
              : []),
          ],
          primaryUrl,
        )
      : [];

  return {
    key: lead.key,
    keyword: primaryKeyword,
    relatedKeywords: mergeRelatedKeywords(primaryKeyword, [
      existing,
      incoming,
    ]),
    action: lead.action,
    searchVolume: maxNullable(existing.searchVolume, incoming.searchVolume),
    generalKd: minNullable(existing.generalKd, incoming.generalKd),
    targetPosition: minNullable(
      existing.targetPosition,
      incoming.targetPosition,
    ),
    competitor: pickBetterCompetitor(existing.competitor, incoming.competitor),
    gapCertainty: maxNullable(existing.gapCertainty, incoming.gapCertainty),
    conflictConfidence: maxNullable(
      existing.conflictConfidence,
      incoming.conflictConfidence,
    ),
    suggestedUrl: primaryUrl,
    suggestedUrlReason: lead.suggestedUrlReason,
    conflictUrls: combinedConflictUrls,
    sources: [...new Set([...existing.sources, ...incoming.sources])],
  };
}

function mergeConflictCase(
  prev: OpportunityCandidate | undefined,
  c: CannibalizationCaseListItem,
  key: string,
): OpportunityCandidate {
  const allUrls = [
    ...(prev?.action === "consolidate" && prev.suggestedUrl
      ? [prev.suggestedUrl]
      : []),
    ...(prev?.conflictUrls ?? []),
    ...c.urls,
  ];
  const primary =
    c.primaryUrl ??
    (prev && prev.action !== "create" ? prev.suggestedUrl : null) ??
    allUrls[0] ??
    null;

  return {
    key,
    keyword: prev?.keyword ?? c.query,
    relatedKeywords: prev?.relatedKeywords ?? [],
    action: "consolidate",
    searchVolume: prev?.searchVolume ?? null,
    generalKd: prev?.generalKd ?? null,
    targetPosition: prev?.targetPosition ?? null,
    competitor: prev?.competitor ?? null,
    gapCertainty: prev?.gapCertainty ?? null,
    conflictConfidence: Math.max(
      prev?.conflictConfidence ?? 0,
      c.latestConfidenceScore,
    ),
    suggestedUrl: primary,
    suggestedUrlReason: c.primaryUrl
      ? "URL principal definida na revisão do conflito."
      : "URL candidata a principal; as demais devem apontar para ela.",
    conflictUrls: dedupeUrls(allUrls, primary),
    sources: [
      ...new Set([...(prev?.sources ?? []), "cannibalization" as const]),
    ],
  };
}

function applyLocalSignals(
  byQuery: Map<string, OpportunityCandidate>,
  localMetrics?: LocalKeywordMetricLookup,
  localRanks?: LocalRankLookup,
): void {
  if (!localMetrics && !localRanks) return;
  for (const [key, candidate] of byQuery) {
    const metric = localMetrics?.get(key);
    const rank = localRanks?.get(key);
    if (!metric && !rank) continue;
    byQuery.set(key, {
      ...candidate,
      searchVolume: candidate.searchVolume ?? metric?.searchVolume ?? null,
      generalKd: candidate.generalKd ?? metric?.keywordDifficulty ?? null,
      targetPosition: candidate.targetPosition ?? rank?.position ?? null,
    });
  }
}

function normalizedCandidateUrls(c: OpportunityCandidate): string[] {
  return [
    normalizeUrlForMatch(c.suggestedUrl),
    ...c.conflictUrls.map(normalizeUrlForMatch),
  ].filter((u): u is string => u !== null);
}

function dedupeByTargetUrl(
  candidates: OpportunityCandidate[],
): OpportunityCandidate[] {
  const ordered = sort(
    candidates,
    (a, b) =>
      ACTION_PRECEDENCE[b.action] - ACTION_PRECEDENCE[a.action] ||
      (b.searchVolume ?? -1) - (a.searchVolume ?? -1) ||
      a.keyword.localeCompare(b.keyword, "pt-BR"),
  );

  const result: OpportunityCandidate[] = [];
  const indexByNormalizedUrl = new Map<string, number>();

  for (const candidate of ordered) {
    const urls = normalizedCandidateUrls(candidate);
    const existingIdx = urls
      .map((u) => indexByNormalizedUrl.get(u))
      .find((idx): idx is number => idx !== undefined);

    if (existingIdx !== undefined) {
      const current = result[existingIdx];
      if (current) {
        const merged = mergeTwoCandidates(current, candidate);
        result[existingIdx] = merged;
        for (const u of normalizedCandidateUrls(merged)) {
          indexByNormalizedUrl.set(u, existingIdx);
        }
        continue;
      }
    }

    const idx = result.length;
    result.push(candidate);
    for (const u of urls) {
      indexByNormalizedUrl.set(u, idx);
    }
  }

  return result;
}

/**
 * Deduplicates opportunities across query variants and shared target pages so
 * the same opportunity is never counted twice. Conflicts take precedence over
 * gap rows for the same query or any URL involved in the conflict.
 */
export function buildCandidates(input: {
  gapRows: KeywordGapRow[];
  cases: CannibalizationCaseListItem[];
  auditPages: Array<{ url: string; title: string | null }>;
  localMetrics?: LocalKeywordMetricLookup;
  localRanks?: LocalRankLookup;
}): OpportunityCandidate[] {
  const byQuery = new Map<string, OpportunityCandidate>();

  for (const row of input.gapRows) {
    if (row.category !== "missing" && row.category !== "weak") continue;
    const candidate = fromGapRow(row, input.auditPages);
    if (!candidate.key) continue;
    const prev = byQuery.get(candidate.key);
    byQuery.set(
      candidate.key,
      prev ? mergeTwoCandidates(prev, candidate) : candidate,
    );
  }

  for (const c of input.cases) {
    if (CLOSED_CASE_STATUSES.has(c.status)) continue;
    if (!CONSOLIDATE_CLASSIFICATIONS.has(c.latestClassification)) continue;
    const key = normalizeQueryText(c.query);
    if (!key) continue;
    byQuery.set(key, mergeConflictCase(byQuery.get(key), c, key));
  }

  applyLocalSignals(byQuery, input.localMetrics, input.localRanks);
  return dedupeByTargetUrl([...byQuery.values()]);
}
