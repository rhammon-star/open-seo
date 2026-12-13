import { createServerFn } from "@tanstack/react-start";
import { SearchOverviewService } from "@/server/features/searchOverview/services/SearchOverviewService";
import { requireProjectContext } from "@/serverFunctions/middleware";
import { searchOverviewInputSchema } from "@/types/schemas/searchOverview";

/**
 * Dashboard overview from data already collected (AI answers, rank snapshots,
 * backlink snapshots) plus free Search Console and Analytics reads. Never
 * triggers paid provider calls.
 */
export const getSearchOverview = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(searchOverviewInputSchema)
  .handler(async ({ data, context }) => {
    return SearchOverviewService.getOverview({
      projectId: context.projectId,
      filters: {
        startDate: data.startDate,
        endDate: data.endDate,
        engine: data.engine,
        device: data.device,
        locationCode: data.locationCode,
      },
    });
  });
