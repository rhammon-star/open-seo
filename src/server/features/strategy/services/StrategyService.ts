import { KeywordResearchRepository } from "@/server/features/keywords/repositories/KeywordResearchRepository";
import { PersonalDifficultyRepository } from "@/server/features/personalDifficulty/repositories/PersonalDifficultyRepository";
import { ProjectContextRepository } from "@/server/features/project-context/repositories/ProjectContextRepository";
import {
  StrategyRepository,
  type StrategyGroupWriteInput,
} from "@/server/features/strategy/repositories/StrategyRepository";
import { StrategySignalsRepository } from "@/server/features/strategy/repositories/StrategySignalsRepository";
import { buildStrategyPlanResponse } from "@/server/features/strategy/services/strategyPlanBuilder";
import { AppError } from "@/server/lib/errors";
import { normalizeDomainInput } from "@/shared/personalDifficulty";
import { normalizeStrategyTargetUrl } from "@/shared/strategy";
import type {
  ApplyStrategySuggestionsInput,
  DeleteStrategyGroupInput,
  GetStrategyPlanInput,
  MoveStrategyKeywordInput,
  SaveStrategyGroupInput,
  StrategyPlanResponse,
} from "@/types/schemas/strategy";

export type StrategyProjectScopeContext = {
  organizationId: string;
  projectId: string;
  project: {
    name?: string | null;
    domain: string | null;
    locationCode: number;
    languageCode: string;
  };
};

async function assertKeywordsBelongToProject(
  projectId: string,
  keywordIds: string[],
): Promise<void> {
  if (keywordIds.length === 0) return;
  const owned = await StrategyRepository.findProjectSavedKeywordIds(
    projectId,
    keywordIds,
  );
  if (keywordIds.some((id) => !owned.has(id))) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Uma ou mais palavras-chave informadas não pertencem a este projeto.",
    );
  }
}

async function getPlan(
  context: StrategyProjectScopeContext,
  input: Omit<GetStrategyPlanInput, "projectId">,
): Promise<StrategyPlanResponse> {
  const projectDomain = normalizeDomainInput(context.project.domain);
  const [
    savedResult,
    stored,
    contextSections,
    keyPages,
    cannibalizationSignals,
    rankingSignals,
    auditPages,
    cachedBacklinks,
    snapshotBacklinks,
  ] = await Promise.all([
    KeywordResearchRepository.listSavedKeywordsByProject({
      projectId: context.projectId,
      tagIds: input.tagIds && input.tagIds.length > 0 ? input.tagIds : undefined,
      sort: "searchVolume",
      order: "desc",
    }),
    StrategyRepository.listGroupsWithMembers(context.projectId),
    ProjectContextRepository.listSections(context.projectId),
    ProjectContextRepository.listKeyPages(context.projectId),
    StrategySignalsRepository.listOpenCannibalizationSignals(
      context.projectId,
      projectDomain,
    ),
    StrategySignalsRepository.listLatestRankingSignals(
      context.projectId,
      projectDomain,
    ),
    projectDomain
      ? PersonalDifficultyRepository.getLatestAuditPagesForDomain(
          context.projectId,
          projectDomain,
        )
      : Promise.resolve([]),
    projectDomain
      ? PersonalDifficultyRepository.getCachedBacklinksProfile({
          organizationId: context.organizationId,
          projectId: context.projectId,
          domain: projectDomain,
          locationCode: context.project.locationCode,
          languageCode: context.project.languageCode,
        })
      : Promise.resolve(null),
    projectDomain
      ? PersonalDifficultyRepository.getLatestBacklinkSnapshot(
          context.projectId,
          projectDomain,
        )
      : Promise.resolve(null),
  ]);

  const cachedSerpsByKeywordId =
    await StrategySignalsRepository.listCachedSerpsForKeywords({
      organizationId: context.organizationId,
      projectId: context.projectId,
      keywords: savedResult.rows.map(({ row }) => ({
        id: row.id,
        keyword: row.keyword,
        locationCode: row.locationCode,
        languageCode: row.languageCode,
      })),
    });

  return buildStrategyPlanResponse({
    projectId: context.projectId,
    projectName: context.project.name ?? null,
    projectDomain,
    savedRows: savedResult.rows.map(({ row, metric, tags }) => ({
      row,
      metric,
      tags: tags.map((tag) => ({
        id: tag.id,
        name: tag.name,
        normalizedName: tag.normalizedName,
        color: tag.color,
      })),
    })),
    availableTags: savedResult.tags.map((tag) => ({
      id: tag.id,
      name: tag.name,
      normalizedName: tag.normalizedName,
      color: tag.color,
      keywordCount: tag.keywordCount,
    })),
    storedGroups: stored.groups,
    storedMembers: stored.members,
    contextSections,
    keyPages,
    auditPages,
    domainBacklinks: cachedBacklinks ?? snapshotBacklinks,
    cannibalizationSignals,
    rankingSignals,
    cachedSerpsByKeywordId,
  });
}

