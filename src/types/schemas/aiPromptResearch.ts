import { z } from "zod";

// A researched keyword can become a tracker topic, whose names allow 100.
const aiKeywordSchema = z.string().trim().min(1).max(100);
export const aiPromptResearchMarketSchema = z.enum(["us", "br"]);
export const researchAiPromptsSchema = z.object({
  projectId: z.string().uuid(),
  market: aiPromptResearchMarketSchema
    .default("us")
    .describe(
      "us (default): ChatGPT question data in US English (location 2840, en). br: Brazil in Portuguese (location 2076, pt) from Google AI data because ChatGPT does not cover Brazil, falling back to observed Brazilian Search Console queries or derived Portuguese suggestions with explicit origin when native coverage is absent (never falls back to English).",
    ),
  keyword: aiKeywordSchema.describe(
    "A short head term such as a tracker topic name. Exact multi-word phrases return few prompts.",
  ),
});
export type ResearchAiPromptsInput = z.input<typeof researchAiPromptsSchema>;
