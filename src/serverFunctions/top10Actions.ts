import { createServerFn } from "@tanstack/react-start";
import { Top10ActionsService } from "@/server/features/top10Actions/top10ActionsService";
import { requireProjectContext } from "@/serverFunctions/middleware";
import { top10ActionsInputSchema } from "@/types/schemas/top10Actions";

/**
 * Weekly Top 10 and AI citation actions from data already collected. Reads
 * Search Console (free), Rank Tracker and saved AI answers; no paid calls.
 */
export const getTop10WeeklyActions = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(top10ActionsInputSchema)
  .handler(({ context }) =>
    Top10ActionsService.getWeeklyActions({ projectId: context.projectId }),
  );
