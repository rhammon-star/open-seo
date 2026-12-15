import { createServerFn } from "@tanstack/react-start";
import { ContentDecayService } from "@/server/features/contentDecay/contentDecayService";
import { requireProjectContext } from "@/serverFunctions/middleware";
import { contentDecayInputSchema } from "@/types/schemas/contentDecay";

/** Pages losing clicks for weeks, from Search Console (free, read-only). */
export const getContentDecay = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(contentDecayInputSchema)
  .handler(({ context }) =>
    ContentDecayService.getDecayingPages({ projectId: context.projectId }),
  );
