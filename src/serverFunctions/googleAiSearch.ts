import { createServerFn } from "@tanstack/react-start";
import { GoogleAiSearchService } from "@/server/features/googleAiSearch/googleAiSearchService";
import { requireProjectContext } from "@/serverFunctions/middleware";
import { googleAiSearchInputSchema } from "@/types/schemas/googleAiSearch";

/** Google's generative AI traffic (AI Overviews / AI Mode) for the project's
 *  Search Console property. First-party GSC data, free. */
export const getGoogleAiSearchReport = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(googleAiSearchInputSchema)
  .handler(({ data, context }) =>
    GoogleAiSearchService.getReport({
      projectId: context.projectId,
      dateRange: data.dateRange,
    }),
  );
