import { createServerFn } from "@tanstack/react-start";
import { CannibalizationHistoryService } from "@/server/features/cannibalization/services/CannibalizationHistoryService";
import { CannibalizationService } from "@/server/features/cannibalization/services/CannibalizationService";
import { requireProjectContext } from "@/serverFunctions/middleware";
import {
  cannibalizationCaseDetailInputSchema,
  cannibalizationHistoryListInputSchema,
  cannibalizationReportInputSchema,
  cannibalizationReviewInputSchema,
} from "@/types/schemas/cannibalization";

/**
 * Authenticated, project-scoped cannibalization & URL-conflict analysis
 * combining GSC query x page x device metrics with rank-tracking URL history
 * and positions per market, device, and selected lookback period.
 */
export const getCannibalizationReport = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(cannibalizationReportInputSchema)
  .handler(async ({ data, context }) => {
    return CannibalizationService.getReport({
      projectId: context.projectId,
      projectMarket: {
        domain: context.project.domain,
        locationCode: context.project.locationCode,
        languageCode: context.project.languageCode,
      },
      configId: data.configId,
      device: data.device,
      dateRange: data.dateRange,
      queryFilter: data.queryFilter,
      urlFilter: data.urlFilter,
      classification: data.classification,
      severity: data.severity,
      ...(data.caseStatus ? { caseStatus: data.caseStatus } : {}),
      limit: data.limit,
    });
  });

/**
 * Lists persisted cannibalization cases, status counts, and period-over-period
 * evolution for the active project.
 */
export const getCannibalizationHistory = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(cannibalizationHistoryListInputSchema)
  .handler(async ({ data, context }) => {
    return CannibalizationHistoryService.getHistoryOverview({
      projectId: context.projectId,
      configId: data.configId,
      status: data.status,
      classification: data.classification,
      queryFilter: data.queryFilter,
      urlFilter: data.urlFilter,
      limit: data.limit,
    });
  });

/**
 * Loads full period-by-period evolution, observed URLs, and human/system
 * intervention history for a single project-scoped cannibalization case.
 */
export const getCannibalizationCaseDetail = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(cannibalizationCaseDetailInputSchema)
  .handler(async ({ data, context }) => {
    return CannibalizationHistoryService.getCaseDetail({
      projectId: context.projectId,
      caseId: data.caseId,
    });
  });

/**
 * Persists a human decision, primary URL, responsible owner, suggested action,
 * or intervention log entry on a cannibalization case without modifying the
 * monitored website.
 */
export const recordCannibalizationReview = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(cannibalizationReviewInputSchema)
  .handler(async ({ data, context }) => {
    return CannibalizationHistoryService.recordReview({
      projectId: context.projectId,
      caseId: data.caseId,
      reviewerUserId: context.userId,
      responsible: data.responsible,
      primaryUrl: data.primaryUrl,
      suggestedAction: data.suggestedAction,
      interventionType: data.interventionType,
      humanDecision: data.humanDecision,
      nextStatus: data.nextStatus,
      notes: data.notes,
      reviewedAt: data.reviewedAt,
    });
  });
