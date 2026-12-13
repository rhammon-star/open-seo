import { createServerFn } from "@tanstack/react-start";
import { StrategyService } from "@/server/features/strategy/services/StrategyService";
import { requireProjectContext } from "@/serverFunctions/middleware";
import {
  applyStrategySuggestionsInputSchema,
  deleteStrategyGroupInputSchema,
  getStrategyPlanInputSchema,
  moveStrategyKeywordInputSchema,
  saveStrategyGroupInputSchema,
} from "@/types/schemas/strategy";

function toScopeContext(context: {
  organizationId: string;
  projectId: string;
  project: {
    name?: string | null;
    domain: string | null;
    locationCode: number;
    languageCode: string;
  };
}) {
  return {
    organizationId: context.organizationId,
    projectId: context.projectId,
    project: {
      name: context.project.name ?? null,
      domain: context.project.domain,
      locationCode: context.project.locationCode,
      languageCode: context.project.languageCode,
    },
  };
}

export const getStrategyPlan = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(getStrategyPlanInputSchema)
  .handler(async ({ data, context }) =>
    StrategyService.getPlan(toScopeContext(context), {
      tagIds: data.tagIds,
    }),
  );

export const saveStrategyGroup = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(saveStrategyGroupInputSchema)
  .handler(async ({ data, context }) =>
    StrategyService.saveGroup(toScopeContext(context), {
      groupId: data.groupId,
      name: data.name,
      intent: data.intent,
      pageType: data.pageType,
      targetType: data.targetType,
      targetUrl: data.targetUrl,
      status: data.status,
      notes: data.notes,
      keywordIds: data.keywordIds,
      primaryKeywordId: data.primaryKeywordId,
      groupingBasis: data.groupingBasis,
      serpOverlapScore: data.serpOverlapScore,
    }),
  );

export const applyStrategySuggestions = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(applyStrategySuggestionsInputSchema)
  .handler(async ({ data, context }) =>
    StrategyService.applySuggestions(toScopeContext(context), {
      groups: data.groups,
    }),
  );

export const deleteStrategyGroup = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(deleteStrategyGroupInputSchema)
  .handler(async ({ data, context }) =>
    StrategyService.deleteGroup(toScopeContext(context), {
      groupId: data.groupId,
    }),
  );

export const moveStrategyKeyword = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(moveStrategyKeywordInputSchema)
  .handler(async ({ data, context }) =>
    StrategyService.moveKeyword(toScopeContext(context), {
      savedKeywordId: data.savedKeywordId,
      targetGroupId: data.targetGroupId,
    }),
  );
