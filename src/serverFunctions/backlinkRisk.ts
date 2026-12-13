import { createServerFn } from "@tanstack/react-start";
import { BacklinkRiskService } from "@/server/features/backlinkRisk/services/BacklinkRiskService";
import { requireProjectContext } from "@/serverFunctions/middleware";
import { backlinkRiskInputSchema } from "@/types/schemas/backlinkRisk";

export const getBacklinkRisk = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(backlinkRiskInputSchema)
  .handler(({ data, context }) =>
    BacklinkRiskService.analyze(
      { target: data.target, scope: data.scope },
      context,
    ),
  );
