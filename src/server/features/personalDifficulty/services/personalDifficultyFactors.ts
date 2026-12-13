import { sort } from "remeda";
import {
  PERSONAL_DIFFICULTY_FACTOR_LABELS,
  PERSONAL_DIFFICULTY_WEIGHTS,
  domainsMatch,
  tokenizeTopicText,
} from "@/shared/personalDifficulty";
import type {
  PersonalDifficultyFactor,
  PersonalDifficultySerpItem,
} from "@/types/schemas/personalDifficulty";

export type PersonalDifficultySignals = {
  projectId: string;
  keyword: string;
  targetDomain: string | null;
  generalKd: number | null;
  serpItems: PersonalDifficultySerpItem[];
  rankTrackingPosition: {
    position: number;
    url: string | null;
    checkedAt: string;
  } | null;
  gscQueryMatch: {
    position: number;
    clicks: number;
    impressions: number;
  } | null;
  domainBacklinks: {
    referringDomains: number | null;
    backlinks: number | null;
    source: string;
  } | null;
  auditPages: Array<{
    url: string;
    title: string | null;
    metaDescription: string | null;
  }>;
  gscTopicalPages: Array<{
    urlOrQuery: string;
    clicks: number;
    impressions: number;
  }>;
};

export function clampScore(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function median(values: number[]): number {
  const sorted = sort(values, (a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length === 0) return 0;
  if (sorted.length % 2 === 1) return sorted[mid] ?? 0;
  return ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

function positionToDifficulty(position: number): number {
  if (position <= 3) return 12;
  if (position <= 10) return Math.round(15 + (position - 4) * 3.5);
  if (position <= 20) return Math.round(40 + (position - 11) * 2.0);
  if (position <= 50) return Math.round(60 + ((position - 21) / 29) * 20);
  return 85;
}

export function evaluatePositionFactor(
  signals: PersonalDifficultySignals,
): PersonalDifficultyFactor {
  const weight = PERSONAL_DIFFICULTY_WEIGHTS.current_position;
  const label = PERSONAL_DIFFICULTY_FACTOR_LABELS.current_position;

  if (!signals.targetDomain) {
    return {
      key: "current_position",
      label,
      available: false,
      weight,
      effectiveWeight: 0,
      score: null,
      summary: "Nenhum domínio informado para verificar posicionamento.",
      source: "Indisponível",
    };
  }

  const serpHit = signals.serpItems.find((item) =>
    domainsMatch(item.domain || item.url, signals.targetDomain),
  );
  if (serpHit) {
    return {
      key: "current_position",
      label,
      available: true,
      weight,
      effectiveWeight: weight,
      score: positionToDifficulty(serpHit.rank),
      summary: `Domínio ranqueado na #${serpHit.rank} posição orgânica da SERP carregada.`,
      source: "SERP analisada",
    };
  }

  if (signals.rankTrackingPosition) {
    const pos = signals.rankTrackingPosition.position;
    return {
      key: "current_position",
      label,
      available: true,
      weight,
      effectiveWeight: weight,
      score: positionToDifficulty(pos),
      summary: `Última coleta no rank-tracking em #${pos}.`,
      source: "Rank-tracking",
    };
  }

  if (signals.gscQueryMatch) {
    const pos = signals.gscQueryMatch.position;
    return {
      key: "current_position",
      label,
      available: true,
      weight,
      effectiveWeight: weight,
      score: positionToDifficulty(pos),
      summary: `Posição média de #${pos.toFixed(1)} no Google Search Console (${signals.gscQueryMatch.impressions.toLocaleString("pt-BR")} impressões).`,
      source: "Google Search Console",
    };
  }

  if (signals.serpItems.length > 0) {
    return {
      key: "current_position",
      label,
      available: true,
      weight,
      effectiveWeight: weight,
      score: 82,
      summary: `Domínio ausente do top ${signals.serpItems.length} orgânico observado na SERP.`,
      source: `SERP (top ${signals.serpItems.length})`,
    };
  }

  return {
    key: "current_position",
    label,
    available: false,
    weight,
    effectiveWeight: 0,
    score: null,
    summary:
      "Sem posição observada na SERP, rank-tracking ou Google Search Console para este termo.",
    source: "Indisponível",
  };
}

export function evaluateBacklinkFactor(
  signals: PersonalDifficultySignals,
): PersonalDifficultyFactor {
  const weight = PERSONAL_DIFFICULTY_WEIGHTS.relative_backlink_strength;
  const label = PERSONAL_DIFFICULTY_FACTOR_LABELS.relative_backlink_strength;
  const top10 = signals.serpItems
    .filter((item) => item.rank <= 10)
    .slice(0, 10);

  const serpDomainHit = signals.targetDomain
    ? signals.serpItems.find((item) =>
        domainsMatch(item.domain || item.url, signals.targetDomain),
      )
    : undefined;

  const domainRd =
    signals.domainBacklinks?.referringDomains ??
    serpDomainHit?.referringDomains ??
    null;
  const domainBacklinks =
    signals.domainBacklinks?.backlinks ?? serpDomainHit?.backlinks ?? null;
  const domainSource =
    signals.domainBacklinks?.source ??
    (serpDomainHit ? "SERP do domínio" : "Indisponível");

  const top10Rd = top10
    .map((item) => item.referringDomains)
    .filter((v): v is number => v !== null);
  const top10Bl = top10
    .map((item) => item.backlinks)
    .filter((v): v is number => v !== null);

  if (top10Rd.length >= 3 && domainRd !== null) {
    const medianTop10Rd = median(top10Rd);
    const ratioLog =
      (Math.log1p(domainRd) + 0.5) / (Math.log1p(medianTop10Rd) + 0.5);
    const score = clampScore(
      Math.round(92 - Math.min(2, ratioLog) * 38),
      8,
      95,
    );
    return {
      key: "relative_backlink_strength",
      label,
      available: true,
      weight,
      effectiveWeight: weight,
      score,
      summary: `${domainRd.toLocaleString("pt-BR")} domínios de referência frente à mediana de ${Math.round(medianTop10Rd).toLocaleString("pt-BR")} no top 10.`,
      source: `${domainSource} vs. SERP top 10`,
    };
  }

  if (top10Bl.length >= 3 && domainBacklinks !== null) {
    const medianTop10Bl = median(top10Bl);
    const ratioLog =
      (Math.log1p(domainBacklinks) + 0.5) / (Math.log1p(medianTop10Bl) + 0.5);
    const score = clampScore(
      Math.round(92 - Math.min(2, ratioLog) * 38),
      8,
      95,
    );
    return {
      key: "relative_backlink_strength",
      label,
      available: true,
      weight,
      effectiveWeight: weight,
      score,
      summary: `${domainBacklinks.toLocaleString("pt-BR")} backlinks frente à mediana de ${Math.round(medianTop10Bl).toLocaleString("pt-BR")} no top 10.`,
      source: `${domainSource} vs. SERP top 10`,
    };
  }

  return {
    key: "relative_backlink_strength",
    label,
    available: false,
    weight,
    effectiveWeight: 0,
    score: null,
    summary:
      top10Rd.length < 3
        ? "Aguardando métricas de backlinks do top 10 da SERP para comparação."
        : "Sem perfil de backlinks em cache ou histórico local para o domínio.",
    source: "Indisponível",
  };
}

function extractTop10ThemeTokens(
  top10: PersonalDifficultySerpItem[],
  queryTokens: string[],
): string[] {
  const counts = new Map<string, number>();
  const querySet = new Set(queryTokens);
  for (const item of top10) {
    const tokens = tokenizeTopicText(
      `${item.title} ${item.url} ${item.description}`,
    );
    for (const token of tokens) {
      if (querySet.has(token)) continue;
      counts.set(token, (counts.get(token) ?? 0) + 1);
    }
  }
  return sort(
    [...counts.entries()].filter(([, count]) => count >= 2),
    (a, b) => b[1] - a[1],
  )
    .slice(0, 12)
    .map(([token]) => token);
}

function computeTextCoverage(
  candidateTokens: string[],
  targetTokens: string[],
): number {
  if (targetTokens.length === 0) return 0;
  const set = new Set(candidateTokens);
  let matched = 0;
  for (const token of targetTokens) {
    if (set.has(token)) matched += 1;
  }
  return matched / targetTokens.length;
}

export function evaluateTopicalFactor(
  signals: PersonalDifficultySignals,
): PersonalDifficultyFactor {
  const weight = PERSONAL_DIFFICULTY_WEIGHTS.topical_relevance;
  const label = PERSONAL_DIFFICULTY_FACTOR_LABELS.topical_relevance;
  const top10 = signals.serpItems
    .filter((item) => item.rank <= 10)
    .slice(0, 10);
  const queryTokens = tokenizeTopicText(signals.keyword);
  const themeTokens = extractTop10ThemeTokens(top10, queryTokens);

  const serpHits = signals.targetDomain
    ? signals.serpItems.filter((item) =>
        domainsMatch(item.domain || item.url, signals.targetDomain),
      )
    : [];

  const candidateTexts: string[] = [
    ...signals.auditPages.map(
      (p) => `${p.url} ${p.title ?? ""} ${p.metaDescription ?? ""}`,
    ),
    ...signals.gscTopicalPages.map((p) => p.urlOrQuery),
    ...serpHits.map((s) => `${s.url} ${s.title} ${s.description}`),
  ];

  const hasEvidence =
    candidateTexts.length > 0 || signals.gscQueryMatch !== null;
  if (!signals.targetDomain || !hasEvidence || queryTokens.length === 0) {
    return {
      key: "topical_relevance",
      label,
      available: false,
      weight,
      effectiveWeight: 0,
      score: null,
      summary:
        "Sem páginas auditadas, dados do GSC ou presença na SERP para medir aderência temática.",
      source: "Indisponível",
    };
  }

  let bestQueryCoverage = signals.gscQueryMatch ? 0.85 : 0;
  let bestThemeOverlap = 0;
  let matchingEntries = signals.gscQueryMatch ? 1 : 0;

  for (const text of candidateTexts) {
    const tokens = tokenizeTopicText(text);
    const qCov = computeTextCoverage(tokens, queryTokens);
    const tCov =
      themeTokens.length > 0 ? computeTextCoverage(tokens, themeTokens) : qCov;
    if (qCov >= 0.5) matchingEntries += 1;
    if (qCov > bestQueryCoverage) bestQueryCoverage = qCov;
    if (tCov > bestThemeOverlap) bestThemeOverlap = tCov;
  }

  const clusterDepthBonus = Math.min(0.15, matchingEntries * 0.03);
  const strength = clampScore(
    bestQueryCoverage * 0.65 + bestThemeOverlap * 0.2 + clusterDepthBonus,
    0,
    1,
  );
  const score = clampScore(Math.round(86 - strength * 68), 14, 88);

  const sources: string[] = [];
  if (signals.auditPages.length > 0) sources.push("Auditoria do site");
  if (signals.gscTopicalPages.length > 0 || signals.gscQueryMatch) {
    sources.push("GSC");
  }
  if (serpHits.length > 0) sources.push("SERP");

  return {
    key: "topical_relevance",
    label,
    available: true,
    weight,
    effectiveWeight: weight,
    score,
    summary: `Cobertura temática de ${Math.round(bestQueryCoverage * 100)}% do termo em ${matchingEntries} página(s)/consulta(s) observada(s).`,
    source: sources.join(" + "),
  };
}
