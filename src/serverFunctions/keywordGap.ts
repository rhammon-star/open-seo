import { createServerFn } from "@tanstack/react-start";
import { KeywordGapService } from "@/server/features/keywordGap/services/KeywordGapService";
import { requireProjectContext } from "@/serverFunctions/middleware";
import { keywordGapInputSchema } from "@/types/schemas/keywordGap";

/**
 * Authenticated, project-scoped keyword gap analysis across the project domain
 * and at least two rivals for the same market, language, and device.
 */
export const getKeywordGapReport = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(keywordGapInputSchema)
  .handler(async ({ data, context }) => {
    return KeywordGapService.getGapReport({
      context: {
        userId: context.userId,
        userEmail: context.userEmail,
        organizationId: context.organizationId,
        projectId: context.projectId,
        project: {
          domain: context.project.domain,
          locationCode: context.project.locationCode,
          languageCode: context.project.languageCode,
        },
      },
      targetDomain: data.targetDomain,
      competitorDomains: data.competitorDomains,
      locationCode: data.locationCode,
      languageCode: data.languageCode,
      device: data.device,
      gapFilter: data.gapFilter,
      minWeakDelta: data.minWeakDelta,
      queryFilter: data.queryFilter,
      allowDataforseoFetch: data.allowDataforseoFetch,
      limit: data.limit,
    });
  });
