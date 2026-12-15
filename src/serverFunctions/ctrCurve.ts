import { createServerFn } from "@tanstack/react-start";
import { CtrCurveService } from "@/server/features/ctrCurve/ctrCurveService";
import { requireProjectContext } from "@/serverFunctions/middleware";
import { ctrCurveInputSchema } from "@/types/schemas/ctrCurve";

/**
 * Real CTR per position (28 days, Search Console, no brand queries) against a
 * reference or own curve, with pages earning less than expected.
 */
export const getCtrCurve = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(ctrCurveInputSchema)
  .handler(({ data, context }) =>
    CtrCurveService.getReport({
      projectId: context.projectId,
      projectName: context.project.name ?? null,
      domain: context.project.domain ?? null,
      curve: data.curve,
    }),
  );
