import { createServerFn } from "@tanstack/react-start";
import { CompetitorHistoryService } from "@/server/features/competitorHistory/CompetitorHistoryService";
import { requireProjectContext } from "@/serverFunctions/middleware";
import {
  captureCompetitorSeriesInputSchema,
  competitorSeriesChangesInputSchema,
  competitorSeriesOverviewInputSchema,
} from "@/types/schemas/competitorHistory";

/**
 * Snapshots a comparable competitor series for the project from already
 * obtained comparison data and compatible tracker history (no paid calls).
 */
export const captureCompetitorSeries = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(captureCompetitorSeriesInputSchema)
  .handler(async ({ data, context }) =>
    CompetitorHistoryService.capture({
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
      capturedDate: data.capturedDate,
      includeTrackerHistory: data.includeTrackerHistory,
      limit: data.limit,
    }),
  );

/** Available collection dates, rival domains, and keyword groups for the project. */
export const getCompetitorSeriesOverview = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(competitorSeriesOverviewInputSchema)
  .handler(async ({ data, context }) =>
    CompetitorHistoryService.getOverview({
      projectId: context.projectId,
      projectDefaults: {
        domain: context.project.domain,
        locationCode: context.project.locationCode,
        languageCode: context.project.languageCode,
      },
      locationCode: data.locationCode,
      languageCode: data.languageCode,
      device: data.device,
    }),
  );

/** Position and URL changes between two collection dates. */
export const getCompetitorSeriesChanges = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(competitorSeriesChangesInputSchema)
  .handler(async ({ data, context }) =>
    CompetitorHistoryService.getChanges({
      projectId: context.projectId,
      projectDefaults: {
        locationCode: context.project.locationCode,
        languageCode: context.project.languageCode,
      },
      fromDate: data.fromDate,
      toDate: data.toDate,
      locationCode: data.locationCode,
      languageCode: data.languageCode,
      device: data.device,
      domains: data.domains,
      tagId: data.tagId,
      limit: data.limit,
    }),
  );
