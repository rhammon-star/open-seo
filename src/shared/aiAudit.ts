import robotsParser from "robots-parser";

/**
 * Observable technical access checks for AI crawlers. Everything here is
 * derived from robots.txt and crawled page data; it never claims a page will
 * be cited by an AI engine, only whether the engine can reach and read it.
 */

const AI_AGENTS = [
  { agent: "GPTBot", owner: "OpenAI (treinamento)" },
  { agent: "OAI-SearchBot", owner: "OpenAI (busca do ChatGPT)" },
  { agent: "ChatGPT-User", owner: "OpenAI (acesso sob demanda)" },
  { agent: "ClaudeBot", owner: "Anthropic (treinamento)" },
  { agent: "Claude-SearchBot", owner: "Anthropic (busca)" },
  { agent: "PerplexityBot", owner: "Perplexity" },
  { agent: "Google-Extended", owner: "Google (Gemini)" },
  { agent: "Applebot-Extended", owner: "Apple Intelligence" },
  { agent: "CCBot", owner: "Common Crawl" },
] as const;

/**
 * - permitido: evidence shows access is open.
 * - bloqueio_intencional: an explicit rule targets this agent or page
 *   (named robots.txt group, noindex) — respect it, never work around it.
 * - falha: something likely unintended prevents access (error status,
 *   wildcard robots block, empty content).
 * - sem_evidencia: we could not observe enough to decide.
 */
export type AiAuditVerdict =
  | "permitido"
  | "bloqueio_intencional"
  | "falha"
  | "sem_evidencia";

type AiAuditFinding = {
  agent: string;
  url: string;
  check:
    | "robots"
    | "status"
    | "indexabilidade"
    | "canonical"
    | "conteudo"
    | "dados_estruturados";
  verdict: AiAuditVerdict;
  rule: string;
  recommendation: string;
};

export type RobotsFetch =
  | { kind: "ok"; text: string }
  | { kind: "missing" } // 4xx: RFC 9309 treats it as "allow all"
  | { kind: "error"; detail: string }; // 5xx, redirect or network failure

type AiAuditPage = {
  url: string;
  statusCode: number | null;
  fetchClass?: string | null;
  isIndexable: boolean | null;
  robotsMeta: string | null;
  xRobotsTag: string | null;
  canonicalUrl: string | null;
  wordCount: number | null;
  hasStructuredData: boolean | null;
};

const ALL_AGENTS = "todos os agentes de IA";
const MIN_READABLE_WORDS = 50;

