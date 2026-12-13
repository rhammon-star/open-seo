import { createServerFn } from "@tanstack/react-start";
import { InternalLinksService } from "@/server/features/internalLinks/services/InternalLinksService";
import { requireProjectContext } from "@/serverFunctions/middleware";
import { internalLinksInputSchema } from "@/types/schemas/internalLinks";

/** Suggests internal links (source, destination, anchor) from a stored audit. */
export const recommendInternalLinks = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(internalLinksInputSchema)
  .handler(async ({ data }) => InternalLinksService.recommend(data));
