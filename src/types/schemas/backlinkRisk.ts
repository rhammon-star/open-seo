import { z } from "zod";
import { backlinksLookupSchema } from "@/types/schemas/backlinks";

/** Consulta explícita de risco: faz chamadas ao DataForSEO (cache de 6h). */
export const backlinkRiskInputSchema = backlinksLookupSchema.extend({
  projectId: z.string().min(1),
});

export type BacklinkRiskInput = z.infer<typeof backlinkRiskInputSchema>;