function namedGroupLines(text: string, agent: string): string[] {
  // Returns the rules of the group(s) that name this agent explicitly.
  const lines = text.split(/\r?\n/).map((l) => l.replace(/#.*/, "").trim());
  const out: string[] = [];
  let inGroup = false;
  let lastWasAgent = false;
  for (const line of lines) {
    const match = /^([a-z-]+)\s*:\s*(.*)$/i.exec(line);
    if (!match) continue;
    const key = match[1].toLowerCase();
    const value = match[2].trim();
    if (key === "user-agent") {
      const named = value.toLowerCase() === agent.toLowerCase();
      inGroup = lastWasAgent ? inGroup || named : named;
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (inGroup && (key === "allow" || key === "disallow")) {
      out.push(`${match[1]}: ${value}`);
    }
  }
  return out;
}

export function analyzeRobotsForAgents(
  origin: string,
  robots: RobotsFetch,
  urls: string[],
): AiAuditFinding[] {
  if (robots.kind === "error") {
    return [
      {
        agent: ALL_AGENTS,
        url: `${origin}/robots.txt`,
        check: "robots",
        verdict: "sem_evidencia",
        rule: `robots.txt não pôde ser lido (${robots.detail})`,
        recommendation:
          "Garanta que /robots.txt responda 200 ou 404. Erros 5xx levam rastreadores a suspender o acesso ao site inteiro.",
      },
    ];
  }
  if (robots.kind === "missing") {
    return [
      {
        agent: ALL_AGENTS,
        url: `${origin}/robots.txt`,
        check: "robots",
        verdict: "permitido",
        rule: "robots.txt ausente (4xx): acesso liberado por padrão",
        recommendation:
          "Opcional: publique um robots.txt declarando explicitamente quais agentes de IA podem acessar o site.",
      },
    ];
  }

  const parser = robotsParser(`${origin}/robots.txt`, robots.text);
  const sample = urls.length > 0 ? urls : [`${origin}/`];
  const findings: AiAuditFinding[] = [];
  for (const { agent, owner } of AI_AGENTS) {
    const named = namedGroupLines(robots.text, agent);
    const blocked = sample.filter(
      (url) => parser.isAllowed(url, agent) === false,
    );
    const label = `${agent} — ${owner}`;
    if (blocked.length === 0) {
      findings.push({
        agent: label,
        url: sample[0],
        check: "robots",
        verdict: "permitido",
        rule:
          named.length > 0
            ? named.join(" · ")
            : "Nenhuma regra bloqueia este agente",
        recommendation: "Nenhuma ação necessária.",
      });
      continue;
    }
    const isNamed = named.length > 0;
    findings.push({
      agent: label,
      url:
        blocked.length === sample.length
          ? `${blocked[0]} (todas as ${sample.length} URLs auditadas)`
          : `${blocked[0]} (+${blocked.length - 1} de ${sample.length})`,
      check: "robots",
      verdict: isNamed ? "bloqueio_intencional" : "falha",
      rule: isNamed
        ? named.join(" · ")
        : "Bloqueado pelo grupo User-agent: * (sem regra específica para este agente)",
      recommendation: isNamed
        ? "Bloqueio declarado para este agente. Se for decisão do negócio, mantenha; caso contrário, remova a regra no robots.txt."
        : "O bloqueio vem de uma regra genérica. Se quiser visibilidade neste mecanismo, adicione um grupo próprio com Allow para as páginas públicas.",
    });
  }
  return findings;
}

export function analyzePagesForAi(pages: AiAuditPage[]): AiAuditFinding[] {
  const findings: AiAuditFinding[] = [];
  const push = (f: Omit<AiAuditFinding, "agent">) =>
    findings.push({ agent: ALL_AGENTS, ...f });

  for (const page of pages) {
    if (page.statusCode === null) {
      push({
        url: page.url,
        check: "status",
        verdict: "sem_evidencia",
        rule: "Sem resposta HTTP registrada",
        recommendation:
          "Reexecute a auditoria para confirmar se a página responde.",
      });
      continue;
    }
    if (page.statusCode >= 400) {
      push({
        url: page.url,
        check: "status",
        verdict: "falha",
        rule: `HTTP ${page.statusCode}`,
        recommendation:
          "Corrija o erro ou remova links internos para esta URL; rastreadores de IA não leem páginas com erro.",
      });
      continue;
    }
    if (page.statusCode >= 300) continue; // redirects are judged at the target

    const directives = [page.robotsMeta, page.xRobotsTag]
      .filter(Boolean)
      .join(", ");
    if (/noindex|none/i.test(directives)) {
      push({
        url: page.url,
        check: "indexabilidade",
        verdict: "bloqueio_intencional",
        rule: `Diretiva: ${directives}`,
        recommendation:
          "A página pede para não ser indexada. Mantenha se for intencional; remova a diretiva se ela deve aparecer em respostas de IA.",
      });
      continue;
    }
    // The crawler stores isIndexable=false for pages it could not read, so
    // without a real directive that flag says nothing about noindex.
    if (
      (page.fetchClass && page.fetchClass !== "ok") ||
      page.isIndexable === false
    ) {
      push({
        url: page.url,
        check: "status",
        verdict: "falha",
        rule: "Página não pôde ser lida pelo auditor (bloqueio de bot, limite de requisições ou conteúdo não-HTML)",
        recommendation:
          "Reexecute a auditoria e verifique se o firewall/CDN não bloqueia o rastreador.",
      });
      continue;
    }

    if (page.canonicalUrl && !sameUrl(page.canonicalUrl, page.url)) {
      push({
        url: page.url,
        check: "canonical",
        verdict: "bloqueio_intencional",
        rule: `Canonical aponta para ${page.canonicalUrl}`,
        recommendation:
          "Mecanismos tendem a usar a URL canônica. Confirme que a canônica é a versão que deve ser referenciada.",
      });
    }

    if (page.wordCount === null) {
      push({
        url: page.url,
        check: "conteudo",
        verdict: "sem_evidencia",
        rule: "Contagem de palavras não registrada",
        recommendation:
          "Reexecute a auditoria para medir o conteúdo acessível.",
      });
    } else if (page.wordCount < MIN_READABLE_WORDS) {
      push({
        url: page.url,
        check: "conteudo",
        verdict: "falha",
        rule: `Apenas ${page.wordCount} palavras no HTML entregue`,
        recommendation:
          "Muitos rastreadores de IA não executam JavaScript. Entregue o texto principal no HTML inicial (SSR ou pré-renderização).",
      });
    }

    if (page.hasStructuredData === false) {
      push({
        url: page.url,
        check: "dados_estruturados",
        verdict: "falha",
        rule: "Nenhum dado estruturado (JSON-LD/microdata) encontrado",
        recommendation:
          "Adicione schema.org adequado ao tipo de página (Product, Organization, Article, FAQPage).",
      });
    } else if (page.hasStructuredData === null) {
      push({
        url: page.url,
        check: "dados_estruturados",
        verdict: "sem_evidencia",
        rule: "Dados estruturados não verificados",
        recommendation:
          "Reexecute a auditoria para verificar dados estruturados.",
      });
    }
  }
  return findings;
}

const normUrl = (u: URL) =>
  `${u.protocol}//${u.host}${u.pathname.replace(/\/$/, "")}${u.search}`;

function sameUrl(a: string, b: string): boolean {
  try {
    const ua = new URL(a);
    const ub = new URL(b, ua);
    return normUrl(ua) === normUrl(ub);
  } catch {
    return a === b;
  }
}
