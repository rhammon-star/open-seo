import { createServerFn } from "@tanstack/react-start";
import { RankingDigestService } from "@/server/features/rankingDigest/services/RankingDigestService";
import { requireProjectContext } from "@/serverFunctions/middleware";
import { rankingMovementsInputSchema } from "@/types/schemas/rankingDigest";

/** Rises and drops of tracked pages between two comparable complete runs. */
export const getRankingMovements = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(rankingMovementsInputSchema)
  .handler(async ({ data, context }) =>
    RankingDigestService.getMovements(context.projectId, data),
  );
