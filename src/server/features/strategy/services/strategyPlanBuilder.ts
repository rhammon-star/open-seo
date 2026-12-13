import { sort } from "remeda";
import { calculatePersonalDifficulty } from "@/server/features/personalDifficulty/services/personalDifficultyModel";
import type {
  StrategyGroupKeywordRow,
  StrategyGroupRow,
} from "@/server/features/strategy/repositories/StrategyRepository";
import type { StrategyRankingSignal } from "@/server/features/strategy/repositories/StrategySignalsRepository";
import {
  aggregateStrategyGroupMetrics,
  buildSuggestedStrategyGroups,
  collectUniqueStrategyTags,
  type ClusterCandidateKeyword,
} from "@/server/features/strategy/services/strategyClustering";
import {
  detectStrategyConflicts,
  inferStrategyPageType,
  normalizeStrategyTargetUrl,
  resolveStrategyIntent,
  type ConflictGroupInput,
} from "@/shared/strategy";
import type { PersonalDifficultySerpItem } from "@/types/schemas/personalDifficulty";
import type {
  StrategyCannibalizationSignal,
  StrategyExistingUrlOption,
  StrategyGroupItem,
  StrategyKeywordItem,
  StrategyKeywordTag,
  StrategyPlanResponse,
} from "@/types/schemas/strategy";

export type SavedKeywordEntry = {
  row: { id: string; keyword: string; locationCode: number; languageCode: string };
  metric: {
    searchVolume: number | null;
    keywordDifficulty: number | null;
    intent: string | null;
  } | null;
  tags: StrategyKeywordTag[];
};

export type BuildStrategyPlanInput = {
  projectId: string;
  projectName: string | null;
  projectDomain: string | null;
  savedRows: SavedKeywordEntry[];
  availableTags: Array<StrategyKeywordTag & { keywordCount: number }>;
  storedGroups: StrategyGroupRow[];
  storedMembers: StrategyGroupKeywordRow[];
  contextSections: Array<{ key: string; content: string }>;
  keyPages: Array<{ url: string; role: string; topic: string | null }>;
  auditPages: Array<{ url: string; title: string | null; metaDescription: string | null }>;
  domainBacklinks: { referringDomains: number | null; backlinks: number | null; source: string } | null;
  cannibalizationSignals: StrategyCannibalizationSignal[];
  rankingSignals: Map<string, StrategyRankingSignal>;
  cachedSerpsByKeywordId: Map<string, PersonalDifficultySerpItem[]>;
};

function buildExistingUrlOptions(
  input: Pick<BuildStrategyPlanInput, "projectDomain" | "keyPages" | "auditPages" | "rankingSignals">,
): StrategyExistingUrlOption[] {
  const byNormalized = new Map<string, StrategyExistingUrlOption>();
  const add = (option: StrategyExistingUrlOption) => {
    if (!byNormalized.has(option.normalizedUrl)) byNormalized.set(option.normalizedUrl, option);
  };

  for (const page of input.keyPages) {
    const normalizedUrl = normalizeStrategyTargetUrl(page.url, input.projectDomain);
    if (!normalizedUrl) continue;
    add({
      url: page.url,
      normalizedUrl,
      source: "key_page",
      label: page.topic?.trim() || page.url,
      role: page.role,
      topic: page.topic,
    });
  }

  for (const signal of input.rankingSignals.values()) {
    if (!signal.url) continue;
    const normalizedUrl = normalizeStrategyTargetUrl(signal.url, input.projectDomain);
    if (!normalizedUrl) continue;
    add({
      url: signal.url,
      normalizedUrl,
      source: "rank_tracking",
      label: `${signal.url} (pos. #${signal.position})`,
      role: null,
      topic: null,
    });
  }

  for (const page of input.auditPages) {
    const normalizedUrl = normalizeStrategyTargetUrl(page.url, input.projectDomain);
    if (!normalizedUrl) continue;
    add({
      url: page.url,
      normalizedUrl,
      source: "audit",
      label: page.title?.trim() ? `${page.title.trim()} — ${page.url}` : page.url,
      role: null,
      topic: page.title,
    });
  }

  return sort([...byNormalized.values()], (a, b) => a.url.localeCompare(b.url));
}

function summarizeProjectContext(sections: Array<{ key: string; content: string }>): string | null {
  const keys = ["business_overview", "positioning", "current_goal"];
  const parts = keys
    .map((key) => sections.find((s) => s.key === key)?.content.trim())
    .filter((value): value is string => Boolean(value));
  if (parts.length === 0) return null;
  const joined = parts.join(" · ");
  return joined.length > 260 ? `${joined.slice(0, 257)}...` : joined;
}

