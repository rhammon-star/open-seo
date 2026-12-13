import { createServerFn } from "@tanstack/react-start";
import { OnPageService } from "@/server/features/onPage/services/OnPageService";
import { requireProjectContext } from "@/serverFunctions/middleware";
import { onPageInputSchema } from "@/types/schemas/onPage";

/**
 * Compares an audited page with the cached top-10 SERP for a term, using only
 * stored audit data and cached snapshots (no paid calls, no competitor fetch).
 */
export const analyzeOnPage = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(onPageInputSchema)
  .handler(async ({ data, context }) =>
    OnPageService.analyzePage({
      organizationId: context.organizationId,
      project: {
        locationCode: context.project.locationCode,
        languageCode: context.project.languageCode,
      },
      data,
    }),
  );
