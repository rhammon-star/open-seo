import { createServerFn } from "@tanstack/react-start";
import { PersonalDifficultyService } from "@/server/features/personalDifficulty/services/PersonalDifficultyService";
import { requireProjectContext } from "@/serverFunctions/middleware";
import {
  personalDifficultyCompareInputSchema,
  personalDifficultyInputSchema,
} from "@/types/schemas/personalDifficulty";

/**
 * Computes a domain-specific organic difficulty estimate (0-100) using only
 * free first-party signals (GSC, rank tracking, completed audits, local
 * backlink snapshots) and cached SERP/domain snapshots without triggering paid calls.
 */
export const getPersonalDifficulty = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(personalDifficultyInputSchema)
  .handler(async ({ data, context }) => {
    return PersonalDifficultyService.estimateForKeyword({
      context: {
        organizationId: context.organizationId,
        projectId: context.projectId,
        project: {
          domain: context.project.domain,
          locationCode: context.project.locationCode,
          languageCode: context.project.languageCode,
        },
      },
      keyword: data.keyword,
      targetDomain: data.targetDomain,
      locationCode: data.locationCode,
      languageCode: data.languageCode,
      locationName: data.locationName,
      generalKd: data.generalKd,
      serpItems: data.serpItems,
    });
  });

/**
 * Compares personalized organic difficulty across two domains for the same
 * keyword while preserving general KD.
 */
export const comparePersonalDifficulty = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(personalDifficultyCompareInputSchema)
  .handler(async ({ data, context }) => {
    return PersonalDifficultyService.compareDomainsForKeyword({
      context: {
        organizationId: context.organizationId,
        projectId: context.projectId,
        project: {
          domain: context.project.domain,
          locationCode: context.project.locationCode,
          languageCode: context.project.languageCode,
        },
      },
      keyword: data.keyword,
      primaryDomain: data.primaryDomain,
      comparisonDomain: data.comparisonDomain,
      locationCode: data.locationCode,
      languageCode: data.languageCode,
      locationName: data.locationName,
      generalKd: data.generalKd,
      serpItems: data.serpItems,
    });
  });
