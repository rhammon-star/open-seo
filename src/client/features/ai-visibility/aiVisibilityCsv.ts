import { buildCsv, type CsvValue } from "@/client/lib/csv";
import type { AiShare, AiShareGroup } from "@/shared/ai-visibility";
import type { AiCitationOpportunities } from "@/types/schemas/ai-visibility";
import { aiEngineLabelPt } from "./shared";

const GROUP_BY_LABEL: Record<AiShare["groupBy"], string> = {
  engine: "Mecanismo",
  topic: "Tema",
  market: "Mercado",
};

function shareGroupLabel(group: AiShareGroup) {
  return group.engine ? aiEngineLabelPt(group.engine) : group.label;
}

/** Formula-safe CSV of the share table on screen: one row per brand and group. */
export function buildAiShareCsv(share: AiShare): string {
  const headers = [
    "Agrupamento",
    "Grupo",
    "Marca",
    "Sua marca",
    "Respostas concluídas (respostas)",
    "Menções (respostas)",
    "Presença (%)",
    "Participação em menções (%)",
    "Citações (respostas)",
    "Taxa de citação (%)",
    "Participação em citações (%)",
    "Sem resposta (respostas)",
    "Falhas excluídas (respostas)",
    "Início",
    "Fim",
  ];
  const groups: [string, AiShareGroup][] = [["Todos", share.total]];
  if (share.groups.length > 1)
    for (const group of share.groups)
      groups.push([GROUP_BY_LABEL[share.groupBy], group]);
  const rows: CsvValue[][] = groups.flatMap(([dimension, group]) =>
    group.brands.map((brand) => [
      dimension,
      dimension === "Todos" ? "Todos" : shareGroupLabel(group),
      brand.name,
      brand.own ? "Sim" : "Não",
      group.answers,
      brand.mentions,
      brand.presenceRate,
      brand.mentionShare,
      brand.citations,
      brand.citationRate,
      brand.citationShare,
      group.noAnswer,
      group.failed,
      share.start,
      share.end,
    ]),
  );
  return buildCsv(headers, rows);
}

/** Formula-safe CSV of the opportunities on screen: one row per cited page. */
export function buildAiOpportunitiesCsv(data: AiCitationOpportunities): string {
  const headers = [
    "Prompt",
    "Tema",
    "Mecanismos",
    "Respostas que citam concorrente (respostas)",
    "Respostas concluídas (respostas)",
    "Marca citada",
    "Página citada",
    "Título",
    "Citações da página (respostas)",
    "Ação sugerida",
    "Página a atualizar",
    "Já é pauta",
    "Início",
    "Fim",
  ];
  const rows: CsvValue[][] = data.rows.flatMap((row) =>
    row.sources.map((source) => [
      row.promptText,
      row.topic,
      row.engines.map(aiEngineLabelPt).join(", "),
      row.answers,
      row.answered,
      source.brand,
      source.url,
      source.title,
      source.answers,
      row.action === "update" ? "Atualizar página" : "Criar conteúdo",
      row.targetUrl,
      row.plannedTopic ? "Sim" : "Não",
      data.start,
      data.end,
    ]),
  );
  return buildCsv(headers, rows);
}
