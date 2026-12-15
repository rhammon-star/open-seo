import { createServerFn } from "@tanstack/react-start";
import { ActionPlanService } from "@/server/features/actionPlan/actionPlanService";
import { requireProjectContext } from "@/serverFunctions/middleware";
import {
  actionPlanListInputSchema,
  actionPlanRefreshInputSchema,
  actionPlanSetStatusInputSchema,
} from "@/types/schemas/actionPlan";

/**
 * Rebuilds the project's action plan from data already collected (weekly
 * actions, Search Console + GA4, cannibalization, latest audit). No paid calls.
 */
export const refreshActionPlan = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(actionPlanRefreshInputSchema)
  .handler(({ context }) =>
    ActionPlanService.refreshActionPlan({
      projectId: context.projectId,
      domain: context.project.domain,
      locationCode: context.project.locationCode,
      languageCode: context.project.languageCode,
    }),
  );

/** Lists the plan by priority with counts per kind and status. */
export const listActionPlan = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(actionPlanListInputSchema)
  .handler(({ data, context }) =>
    ActionPlanService.listActionPlan({ ...data, projectId: context.projectId }),
  );

/** Changes the status of the given items, optionally recording the queue task. */
export const setActionPlanItemStatus = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(actionPlanSetStatusInputSchema)
  .handler(({ data, context }) =>
    ActionPlanService.setActionPlanItemStatus({
      ...data,
      projectId: context.projectId,
    }),
  );
