import { createServerFn } from "@tanstack/react-start";
import { CannibalizationService } from "@/server/features/cannibalization/services/CannibalizationService";
import { requireProjectContext } from "@/serverFunctions/middleware";
import { cannibalizationReportInputSchema } from "@/types/schemas/cannibalization";

/**
 * Authenticated, project-scoped cannibalization & URL-conflict analysis
 * combining the last 90 days of GSC query x page x device metrics with
 * rank-tracking URL history and positions per market and device.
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
      queryFilter: data.queryFilter,
      classification: data.classification,
      limit: data.limit,
    });
  });
