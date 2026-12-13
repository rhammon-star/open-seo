import {
  buildProposedTargetUrl,
  detectStrategyConflicts,
  inferStrategyPageType,
  normalizeStrategyTargetUrl,
  resolveStrategyIntent,
} from "@/shared/strategy";
import type {
  StrategyCannibalizationSignal,
  StrategyConflict,
  StrategyGroupItem,
  StrategyGroupStatus,
  StrategyGroupingBasis,
  StrategyIntent,
  StrategyKeywordItem,
  StrategyPageType,
  StrategySuggestedGroup,
  StrategyTargetType,
} from "@/types/schemas/strategy";

export type StrategyGroupDraft = {
  groupId?: string;
  name: string;
  intent: StrategyIntent;
  pageType: StrategyPageType;
  targetType: StrategyTargetType;
  targetUrl: string;
  status: StrategyGroupStatus;
  notes: string;
  keywordIds: string[];
  primaryKeywordId: string | null;
  groupingBasis: StrategyGroupingBasis;
  serpOverlapScore: number | null;
};

export function draftFromSavedGroup(
  group: StrategyGroupItem,
): StrategyGroupDraft {
  const primary = group.keywords.find((kw) => kw.isPrimary) ?? group.keywords[0];
  return {
    groupId: group.id,
    name: group.name,
    intent: group.intent,
    pageType: group.pageType,
    targetType: group.targetType,
    targetUrl: group.targetUrl ?? "",
    status: group.status,
    notes: group.notes ?? "",
    keywordIds: group.keywords.map((kw) => kw.id),
    primaryKeywordId: primary?.id ?? null,
    groupingBasis: group.groupingBasis,
    serpOverlapScore: group.serpOverlapScore,
  };
}

export function draftFromSuggestion(
  suggestion: StrategySuggestedGroup,
): StrategyGroupDraft {
  return {
    name: suggestion.name,
    intent: suggestion.intent,
    pageType: suggestion.pageType,
    targetType: suggestion.targetType,
    targetUrl: suggestion.targetUrl ?? "",
    status: "planned",
    notes: suggestion.targetReason,
    keywordIds: suggestion.keywords.map((kw) => kw.id),
    primaryKeywordId: suggestion.primaryKeywordId,
    groupingBasis: suggestion.groupingBasis,
    serpOverlapScore: suggestion.serpOverlapScore,
  };
}

export function draftFromKeywords(
  keywords: StrategyKeywordItem[],
  projectDomain: string | null,
): StrategyGroupDraft {
  const primary = keywords[0];
  const primaryText = primary?.keyword ?? "";
  const intent = primary
    ? primary.intent
    : resolveStrategyIntent(primaryText, null, projectDomain);
  const pageType = primary
    ? primary.inferredPageType
    : inferStrategyPageType({ keyword: primaryText, intent });
  const targetUrl = primaryText
    ? buildProposedTargetUrl({
        domain: projectDomain,
        pageType,
        primaryKeyword: primaryText,
      })
    : "";

  return {
    name: primaryText
      ? primaryText.charAt(0).toUpperCase() + primaryText.slice(1)
      : "",
    intent,
    pageType,
    targetType: targetUrl ? "proposed" : "unassigned",
    targetUrl,
    status: "planned",
    notes: "",
    keywordIds: keywords.map((kw) => kw.id),
    primaryKeywordId: primary?.id ?? null,
    groupingBasis: "manual",
    serpOverlapScore: null,
  };
}

export function previewDraftConflicts(input: {
  draft: StrategyGroupDraft;
  savedGroups: StrategyGroupItem[];
  cannibalizationSignals: StrategyCannibalizationSignal[];
  projectDomain: string | null;
  allKeywordsById: Map<string, StrategyKeywordItem>;
}): StrategyConflict[] {
  const draftId = input.draft.groupId ?? "__draft__";
  const targetUrl =
    input.draft.targetType === "unassigned"
      ? null
      : input.draft.targetUrl.trim() || null;
  const normalizedTargetUrl = normalizeStrategyTargetUrl(
    targetUrl,
    input.projectDomain,
  );
  const draftKeywords = input.draft.keywordIds
    .map((id) => input.allKeywordsById.get(id))
    .filter((kw): kw is StrategyKeywordItem => Boolean(kw));

  const otherGroups = input.savedGroups
    .filter((group) => group.id !== draftId)
    .map((group) => ({
      id: group.id,
      name: group.name,
      targetUrl: group.targetUrl,
      normalizedTargetUrl: group.normalizedTargetUrl,
      keywords: group.keywords,
    }));

  const conflictsByGroup = detectStrategyConflicts({
    groups: [
      ...otherGroups,
      {
        id: draftId,
        name: input.draft.name || "Grupo em edição",
        targetUrl,
        normalizedTargetUrl,
        keywords: draftKeywords,
      },
    ],
    cannibalizationSignals: input.cannibalizationSignals,
    projectDomain: input.projectDomain,
  });

  return conflictsByGroup.get(draftId) ?? [];
}

export function formatStrategyVolume(value: number | null): string {
  if (value === null) return "-";
  return value.toLocaleString("pt-BR");
}

export function formatStrategyOverlap(score: number | null): string | null {
  if (score === null) return null;
  return `${Math.round(score * 100)}% SERP`;
}
