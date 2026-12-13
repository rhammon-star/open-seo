import type {
  WritingAudience,
  WritingBrief,
  WritingSuggestion,
} from "@/types/schemas/writing";

/** Palavras médias por frase aceitáveis para cada audiência. */
const MAX_WORDS_PER_SENTENCE: Record<WritingAudience, number> = {
  geral: 20,
  profissional: 25,
  tecnico: 30,
};

function normalize(text: string): string {
  return text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

function words(text: string): string[] {
  return normalize(text).match(/[a-z0-9]+/g) ?? [];
}

/** Separa o rascunho (Markdown simples) em título H1, seções H2/H3 e corpo. */
function parseDraft(draft: string) {
  const lines = draft.split(/\r?\n/);
  const title = lines
    .find((l) => /^#\s+/.test(l))
    ?.replace(/^#\s+/, "")
    .trim();
  const headings = lines
    .filter((l) => /^#{2,3}\s+/.test(l))
    .map((l) => l.replace(/^#{2,3}\s+/, "").trim());
  const body = lines.filter((l) => !/^#{1,6}\s+/.test(l)).join("\n");
  return { title: title ?? "", headings, body };
}

function containsTerm(text: string, term: string): boolean {
  const termWords = words(term);
  if (termWords.length === 0) return false;
  return ` ${words(text).join(" ")} `.includes(` ${termWords.join(" ")} `);
}

/**
 * Avalia o rascunho contra o briefing: título, seções, cobertura da estrutura
 * planejada e legibilidade em português. Puro e local: roda a cada revisão do
 * texto, sem chamadas externas.
 */
export function analyzeDraft(brief: WritingBrief): WritingSuggestion[] {
  const { title, headings, body } = parseDraft(brief.draft);
  const term = brief.term.trim();
  const out: WritingSuggestion[] = [];
  const add = (s: WritingSuggestion) => out.push(s);

  // Título
  if (!title) {
    add({
      id: "titulo-ausente",
      area: "titulo",
      status: "atencao",
      message: "Adicione um título na primeira linha com `# `.",
      explanation:
        "O título (H1) diz ao Google e ao leitor do que trata a página; sem ele o tema fica implícito.",
    });
  } else {
    const len = title.length;
    add(
      len < 30 || len > 65
        ? {
            id: "titulo-tamanho",
            area: "titulo",
            status: "atencao",
            message: `O título tem ${len} caracteres; mire entre 30 e 65.`,
            explanation:
              "Títulos curtos demais desperdiçam espaço no resultado de busca; longos demais são cortados.",
          }
        : {
            id: "titulo-tamanho",
            area: "titulo",
            status: "ok",
            message: `Título com ${len} caracteres, dentro da faixa.`,
            explanation:
              "Cabe inteiro no resultado de busca na maioria das telas.",
          },
    );
    if (term) {
      const has = containsTerm(title, term);
      add({
        id: "titulo-termo",
        area: "titulo",
        status: has ? "ok" : "atencao",
        message: has
          ? `O título contém o termo “${term}”.`
          : `Inclua o termo “${term}” no título.`,
        explanation:
          "O termo no título reforça a relevância para a busca e aparece em destaque no resultado.",
      });
    }
  }

  // Seções
  add(
    headings.length < 2
      ? {
          id: "secoes-poucas",
          area: "secoes",
          status: "atencao",
          message: "Divida o texto em pelo menos duas seções com `## `.",
          explanation:
            "Subtítulos ajudam a leitura em diagonal e permitem que o Google entenda os subtemas.",
        }
      : {
          id: "secoes-poucas",
          area: "secoes",
          status: "ok",
          message: `${headings.length} seções encontradas.`,
          explanation: "O texto está organizado em blocos escaneáveis.",
        },
  );
  if (term && headings.length > 0) {
    const has = headings.some((h) => containsTerm(h, term));
    add({
      id: "secoes-termo",
      area: "secoes",
      status: has ? "ok" : "atencao",
      message: has
        ? "Ao menos uma seção usa o termo principal."
        : `Use o termo “${term}” (ou variação) em ao menos um subtítulo.`,
      explanation:
        "Subtítulos com o termo sinalizam que a página cobre o assunto em profundidade.",
    });
  }

  // Cobertura da estrutura planejada
  const planned = brief.outline
    .split(/\r?\n/)
    .map((l) => l.replace(/^[-*#\d.\s]+/, "").trim())
    .filter(Boolean);
  for (const item of planned) {
    const itemWords = words(item).filter((w) => w.length > 3);
    const draftWords = new Set(words(brief.draft));
    const covered =
      itemWords.length === 0 ||
      itemWords.filter((w) => draftWords.has(w)).length / itemWords.length >=
        0.6;
    add({
      id: `cobertura-${normalize(item)}`,
      area: "cobertura",
      status: covered ? "ok" : "atencao",
      message: covered
        ? `Tópico coberto: “${item}”.`
        : `Tópico da estrutura ainda não coberto: “${item}”.`,
      explanation:
        "Cobrir os tópicos planejados no briefing responde às dúvidas que a busca espera ver na página.",
    });
  }
  if (term) {
    const bodyWords = words(body);
    const count = normalize(body).split(words(term).join(" ")).length - 1;
    add({
      id: "cobertura-termo",
      area: "cobertura",
      status: count === 0 && bodyWords.length > 0 ? "atencao" : "ok",
      message:
        count === 0
          ? `O termo “${term}” não aparece no corpo do texto.`
          : `O termo aparece ${count} vez(es) no corpo.`,
      explanation:
        "Usar o termo de forma natural no corpo confirma o tema; não é preciso repetir à exaustão.",
    });
  }

  // Legibilidade
  const sentences = body
    .split(/[.!?]+(?:\s|$)/)
    .map((s) => s.trim())
    .filter((s) => words(s).length > 0);
  const totalWords = words(body).length;
  if (totalWords > 0) {
    const avg = Math.round(totalWords / Math.max(sentences.length, 1));
    const max = MAX_WORDS_PER_SENTENCE[brief.audience];
    add({
      id: "legibilidade-frases",
      area: "legibilidade",
      status: avg > max ? "atencao" : "ok",
      message:
        avg > max
          ? `Frases com média de ${avg} palavras; encurte para até ${max}.`
          : `Frases com média de ${avg} palavras, adequada à audiência.`,
      explanation:
        "Frases longas cansam o leitor em português, sobretudo no celular. O limite varia com a audiência escolhida.",
    });
    const longParagraphs = body
      .split(/\n\s*\n/)
      .filter((p) => words(p).length > 120).length;
    add({
      id: "legibilidade-paragrafos",
      area: "legibilidade",
      status: longParagraphs > 0 ? "atencao" : "ok",
      message:
        longParagraphs > 0
          ? `${longParagraphs} parágrafo(s) com mais de 120 palavras; quebre em blocos menores.`
          : "Parágrafos com tamanho confortável.",
      explanation:
        "Parágrafos curtos facilitam a leitura na tela e reduzem o abandono.",
    });
    add({
      id: "legibilidade-extensao",
      area: "legibilidade",
      status: totalWords < 300 ? "atencao" : "ok",
      message:
        totalWords < 300
          ? `O texto tem ${totalWords} palavras; páginas que ranqueiam costumam ter mais de 300.`
          : `${totalWords} palavras no corpo.`,
      explanation:
        "Textos muito curtos raramente cobrem o assunto o bastante para competir na busca.",
    });
  }

  return out;
}

/** Briefing em Markdown, para copiar ou exportar junto do rascunho. */
export function draftToMarkdown(brief: WritingBrief): string {
  const meta = [
    brief.term && `Termo: ${brief.term}`,
    `Audiência: ${brief.audience}`,
    brief.url && `URL: ${brief.url}`,
  ].filter(Boolean);
  return `<!--\n${meta.join("\n")}\n-->\n\n${brief.draft.trim()}\n`;
}
