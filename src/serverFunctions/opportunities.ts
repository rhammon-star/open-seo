import { createServerFn } from "@tanstack/react-start";
import { OpportunitiesService } from "@/server/features/opportunities/services/OpportunitiesService";
import { requireProjectContext } from "@/serverFunctions/middleware";
import { RecommendationBatchService } from "@/server/features/opportunities/services/recommendationBatches";
import { SeoGeoService } from "@/server/features/opportunities/services/seoGeoComparison";
import {
  opportunitiesInputSchema,
  recommendationBatchInputSchema,
  recommendationStatusInputSchema,
  seoGeoInputSchema,
} from "@/types/schemas/opportunities";

/**
 * Prioritizes project opportunities (create, improve, consolidate) by merging
 * local cannibalization, keyword gap cache, personal difficulty, and audit
 * signals without triggering paid DataForSEO calls.
 */
export const getProjectOpportunities = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(opportunitiesInputSchema)
  .handler(({ data, context }) =>
    OpportunitiesService.getOpportunities({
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
      limit: data.limit,
      sortBy: data.sortBy,
      startDate: data.startDate,
      endDate: data.endDate,
    }),
  );

/**
 * Search Console clicks and positions next to AI mentions and citations for
 * the prioritized opportunities, over the same dates. Reads GSC (free) and
 * stored AI answers only.
 */
export const getSeoGeoComparison = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(seoGeoInputSchema)
  .handler(({ data, context }) =>
    SeoGeoService.getSeoGeoComparison({
      context: opportunityContext(context),
      days: data.days,
    }),
  );

function opportunityContext(context: {
  userId: string;
  userEmail: string;
  organizationId: string;
  projectId: string;
  project: {
    domain: string | null;
    locationCode: number;
    languageCode: string;
  };
}) {
  return {
    userId: context.userId,
    userEmail: context.userEmail,
    organizationId: context.organizationId,
    projectId: context.projectId,
    project: {
      domain: context.project.domain,
      locationCode: context.project.locationCode,
      languageCode: context.project.languageCode,
    },
  };
}

/**
 * The month's evidence-backed recommendations in resumable batches, deduped by
 * month, URL, term and action. Reads only: no paid provider calls.
 */
export const getRecommendationBatch = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(recommendationBatchInputSchema)
  .handler(({ data, context }) =>
    RecommendationBatchService.getRecommendationBatch({
      context: opportunityContext(context),
      days: data.days,
      cursor: data.cursor,
      batchSize: data.batchSize,
      regenerate: data.regenerate,
    }),
  );

/** Marks a stored recommendation done, dismissed or open again. */
export const setRecommendationStatus = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(recommendationStatusInputSchema)
  .handler(({ data, context }) =>
    RecommendationBatchService.setRecommendationStatus({
      projectId: context.projectId,
      key: data.key,
      status: data.status,
    }),
  );