function enrichKeywords(input: BuildStrategyPlanInput): Map<string, ClusterCandidateKeyword> {
  const map = new Map<string, ClusterCandidateKeyword>();
  for (const entry of input.savedRows) {
    const serpItems = input.cachedSerpsByKeywordId.get(entry.row.id) ?? [];
    const serpUrls = serpItems.map((item) => item.url).filter(Boolean);
    const ranking = input.rankingSignals.get(entry.row.keyword.trim().toLowerCase()) ?? null;
    const intent = resolveStrategyIntent(
      entry.row.keyword,
      entry.metric?.intent,
      input.projectDomain ?? input.projectName,
    );
    const inferredPageType = inferStrategyPageType({
      keyword: entry.row.keyword,
      intent,
      serpUrls,
      tagNames: entry.tags.map((t) => t.name),
    });
    const pd = calculatePersonalDifficulty({
      projectId: input.projectId,
      keyword: entry.row.keyword,
      targetDomain: input.projectDomain,
      generalKd: entry.metric?.keywordDifficulty ?? null,
      serpItems,
      rankTrackingPosition: ranking,
      gscQueryMatch: null,
      domainBacklinks: input.domainBacklinks,
      auditPages: input.auditPages,
      gscTopicalPages: [],
    });

    map.set(entry.row.id, {
      serpUrls,
      item: {
        id: entry.row.id,
        keyword: entry.row.keyword,
        searchVolume: entry.metric?.searchVolume ?? null,
        keywordDifficulty: entry.metric?.keywordDifficulty ?? null,
        personalDifficulty: pd.available ? pd.personalizedDifficulty : null,
        personalDifficultyConfidence: pd.available ? pd.confidence.level : null,
        intent,
        inferredPageType,
        isPrimary: false,
        tags: entry.tags,
        rankingUrl: ranking?.url ?? null,
        rankingPosition: ranking?.position ?? null,
        hasCachedSerp: serpItems.length > 0,
      },
    });
  }
  return map;
}

function attachConflicts(input: {
  savedGroups: StrategyGroupItem[];
  suggestedGroups: ReturnType<typeof buildSuggestedStrategyGroups>;
  cannibalizationSignals: StrategyCannibalizationSignal[];
  projectDomain: string | null;
}): void {
  const conflictInputs: ConflictGroupInput[] = [
    ...input.savedGroups.map((g) => ({
      id: g.id,
      name: g.name,
      targetUrl: g.targetUrl,
      normalizedTargetUrl: g.normalizedTargetUrl,
      keywords: g.keywords,
    })),
    ...input.suggestedGroups.map((s) => ({
      id: s.suggestionKey,
      name: `${s.name} (sugestão)`,
      targetUrl: s.targetUrl,
      normalizedTargetUrl: s.normalizedTargetUrl,
      keywords: s.keywords,
    })),
  ];

  const byGroup = detectStrategyConflicts({
    groups: conflictInputs,
    cannibalizationSignals: input.cannibalizationSignals,
    projectDomain: input.projectDomain,
  });

  const savedIdSet = new Set(input.savedGroups.map((g) => g.id));
  for (const group of input.savedGroups) {
    group.conflicts = (byGroup.get(group.id) ?? [])
      .map((conflict) => {
        if (conflict.type !== "duplicate_target_url") return conflict;
        const keep = conflict.relatedGroupIds
          .map((id, idx) => (savedIdSet.has(id) ? idx : -1))
          .filter((idx) => idx >= 0);
        if (keep.length === 0) return null;
        const relatedGroupIds = keep.map((i) => conflict.relatedGroupIds[i]);
        const relatedGroupNames = keep.map((i) => conflict.relatedGroupNames[i]);
        return {
          ...conflict,
          relatedGroupIds,
          relatedGroupNames,
          message: `Mesma URL de destino usada por ${relatedGroupNames.map((n) => `"${n}"`).join(", ")}.`,
        };
      })
      .filter((c): c is NonNullable<typeof c> => c !== null);
  }

  for (const suggestion of input.suggestedGroups) {
    suggestion.conflicts = byGroup.get(suggestion.suggestionKey) ?? [];
  }
}

