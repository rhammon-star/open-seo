/**
 * Registry of site-audit issue types.
 *
 * Shared between the server (issue engine, MCP tools) and the client
 * (issues UI, CSV export). Each issue row in `audit_issues` references one
 * of these types by id.
 */

// Relative: tests/badseo type-checks this file without the @ alias.
import { RENDERED_CRAWL_TIME_LIMIT_HOURS } from "./audit-limits";

export type IssueSeverity = "critical" | "warning" | "info";

interface AuditIssueDescriptor {
  severity: IssueSeverity;
  title: string;
  explanation: string;
  howToFix: string;
}

export const AUDIT_ISSUE_TYPES = {
  "blocked-page": {
    severity: "critical",
    title: "Rastreador bloqueado",
    explanation:
      "O site retornou um desafio anti-bot ou negação de acesso (ex.: desafio da Cloudflare ou 403) em vez da página. Reportamos isso com transparência em vez de tratar a página como quebrada — mas significa que ela não pôde ser auditada e outros rastreadores, como mecanismos de busca, podem enfrentar o mesmo bloqueio.",
    howToFix:
      'Se você administra este site, adicione o user agent "OpenSEO-Audit" à lista de permissões nas configurações de WAF/proteção contra bots (na Cloudflare: uma regra personalizada de WAF que ignore a proteção contra bots quando o user agent contiver "OpenSEO-Audit"; em alguns planos gratuitos pode ser necessário reduzir a proteção contra bots). Depois, execute a auditoria novamente. Na Shopify, use Acesso de rastreador (Online Store → Preferences → Crawler access) e cole a assinatura no OpenSEO em Configurações → Acesso de rastreador. Como liberar e verificar o rastreador: https://openseo.so/docs/crawler',
  },
  "javascript-rendering-suspected": {
    severity: "warning",
    title: "O conteúdo pode exigir JavaScript",
    explanation:
      "O HTML da página contém um contêiner de aplicativo JavaScript com pouquíssimo texto legível e sem cabeçalhos, links ou imagens. A página pode carregar o conteúdo no navegador ou ainda estava carregando ao ser renderizada. As verificações de conteúdo foram puladas porque este HTML pode não representar a página completa.",
    howToFix:
      'Se esta auditoria não renderizou JavaScript, inicie uma nova auditoria com "Renderizar JavaScript" ativado para verificar o conteúdo carregado. Para um rastreamento confiável, entregue o conteúdo principal e a navegação no HTML inicial com renderização no servidor ou pré-renderização. Este aviso não prova que os mecanismos de busca não consigam indexar a página.',
  },
  "rate-limited-page": {
    severity: "warning",
    title: "Limite de taxa atingido (429)",
    explanation:
      "O servidor respondeu com 429 Too Many Requests, então esta página não pôde ser auditada. O rastreador aguardou pelo cabeçalho Retry-After do servidor e tentou acessar a página mais uma vez antes de seguir.",
    howToFix:
      'Aumente o limite de taxa para rastreadores ou libere o user agent "OpenSEO-Audit" nas regras de rate limiting (na Cloudflare: uma exceção de regra de limitação de taxa correspondente a esse user agent). Depois, execute a auditoria novamente. Executar com menos páginas também ajuda se o limite for rígido. Na Shopify, use Acesso de rastreador (Online Store → Preferences → Crawler access) e cole a assinatura no OpenSEO em Configurações → Acesso de rastreador. Como liberar e verificar o rastreador: https://openseo.so/docs/crawler',
  },
  "crawl-rate-limited": {
    severity: "warning",
    title: "Rastreamento interrompido: limite de taxa",
    explanation:
      "O site recusou várias páginas seguidas com 429 Too Many Requests, ou manteve o rastreador esperando por tempo demais, então interrompemos as requisições. Este relatório está incompleto; URLs não buscadas não são registradas como quebradas ou limitadas.",
    howToFix:
      "Execute a auditoria novamente após o limite de taxa do site ser redefinido, ou peça ao responsável pelo site para liberar o rastreador OpenSEO-Audit (https://openseo.so/docs/crawler). Na Shopify, use Acesso de rastreador (Online Store → Preferences → Crawler access) e cole a assinatura no OpenSEO em Configurações → Acesso de rastreador.",
  },
  "crawl-time-limit": {
    severity: "warning",
    title: "Rastreamento interrompido: limite de tempo",
    explanation: `Auditorias que renderizam JavaScript param o rastreamento após ${RENDERED_CRAWL_TIME_LIMIT_HOURS} horas, e esta atingiu esse limite. Este relatório está incompleto; URLs não buscadas não são registradas como quebradas.`,
    howToFix:
      "Execute a auditoria novamente com um limite menor de páginas ou sem Renderizar JavaScript se o conteúdo e os links do site já estiverem no HTML. A renderização é cobrada apenas pelas páginas realmente renderizadas.",
  },
  "crawl-credits-exhausted": {
    severity: "warning",
    title: "Rastreamento interrompido: limite de custo atingido",
    explanation:
      "Muitas páginas deste site precisaram do nosso renderizador avançado, então a auditoria atingiu seu limite de custo e parou. Você foi cobrado apenas pelas páginas renderizadas.",
    howToFix:
      "Se o site não precisar de JavaScript para exibir seu conteúdo, execute novamente com Renderizar JavaScript desativado.",
  },
  "server-error": {
    severity: "critical",
    title: "Erro no servidor (5xx)",
    explanation:
      "A página retornou um erro de servidor 5xx. Mecanismos de busca que encontram erros de servidor repetidamente rastreiam o site com menos frequência e podem remover a página do índice.",
    howToFix:
      "Verifique os logs do servidor para esta URL e corrija o erro subjacente. Se a página não existir mais, retorne 404/410 ou redirecione para uma página relevante em vez de retornar erro.",
  },
  "broken-internal-link": {
    severity: "critical",
    title: "Link interno quebrado",
    explanation:
      "Esta página aponta para uma URL interna que retorna um status de erro (4xx/5xx). Links quebrados desperdiçam orçamento de rastreamento, perdem autoridade de link e frustram usuários — estão entre os problemas de SEO técnico mais comuns e prejudiciais.",
    howToFix:
      "Atualize o link para apontar para a URL ativa correta ou remova-o. Se o destino foi movido, prefira apontar diretamente para a nova URL em vez de depender de redirecionamento.",
  },
  "missing-title": {
    severity: "critical",
    title: "Tag <title> ausente",
    explanation:
      "A página não possui tag <title>. O título é o sinal de relevância na página mais forte e o título exibido nos resultados de busca; sem ele, os mecanismos de busca geram um por conta própria, geralmente ruim.",
    howToFix:
      "Adicione um <title> único e descritivo com cerca de 50–60 caracteres que inclua o tópico principal da página.",
  },
  "broken-page": {
    severity: "warning",
    title: "Página retorna erro (4xx)",
    explanation:
      "Esta URL rastreada retornou um erro de cliente (ex.: 404). Se ela estiver referenciada no seu sitemap ou em outras páginas, os rastreadores continuam desperdiçando requisições nela.",
    howToFix:
      "Se a página deveria existir, restaure-a. Se foi removida intencionalmente, remova-a do sitemap e dos links internos e considere um redirecionamento 301 para a página ativa mais próxima.",
  },
  "duplicate-title": {
    severity: "warning",
    title: "Título duplicado",
    explanation:
      "Várias páginas compartilham a mesma tag <title>. Mecanismos de busca usam títulos para diferenciar páginas; duplicatas fazem páginas competirem entre si e reduzem a taxa de cliques (CTR).",
    howToFix:
      "Escreva um título único para cada página descrevendo seu conteúdo específico. Em páginas baseadas em modelo, inclua o atributo diferenciador (nome, categoria, localização) no modelo.",
  },
  "duplicate-meta-description": {
    severity: "warning",
    title: "Meta descrição duplicada",
    explanation:
      "Várias páginas compartilham a mesma meta descrição, fazendo os resultados de busca exibirem snippets idênticos e impedindo os usuários de diferenciá-las.",
    howToFix:
      "Escreva uma meta descrição única por página ou remova a duplicada — os mecanismos de busca gerarão um snippet a partir do conteúdo da página, o que é melhor que uma duplicata incorreta.",
  },
  "duplicate-content": {
    severity: "warning",
    title: "Conteúdo duplicado na página",
    explanation:
      "Duas ou mais URLs exibem texto visível idêntico byte a byte. Os mecanismos de busca escolhem uma versão para indexar e ignoram o restante, dividindo os sinais de posicionamento entre as duplicatas.",
    howToFix:
      "Consolide as duplicatas: escolha a URL canônica, adicione rel=canonical nas outras e faça redirecionamento 301 das URLs duplicadas sempre que possível (causas comuns: barra final, parâmetros de URL, variantes http/https ou www).",
  },
  "missing-meta-description": {
    severity: "warning",
    title: "Meta descrição ausente",
    explanation:
      "A página não possui meta descrição. Os mecanismos de busca montarão um snippet a partir do texto da página, o que costuma ser menos atrativo e prejudica a taxa de cliques (CTR).",
    howToFix:
      "Adicione uma meta descrição com cerca de 70–160 caracteres que resuma a página e dê um motivo para clicar.",
  },
  "missing-h1": {
    severity: "warning",
    title: "Cabeçalho H1 ausente",
    explanation:
      "A página não possui H1. O H1 informa aos usuários e aos mecanismos de busca sobre o que é a página; páginas sem ele tendem a ter clareza temática mais fraca.",
    howToFix:
      "Adicione um único H1 que indique o tópico principal da página, consistente com a tag <title>.",
  },
  "multiple-h1": {
    severity: "warning",
    title: "Múltiplos cabeçalhos H1",
    explanation:
      "A página possui mais de um H1, o que dilui o sinal de tópico principal e normalmente indica erro no modelo (ex.: logotipo e título principal marcados como H1).",
    howToFix:
      "Mantenha apenas um H1 para o título principal da página e rebaixe os demais para H2/H3 (ou elementos sem estilo de cabeçalho para itens como logotipos).",
  },
  "redirect-chain": {
    severity: "warning",
    title: "Cadeia de redirecionamento",
    explanation:
      "Chegar à página final exige dois ou mais redirecionamentos consecutivos. Cada salto adiciona latência, perde autoridade de link e consome orçamento de rastreamento; cadeias longas podem nem ser seguidas.",
    howToFix:
      "Aponte a primeira URL (e quaisquer links internos) diretamente para o destino final para que haja no máximo um redirecionamento.",
  },
  "redirect-loop": {
    severity: "warning",
    title: "Loop de redirecionamento",
    explanation:
      "Este redirecionamento acaba apontando de volta para si mesmo, fazendo com que a URL nunca seja resolvida. Navegadores e rastreadores desistem com erro.",
    howToFix:
      "Rastreie as regras de redirecionamento desta URL e quebre o ciclo para que a cadeia termine em uma página real com status 200.",
  },
  "canonical-conflict": {
    severity: "warning",
    title: "Sinais de canonical conflitantes",
    explanation:
      "A página declara URLs canônicas diferentes no HTML (<link rel=canonical>) e no cabeçalho HTTP Link. Quando os sinais conflitam, os mecanismos de busca ignoram ambos e escolhem a própria URL canônica.",
    howToFix:
      "Escolha uma única URL canônica e declare-a em apenas um lugar (o head do HTML é o mais comum); remova ou alinhe a outra declaração.",
  },
  "thin-content": {
    severity: "warning",
    title: "Conteúdo raso",
    explanation:
      "A página possui pouquíssimo texto visível. Páginas com pouco conteúdo raramente ranqueiam, podem prejudicar a avaliação de qualidade do site inteiro e (se o site renderizar no cliente) podem indicar conteúdo invisível para rastreadores de HTML simples.",
    howToFix:
      "Expanda a página com conteúdo realmente útil, marque-a como noindex ou consolide-a em uma página mais forte. Se o conteúdo existir mas for renderizado via JavaScript, garanta renderização no servidor ou pré-renderização.",
  },
  "images-missing-alt": {
    severity: "warning",
    title: "Imagens sem alt text",
    explanation:
      "Uma ou mais imagens da página não possuem atributo alt. O alt text é um requisito de acessibilidade e a principal forma de os mecanismos de busca entenderem imagens.",
    howToFix:
      'Adicione um alt text descritivo às imagens relevantes; use alt vazio (alt="") apenas para imagens puramente decorativas.',
  },
  "orphan-page": {
    severity: "warning",
    title: "Página órfã",
    explanation:
      "Nenhuma página rastreada aponta para esta URL — ela só foi descoberta pelo sitemap. Páginas sem links internos recebem pouca atenção de rastreamento, nenhuma autoridade de link interno e os usuários não conseguem encontrá-las navegando.",
    howToFix:
      "Adicione links para esta página a partir de páginas relevantes (navegação, conteúdo relacionado, páginas hub) ou remova-a do sitemap se ela não dever ser indexada.",
  },
  "no-outgoing-links": {
    severity: "warning",
    title: "Página sem links de saída",
    explanation:
      "A página não contém nenhum link — um beco sem saída. A autoridade de link que chega até ela para ali, rastreadores não têm para onde seguir e os usuários precisam usar o botão Voltar.",
    howToFix:
      "Adicione links para páginas relacionadas, para a categoria pai ou para a página inicial. Se a navegação da página for renderizada via JavaScript, garanta que ela também exista no HTML renderizado no servidor.",
  },
  "title-too-long": {
    severity: "info",
    title: "Título muito longo",
    explanation:
      "O título excede ~60 caracteres, então os resultados de busca o truncarão e o final pode ser cortado no meio da frase.",
    howToFix:
      "Encurte o título para cerca de 50–60 caracteres, colocando as palavras mais importantes no início.",
  },
  "title-too-short": {
    severity: "info",
    title: "Título muito curto",
    explanation:
      "O título tem menos de ~10 caracteres, o que geralmente é genérico demais para descrever a página ou atrair cliques.",
    howToFix:
      "Expanda o título para uma frase descritiva (cerca de 30–60 caracteres) que deixe claro o que a página oferece.",
  },
  "meta-description-too-long": {
    severity: "info",
    title: "Meta descrição muito longa",
    explanation:
      "A meta descrição excede ~160 caracteres, então os mecanismos de busca truncarão o snippet.",
    howToFix:
      "Reduza a descrição para cerca de 70–160 caracteres mantendo a mensagem principal e a chamada para ação.",
  },
  "meta-description-too-short": {
    severity: "info",
    title: "Meta descrição muito curta",
    explanation:
      "A meta descrição tem menos de ~70 caracteres. Descrições curtas desperdiçam o espaço do snippet nos resultados de busca, e os mecanismos de busca costumam ignorá-las em favor de trechos extraídos da página.",
    howToFix:
      "Expanda a descrição para cerca de 70–160 caracteres que resumam a página e dêem um motivo para clicar.",
  },
  "heading-order-skip": {
    severity: "info",
    title: "Níveis de cabeçalho fora de ordem",
    explanation:
      "A hierarquia de cabeçalhos pula níveis (ex.: um H4 logo após um H2). Isso enfraquece a estrutura do documento para ferramentas de acessibilidade e leitura de conteúdo.",
    howToFix:
      "Ajuste os níveis de cabeçalho para descerem um passo por vez (H1 → H2 → H3) sem pular níveis.",
  },
  "slow-response": {
    severity: "info",
    title: "Resposta lenta do servidor",
    explanation:
      "A resposta HTML levou mais de 1,5 segundo. Um TTFB lento prejudica todas as métricas de desempenho seguintes e reduz a taxa de rastreamento em sites grandes.",
    howToFix:
      "Investigue o tempo de servidor/banco de dados e o cache desta rota; servir HTML em cache ou gerado estaticamente costuma resolver.",
  },
  "noindex-page": {
    severity: "info",
    title: "Página com noindex",
    explanation:
      "A página solicita que os mecanismos de busca não a indexem (via meta tag robots ou cabeçalho X-Robots-Tag). Muitas vezes isso é intencional — é um aviso, não um erro.",
    howToFix:
      "Se esta página deveria ranquear, remova a diretiva noindex. Se for intencional (admin, página de agradecimento, páginas de filtro), nenhuma ação é necessária.",
  },
  "canonicalized-page": {
    severity: "info",
    title: "Canonizada para outra URL",
    explanation:
      "A página declara outra URL como sua canônica, indicando aos mecanismos de busca que indexem aquela URL em seu lugar. Tudo bem quando intencional (páginas de parâmetros, sindicação) — mas é um problema se esta página deveria ranquear.",
    howToFix:
      "Se esta página deveria ranquear por conta própria, defina a URL canônica como ela mesma. Caso contrário, nenhuma ação é necessária.",
  },
  "deep-page": {
    severity: "info",
    title: "Página profunda na estrutura do site",
    explanation:
      "A página está a 5 ou mais cliques da página inicial. Páginas profundas são rastreadas com menos frequência e recebem menos autoridade de link.",
    howToFix:
      "Adicione links a partir de páginas de nível mais alto (hubs, páginas de categoria, navegação) para encurtar o caminho até esta página.",
  },
} as const satisfies Record<string, AuditIssueDescriptor>;

export type AuditIssueType = keyof typeof AUDIT_ISSUE_TYPES;

export const ISSUE_SEVERITY_ORDER: Record<IssueSeverity, number> = {
  critical: 0,
  warning: 1,
  info: 2,
};

const issueRegistry: Record<string, AuditIssueDescriptor> = AUDIT_ISSUE_TYPES;

export function getIssueDescriptor(
  issueType: string,
): AuditIssueDescriptor | null {
  return issueRegistry[issueType] ?? null;
}
