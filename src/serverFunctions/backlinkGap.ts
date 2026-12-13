import { createServerFn } from "@tanstack/react-start";
import { BacklinkGapService } from "@/server/features/backlinkGap/services/BacklinkGapService";
import { requireProjectContext } from "@/serverFunctions/middleware";
import { backlinkGapInputSchema } from "@/types/schemas/backlinkGap";

export const getBacklinkGap = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(backlinkGapInputSchema)
  .handler(({ data, context }) =>
    BacklinkGapService.analyze({ own: data.own, rivals: data.rivals }, context),
  );
