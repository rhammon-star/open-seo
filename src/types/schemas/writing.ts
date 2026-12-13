import { z } from "zod";

export const WRITING_AUDIENCES = ["geral", "profissional", "tecnico"] as const;
export type WritingAudience = (typeof WRITING_AUDIENCES)[number];

/** Briefing de pauta aberto no assistente de escrita. Validado ao carregar do
 *  armazenamento local e da URL, que são entradas não confiáveis. */
export const writingBriefSchema = z.object({
  term: z.string().trim().max(200).default(""),
  audience: z.enum(WRITING_AUDIENCES).default("geral"),
  url: z.union([z.literal(""), z.url().max(2048)]).default(""),
  outline: z.string().max(5000).default(""),
  draft: z.string().max(100_000).default(""),
});

export type WritingBrief = z.infer<typeof writingBriefSchema>;

export type WritingSuggestionArea =
  | "titulo"
  | "secoes"
  | "cobertura"
  | "legibilidade";

export type WritingSuggestion = {
  id: string;
  area: WritingSuggestionArea;
  status: "ok" | "atencao";
  message: string;
  /** Por que a sugestão importa para SEO ou para o leitor. */
  explanation: string;
};
