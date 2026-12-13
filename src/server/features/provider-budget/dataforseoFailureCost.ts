import { DataforseoChargedTaskError } from "@/server/lib/dataforseo/envelope";
import type { DataforseoApiResponse } from "@/server/lib/dataforseo/envelope";
import { AppError } from "@/server/lib/errors";

/**
 * What a failed DataForSEO call cost, for the self-hosted budget. A charged
 * task reports its cost; a typed API refusal (auth, 40203 daily cap, balance,
 * bad field) was not billed. Anything else (timeout, dropped connection,
 * upstream 5xx) is uncertain and keeps the full estimate.
 */
function dataforseoFailureCost(error: unknown): number | null {
  if (error instanceof DataforseoChargedTaskError) return error.billing.costUsd;
  if (
    error instanceof AppError &&
    error.code !== "UPSTREAM_UNAVAILABLE" &&
    error.code !== "INTERNAL_ERROR"
  ) {
    return 0;
  }
  return null;
}

/** How the self-hosted budget settles a DataForSEO call. */
export const dataforseoBudgetCost = {
  ofResult: (result: DataforseoApiResponse<unknown>) => result.billing.costUsd,
  ofFailure: dataforseoFailureCost,
};
