import { AppError } from "@/server/lib/errors";
import { InternalLinksRepository } from "@/server/features/internalLinks/repositories/InternalLinksRepository";
import { buildInternalLinkSuggestions } from "@/server/features/internalLinks/services/internalLinksModel";
import type {
  InternalLinksAnalysis,
  InternalLinksInput,
} from "@/types/schemas/internalLinks";

const MAX_TERMS = 20;

/** Reads stored audit data only: no crawl, no paid call, no site edit. */
async function recommend(
  data: InternalLinksInput,
): Promise<InternalLinksAnalysis> {
  const graph = await InternalLinksRepository.getAuditGraph(data);
  if (!graph) throw new AppError("NOT_FOUND", "Auditoria não encontrada");

  const terms = [
    ...new Set(
      data.terms.length > 0
        ? data.terms
        : await InternalLinksRepository.getSavedKeywordTerms(
            data.projectId,
            MAX_TERMS,
          ),
    ),
  ];

  const notes: string[] = [];
  if (terms.length === 0) {
    notes.push(
      "Nenhum termo informado e nenhuma palavra-chave salva no projeto.",
    );
  }
  if (graph.links.length === 0) {
    notes.push(
      "Esta auditoria não tem links internos gravados (auditorias anteriores a este recurso não guardavam o grafo); rode uma nova auditoria para excluir links já existentes.",
    );
  }
  notes.push(
    "Relevância calculada só por title, meta description e URL; o texto do corpo não é armazenado. Links acima de 500 por página não são considerados.",
  );

  const { suggestions, unmatchedTerms } = buildInternalLinkSuggestions({
    terms,
    pages: graph.pages,
    links: graph.links,
  });
  return { terms, suggestions, unmatchedTerms, notes };
}

export const InternalLinksService = { recommend };
