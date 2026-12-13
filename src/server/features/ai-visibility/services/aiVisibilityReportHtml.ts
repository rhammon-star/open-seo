import type { AiShare } from "@/shared/ai-visibility";
import type { AiCitationOpportunities } from "@/types/schemas/ai-visibility";

// Rows per table: keeps every report far below the stored-HTML cap.
const MAX_BRANDS = 20;
const MAX_GROUPS = 12;
const MAX_OPPORTUNITIES = 30;

const escape = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const pct = (value: number | null) =>
  value === null ? "—" : `${value.toFixed(1).replace(".", ",")}%`;

function table(headers: string[], rows: string[][]) {
  const head = headers.map((h) => `<th>${escape(h)}</th>`).join("");
  const body = rows
    .map((cells) => `<tr>${cells.map((c) => `<td>${c}</td>`).join("")}</tr>`)
    .join("");
  return `<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

/** A self-contained HTML document from stored answers only. */
export function renderAiVisibilityReport(input: {
  title: string;
  generatedAt: string;
  share: AiShare;
  opportunities: AiCitationOpportunities;
}) {
  const { share, opportunities } = input;
  const total = share.total;
  const brands = table(
    ["Marca", "Menções", "Presença", "Participação", "Citações"],
    total.brands
      .slice(0, MAX_BRANDS)
      .map((b) => [
        escape(b.own ? `${b.name} (você)` : b.name),
        `${b.mentions}/${total.answers}`,
        pct(b.presenceRate),
        pct(b.mentionShare),
        `${b.citations}/${total.answers}`,
      ]),
  );
  const engines = table(
    ["Mecanismo", "Respostas", "Falhas", "Presença da sua marca"],
    share.groups.slice(0, MAX_GROUPS).map((g) => {
      const own = g.brands.find((b) => b.own);
      return [
        escape(g.label),
        String(g.answers),
        String(g.failed),
        pct(own?.presenceRate ?? null),
      ];
    }),
  );
  const gaps = table(
    ["Prompt", "Tema", "Concorrente citado", "Respostas", "Sugestão"],
    opportunities.rows
      .slice(0, MAX_OPPORTUNITIES)
      .map((row) => [
        escape(row.promptText),
        escape(row.topic),
        escape(
          row.sources[0]
            ? `${row.sources[0].brand} · ${row.sources[0].url}`
            : "—",
        ),
        `${row.answers}/${row.answered}`,
        row.targetUrl ? `Atualizar ${escape(row.targetUrl)}` : "Criar conteúdo",
      ]),
  );
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><title>${escape(input.title)}</title>
<style>body{font-family:system-ui,sans-serif;margin:2rem;color:#111}table{border-collapse:collapse;width:100%;margin:1rem 0}th,td{border:1px solid #ddd;padding:.4rem;text-align:left;font-size:.85rem}th{background:#f4f4f5}p.note{color:#555;font-size:.85rem}</style>
</head><body>
<h1>${escape(input.title)}</h1>
<p class="note">Gerado em ${escape(input.generatedAt)} a partir de respostas já salvas (${escape(share.start.slice(0, 10))} a ${escape(share.end.slice(0, 10))}), sem nova consulta aos mecanismos. ${total.answers} respostas concluídas, ${total.noAnswer} sem resposta e ${total.failed} falhas excluídas das taxas. Participação compara só as marcas monitoradas; não é participação de mercado.</p>
<h2>Participação das marcas</h2>${brands}
<h2>Por mecanismo</h2>${engines}
<h2>Oportunidades de citação</h2>
<p class="note">${opportunities.rows.length} prompts citam concorrentes e nenhuma página sua.</p>${gaps}
</body></html>`;
}
