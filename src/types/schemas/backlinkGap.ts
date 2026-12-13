import { z } from "zod";
import { backlinksLookupSchema } from "@/types/schemas/backlinks";

export const BACKLINK_GAP_MIN_RIVALS = 2;
export const BACKLINK_GAP_MAX_RIVALS = 5;

/** Consulta explícita: uma chamada paga ao DataForSEO por site (cache de 6h). */
export const backlinkGapInputSchema = z.object({
  projectId: z.string().min(1),
  own: backlinksLookupSchema,
  rivals: z
    .array(backlinksLookupSchema)
    .min(BACKLINK_GAP_MIN_RIVALS)
    .max(BACKLINK_GAP_MAX_RIVALS),
});

export type BacklinkGapInput = z.infer<typeof backlinkGapInputSchema>;
