# Jaleca: mapa de palavras comerciais e plano para o top 3

Base: coleta do Rank Tracker de 14/12/2026 (celular, Brasil, uma leitura por palavra, 719 de 738 palavras).
Detalhe por palavra: `jaleca-mapa-palavras.csv`. Páginas não comerciais: `/cid/`, `/cid-*/` e `/blog/`. As páginas de cidade contam como comerciais.

As posições vêm de uma leitura só. Em palavras com muito Shopping elas oscilam (ver tarefa 085). O mapeamento palavra → página-alvo foi feito por regra automática sobre os endereços das páginas e deve ser revisado a olho.

## Situação geral

| Situação | Palavras | Volume/mês |
|---|---|---|
| Página certa ranqueando | 52 | 186.660 |
| Outra página comercial ranqueia (não é a mais indicada) | 81 | 126.130 |
| Blog ranqueia no lugar da página comercial | 36 | 22.590 |
| Página-alvo existe, mas sem posição no top 20 | 523 | 188.670 |
| Falta página dedicada | 26 | 5.940 |

## Prioridade 1: grandes palavras perto do topo

| Palavra | Volume | Posição | Página hoje | Página-alvo | Ação |
|---|---|---|---|---|---|
| jalecos | 60.500 | 5 | /cidade/jaleco-fortaleza | /jaleco | Fortalecer /jaleco (título, H1, texto, links do menu e da home) para virar a página nacional |
| scrub | 60.500 | 7 | /uniforme/sao-paulo | /scrub | Idem para /scrub |
| scrub feminino | 40.500 | 5* | /uniforme/sao-paulo | /scrub-feminino | Otimizar /scrub-feminino; *posição instável |
| jaleco feminino | 40.500 | 11 | /categoria/jalecos-femininos | /categoria/jalecos-femininos | Texto de categoria, FAQ, links internos; corrigir as 2 cadeias de redirecionamento de /categoria/jalecos-femininos/* |
| scrubs | 60.500 | 17 | /scrub-medico | /scrub | Consolidar em /scrub |
| pijama cirurgico | 14.800 | 13 | /pijama-cirurgico-feminino | /pijama-cirurgico | Decidir a página principal (geral ou feminino) e alinhar links |
| scrub masculino | 9.900 | 2 | /scrub-masculino-azul | /scrub-masculino | Apontar links para /scrub-masculino |

## Prioridade 2: blog ranqueando no lugar da página comercial

O blog pega 36 palavras comerciais. Em cada caso, o post deve linkar com destaque para a página comercial, e a página comercial deve ter o conteúdo de compra que hoje está no post.

| Palavra | Volume | Posição | Post | Página comercial |
|---|---|---|---|---|
| pijama cirurgico feminino | 8.100 | 13 | /blog/pijama-cirurgico-feminino-guia | /pijama-cirurgico-feminino |
| jaleco enfermeira | 2.900 | 7 | /blog/jaleco-para-enfermeira-regras-cofen | /jaleco-enfermeira |
| jaleco fisioterapia | 1.900 | 4 | /blog/jaleco-para-fisioterapeuta-guia | /jaleco-fisioterapia |
| bordar jaleco | 1.900 | 5 | /blog/qual-lado-bordar-jaleco | /jaleco-personalizado |
| jaleco veterinaria / estética / esteticista | 880 cada | 6–9 | /blog/…-guia | /jaleco-veterinaria, /jaleco-esteticista |

## Prioridade 3: página existe, mas não aparece

Palavras de volume alto com página-alvo pronta e sem posição no top 20: jaleco masculino (12.100), jaleco branco (5.400), dólmã chef (3.600), jaleco infantil (2.900), jaleco personalizado (2.900), pijama cirúrgico masculino (2.900), jaleco odontologia (1.600), dólmã feminino (1.600), jaleco feminino manga curta (1.300). Nessas páginas, verificar indexação, título, H1, quantidade de texto, links internos e dados estruturados de produto.

## Prioridade 4: falta página

Bordado (onde bordar, jaleco bordado, bordado com nome), jaleco 100% algodão, pijama cirúrgico por tecido (malha tecnológica, malha fria, dry fit, two way, gabardine com elastano), pijama cirúrgico manga longa e veterinária. Avaliar uma página de bordado/personalização e páginas de pijama cirúrgico por tecido.

## Cidades

Buscas locais ("loja de jaleco", "onde vende jaleco perto de mim", "jaleco Belém") já trazem páginas de cidade ao top 10 (ex.: loja de jaleco: 3º com /cidade/jaleco-campo-grande). Manter e reforçar.

## Estado em 16/12/2026 (publicado em `origin/main` `e12645b1`)

O snapshot em `jaleca-mapa-palavras.csv` é preservado como linha de base de 14/12/2026. Todas as frentes planejadas de **Prioridade 1 a 4** foram implementadas e publicadas em produção:

- **Prioridade 1 — FEITA (filas 255, 256, 258, 259, 260, 263, 294, 295, 296, 297):**
  - `/jaleco` consolidada como dona nacional (`jaleco`/`jalecos`), com `/categoria/jalecos` → 308 `/jaleco`, 170 links genéricos atualizados e sinal nacional de `/cidade/*` apontando para `/jaleco` (mantendo 100% das cidades indexáveis).
  - `/scrub` consolidada como dona nacional (`scrub`/`scrubs`), preservando `/uniforme/*` indexáveis.
  - `/scrub-feminino` consolidada como dona (`/categoria/scrubs-femininos` com `noindex, follow` + canonical).
  - `/categoria/jalecos-femininos` com tabela de tecidos pós-grade, title CTR, redirects em 1 salto e links internos concentrados.
  - `/pijama-cirurgico` e `/pijama-cirurgico-feminino` alinhadas (H1 exato, CTR, vitrine mobile).
  - `/scrub-masculino` consolidada frente às 4 LPs de cor.
- **Prioridade 2 — FEITA (filas 298, 299, 300, 301):** todos os 19 posts que capturavam as 36 palavras comerciais receberam CTA comercial no topo + vitrine SSR, e as LPs correspondentes receberam reforço comercial.
- **Prioridade 3 — FEITA (filas 261, 302, 303, 304, 305):** `/jaleco-masculino` (vitrine filtrável + ID `64079` corrigido no Woo), `/categoria/dolmas*` e gastronomia sem copy de saúde, `/jaleco-branco`, `/jaleco-infantil`, `/jaleco-personalizado`, `/pijama-cirurgico-masculino` e `/jaleco-feminino-manga-curta`. Exceção intencional: `/jaleco-odontologia` foi restaurada à versão anterior à fila 305 para preservar a posição 5,8.
- **Prioridade 4 + Fila 309 — FEITA (filas 306, 307, 308, 309):** 10 páginas novas no ar e no `sitemap.xml` (`/jaleco-bordado`, `/jaleco-100-algodao`, `/jaleco-azul`, `/pijama-cirurgico-veterinaria`, `/pijama-cirurgico-gabardine-com-elastano`, `/pijama-cirurgico-malha-tecnologica`, `/pijama-cirurgico-manga-longa`, `/pijama-cirurgico-malha-fria`, `/pijama-cirurgico-dry-fit`, `/pijama-cirurgico-two-way`).

### Pendências encontradas na auditoria de 16/12/2026
1. **Composição de tecido em `/scrub-feminino`:** ainda cita `"twill com elastano (97% poliéster e 3% elastano, 210 g/m²)"` em dois trechos, contradizendo o fato confirmado na fila 307 (`gabardine 95% poliéster e 5% elastano` para todos os scrubs); `lib/feed-material.ts` e o comentário de `lib/claims.ts` também ainda tratam a composição dos scrubs como não confirmada.
2. **CTA de `/blog/jaleco-com-nome-bordado`:** em `lib/blog-cta-comercial.ts` (fila 300), o CTA do topo ainda destaca `/jaleco-personalizado` sem link principal para a nova `/jaleco-bordado` (fila 306).
3. **WooCommerce / WordPress manuais:** 2 fotos pequenas (Slim Tradicional Rosê e Scrub Feminino Chumbo) e atributo `Gênero = Feminino` ausente nos IDs `68879` e `59369`.
4. **GA4 `#392` (RESOLVIDO no OpenSEO em 16/12/2026):** junção de `hostName = "(not set)"` corrigida e publicada em `seo.jaleca.com.br`; transações e receita orgânica já aparecem por página (resta apenas hardening opcional de `after()` em `jaleca-nextjs`).
5. **Janela de medição:** acompanhar no GSC, GMC e na próxima rodada semanal do Rank Tracker (20/12/2026) antes de novas mexidas nas páginas já consolidadas.
