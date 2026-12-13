import { z } from "zod";
import { GSC_DEVICES } from "@/types/schemas/search-performance";

/** Subconjunto de GSC_DATE_RANGES; a compatibilidade é checada no resolveDateRange. */
export const SEO_HISTORY_RANGES = [
  "last_28_days",
  "last_3_months",
  "last_6_months",
  "last_12_months",
  "last_16_months",
] as const;

export const seoHistoryInputSchema = z.object({
  projectId: z.string().min(1),
  /** URL exata da página (opcional). */
  url: z.string().trim().min(1).max(4096).optional(),
  /** Termo (consulta) exato (opcional). */
  term: z.string().trim().min(1).max(500).optional(),
  dateRange: z.enum(SEO_HISTORY_RANGES).default("last_3_months"),
  device: z.enum(GSC_DEVICES).optional(),
  // ISO-3166-1 alpha-3, o código que o GSC usa.
  country: z
    .string()
    .length(3)
    .transform((value) => value.toLowerCase())
    .optional(),
});

export type SeoHistoryInput = z.infer<typeof seoHistoryInputSchema>;