async function saveGroup(
  context: StrategyProjectScopeContext,
  input: Omit<SaveStrategyGroupInput, "projectId">,
): Promise<{ groupId: string }> {
  const isUpdate = Boolean(input.groupId);
  if (input.groupId) {
    const existing = await StrategyRepository.getGroupById(
      context.projectId,
      input.groupId,
    );
    if (!existing) {
      throw new AppError("NOT_FOUND", "Grupo estratégico não encontrado.");
    }
  }

  const uniqueKeywordIds = [...new Set(input.keywordIds)];
  await assertKeywordsBelongToProject(context.projectId, uniqueKeywordIds);

  const targetUrl =
    input.targetType === "unassigned" ? null : (input.targetUrl ?? null);
  const groupId = input.groupId ?? crypto.randomUUID();
  const primaryKeywordId =
    input.primaryKeywordId && uniqueKeywordIds.includes(input.primaryKeywordId)
      ? input.primaryKeywordId
      : (uniqueKeywordIds[0] ?? null);

  await StrategyRepository.upsertGroupWithKeywords(
    {
      id: groupId,
      projectId: context.projectId,
      name: input.name,
      intent: input.intent,
      pageType: input.pageType,
      targetType: input.targetType,
      targetUrl,
      normalizedTargetUrl: normalizeStrategyTargetUrl(
        targetUrl,
        context.project.domain,
      ),
      status: input.status,
      notes: input.notes ?? null,
      groupingBasis: input.groupingBasis,
      serpOverlapScore: input.serpOverlapScore ?? null,
      keywordIds: uniqueKeywordIds,
      primaryKeywordId,
    },
    isUpdate,
  );

  return { groupId };
}

async function applySuggestions(
  context: StrategyProjectScopeContext,
  input: Omit<ApplyStrategySuggestionsInput, "projectId">,
): Promise<{ createdCount: number; groupIds: string[] }> {
  const allKeywordIds = input.groups.flatMap((group) => group.keywordIds);
  await assertKeywordsBelongToProject(context.projectId, allKeywordIds);

  const seenKeywordIds = new Set<string>();
  const writes: StrategyGroupWriteInput[] = [];

  for (const draft of input.groups) {
    const keywordIds = draft.keywordIds.filter((id) => {
      if (seenKeywordIds.has(id)) return false;
      seenKeywordIds.add(id);
      return true;
    });
    if (keywordIds.length === 0) continue;

    const targetUrl =
      draft.targetType === "unassigned" ? null : (draft.targetUrl ?? null);
    writes.push({
      id: crypto.randomUUID(),
      projectId: context.projectId,
      name: draft.name,
      intent: draft.intent,
      pageType: draft.pageType,
      targetType: draft.targetType,
      targetUrl,
      normalizedTargetUrl: normalizeStrategyTargetUrl(
        targetUrl,
        context.project.domain,
      ),
      status: draft.status,
      notes: draft.notes ?? null,
      groupingBasis: draft.groupingBasis,
      serpOverlapScore: draft.serpOverlapScore ?? null,
      keywordIds,
      primaryKeywordId:
        draft.primaryKeywordId && keywordIds.includes(draft.primaryKeywordId)
          ? draft.primaryKeywordId
          : keywordIds[0],
    });
  }

  await StrategyRepository.createGroupsBatch(writes);
  return { createdCount: writes.length, groupIds: writes.map((w) => w.id) };
}

async function deleteGroup(
  context: StrategyProjectScopeContext,
  input: Omit<DeleteStrategyGroupInput, "projectId">,
): Promise<{ deleted: true }> {
  const deleted = await StrategyRepository.deleteGroup(
    context.projectId,
    input.groupId,
  );
  if (!deleted) {
    throw new AppError("NOT_FOUND", "Grupo estratégico não encontrado.");
  }
  return { deleted: true };
}

async function moveKeyword(
  context: StrategyProjectScopeContext,
  input: Omit<MoveStrategyKeywordInput, "projectId">,
): Promise<{ moved: true }> {
  await assertKeywordsBelongToProject(context.projectId, [input.savedKeywordId]);

  if (input.targetGroupId) {
    const targetGroup = await StrategyRepository.getGroupById(
      context.projectId,
      input.targetGroupId,
    );
    if (!targetGroup) {
      throw new AppError(
        "NOT_FOUND",
        "Grupo de destino não encontrado neste projeto.",
      );
    }
  }

  await StrategyRepository.moveKeyword({
    projectId: context.projectId,
    savedKeywordId: input.savedKeywordId,
    targetGroupId: input.targetGroupId,
  });
  return { moved: true };
}

export const StrategyService = {
  getPlan,
  saveGroup,
  applySuggestions,
  deleteGroup,
  moveKeyword,
} as const;
