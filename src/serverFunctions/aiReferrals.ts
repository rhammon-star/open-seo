import { createServerFn } from "@tanstack/react-start";
import { AiReferralsService } from "@/server/features/aiReferrals/AiReferralsService";
import { AppError } from "@/server/lib/errors";
import { Ga4ReportError } from "@/server/lib/ga4Errors";
import { requireProjectContext } from "@/serverFunctions/middleware";
import { aiReferralsInputSchema } from "@/types/schemas/aiReferrals";

const NOT_CONNECTED_CODES = [
  "ga4_not_connected",
  "ga4_reconnect_required",
  "ga4_property_inaccessible",
];

/** AI-assistant traffic from GA4 plus e-commerce measurement health. */
export const getAiReferrals = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(aiReferralsInputSchema)
  .handler(async ({ data, context }) => {
    try {
      const report = await AiReferralsService.getAiReferrals({
        ...data,
        projectId: context.projectId,
      });
      return { connected: true as const, report };
    } catch (error) {
      if (error instanceof Ga4ReportError) {
        if (NOT_CONNECTED_CODES.includes(error.code)) {
          return { connected: false as const };
        }
        if (error.code === "ga4_quota_exhausted") {
          throw new AppError("RATE_LIMITED");
        }
      }
      throw error;
    }
  });