export function buildStrategyPlanResponse(
  input: BuildStrategyPlanInput,
): StrategyPlanResponse {
  const keywordById = enrichKeywords(input);
  const membersByGroupId = new Map<string, Array<{ savedKeywordId: string; isPrimary: boolean }>>();
  const assignedIds = new Set<string>();

  for (const member of input.storedMembers) {
    const list = membersByGroupId.get(member.groupId) ?? [];
    list.push({ savedKeywordId: member.savedKeywordId, isPrimary: member.isPrimary });
    membersByGroupId.set(member.groupId, list);
    assignedIds.add(member.savedKeywordId);
  }

  const savedGroups: StrategyGroupItem[] = input.storedGroups.map((row) => {
    const keywords = sort(
      (membersByGroupId.get(row.id) ?? [])
        .map((ref) => {
          const found = keywordById.get(ref.savedKeywordId);
          return found ? { ...found.item, isPrimary: ref.isPrimary } : null;
        })
        .filter((item): item is StrategyKeywordItem => item !== null),
      (a, b) =>
        a.isPrimary !== b.isPrimary
          ? a.isPrimary
            ? -1
            : 1
          : (b.searchVolume ?? -1) - (a.searchVolume ?? -1),
    );
    return {
      id: row.id,
      projectId: row.projectId,
      name: row.name,
      intent: row.intent,
      pageType: row.pageType,
      targetType: row.targetType,
      targetUrl: row.targetUrl,
      normalizedTargetUrl:
        row.normalizedTargetUrl ?? normalizeStrategyTargetUrl(row.targetUrl, input.projectDomain),
      status: row.status,
      notes: row.notes,
      groupingBasis: row.groupingBasis,
      serpOverlapScore: row.serpOverlapScore,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      primaryKeyword: keywords.find((k) => k.isPrimary)?.keyword ?? keywords[0]?.keyword ?? null,
      metrics: aggregateStrategyGroupMetrics(keywords),
      tags: collectUniqueStrategyTags(keywords),
      keywords,
      conflicts: [],
    };
  });

  const existingUrls = buildExistingUrlOptions(input);
  const unassignedCandidates = [...keywordById.values()].filter((c) => !assignedIds.has(c.item.id));
  const suggestedGroups = buildSuggestedStrategyGroups({
    candidates: unassignedCandidates,
    projectDomain: input.projectDomain,
    existingUrls,
  });

  attachConflicts({
    savedGroups,
    suggestedGroups,
    cannibalizationSignals: input.cannibalizationSignals,
    projectDomain: input.projectDomain,
  });

  const allKeywords = [...keywordById.values()].map((c) => c.item);
  const overall = aggregateStrategyGroupMetrics(allKeywords);
  const limitations: string[] = [];

  if (input.cachedSerpsByKeywordId.size === 0 && allKeywords.length > 0) {
    limitations.push(
      "Nenhuma SERP em cache encontrada para estes termos; o agrupamento usou intenção, tipo de página, tags e afinidade temática sem chamadas pagas.",
    );
  } else if (input.cachedSerpsByKeywordId.size < allKeywords.length) {
    limitations.push(
      `Sobreposição real de SERP disponível para ${input.cachedSerpsByKeywordId.size} de ${allKeywords.length} palavras salvas; demais termos usam intenção, tags e afinidade temática.`,
    );
  }
  if (!input.projectDomain) {
    limitations.push(
      "Configure o domínio do projeto para calcular dificuldade pessoal (020) e sugerir URLs existentes automaticamente.",
    );
  } else if (overall.personalDifficultyCoverage === 0 && allKeywords.length > 0) {
    limitations.push(
      "Dificuldade pessoal (020) aguarda ao menos 2 sinais locais (auditoria concluída, backlinks em cache/histórico ou monitoramento de posições).",
    );
  }

  return {
    projectId: input.projectId,
    projectDomain: input.projectDomain,
    projectContextSummary: summarizeProjectContext(input.contextSections),
    availableTags: input.availableTags,
    existingUrls,
    cannibalizationSignals: input.cannibalizationSignals,
    groups: savedGroups,
    suggestedGroups,
    unassignedKeywords: unassignedCandidates.map((c) => c.item),
    summary: {
      totalSavedKeywords: allKeywords.length,
      mappedKeywordsCount: allKeywords.length - unassignedCandidates.length,
      unassignedKeywordsCount: unassignedCandidates.length,
      totalGroups: savedGroups.length,
      suggestedGroupsCount: suggestedGroups.length,
      totalPlannedVolume: savedGroups.reduce((s, g) => s + g.metrics.totalSearchVolume, 0),
      avgKeywordDifficulty: overall.avgKeywordDifficulty,
      avgPersonalDifficulty: overall.avgPersonalDifficulty,
      conflictGroupsCount: savedGroups.filter((g) => g.conflicts.length > 0).length,
      cachedSerpKeywordsCount: input.cachedSerpsByKeywordId.size,
    },
    limitations,
  };
}
