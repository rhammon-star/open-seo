# Histórico consolidado de SEO — jaleca.com.br

Fonte: repositório `/Users/rhammon/SiteJaleca/jaleca-nextjs`, branch `origin/main` (último commit lido: `e12645b1`, 16/12/2026; primeiro commit do repositório: 20/03/2026). Base anterior (até 13/12 `09c802f5`): 870 commits candidatos, logs por arquivo, `docs/` e `ESPECS/fila/integrado`. Atualização de 14–16/12 (`09c802f5..e12645b1`): filas 251–265, 268–275 e 292–309 integradas em produção e validadas ao vivo em `https://jaleca.com.br` em 16/12/2026.

Convenção: `hash` = 8 primeiros caracteres do commit; datas no formato dd/mm/aaaa; `fila NNN` = tarefa da fila. Quando só li o assunto do commit (não o diff), a descrição se limita ao que o assunto diz. Páginas comerciais = home, `/categoria/*`, landings, `/produto/*`, `/cidade/*`, `/uniforme/*`. Não comerciais = `/cid*`, `/blog/*`.

Atenção a duas armadilhas deste histórico: (1) vários commits foram revertidos ou reduzidos dias depois (cada caso está marcado como REVERTIDO/REDUZIDO); (2) o texto de títulos e metas mudou muitas vezes, então os textos citados são "o que o commit diz", não o estado atual. O estado atual de um title/meta deve ser lido no código (`tituloSeoComOfertas` em `app/**/page.tsx`).

## 17/12/2026 — Plano de Ação após filtro comercial

Após o deploy e a atualização das cinco fontes, restaram 160 pendências das 373 anteriores (150 a fazer e 10 na fila). Os 86 itens concluídos e os 9 conflitos mistos com alvo no blog foram preservados. Saíram 190 recomendações de CID, 23 otimizações diretas de blog e mais quatro itens (#175, #225, #323 e #408). Entraram #471–474. Das 46 recomendações locais anteriores, 44 seguem abertas, inclusive Brasília e Ipatinga. A [validação do filtro](jaleca-validacao-filtro-20261217.md) detalha as divergências. O resumo foi registrado no researchLog da Jaleca em 17/12/2026 e confirmado por nova leitura, sem duplicidade.

---

## 1. Linha do tempo por mês

### 03/2026 (1 commit)
- `d4b45dd9` (31/03): página `/loja-matriz`, "SEO audit", menu e foto da loja.

### 04/2026 (189 commits) — base técnica, cidades, hubs de profissão, cores, pivô
- 04/04: schema Product completo, Blog schema, LocalBusiness e categorias com keywords (`e84aad2f`); redirects de URLs antigas do WordPress (`7397bcc6`). 05/04: robots, OG image (`bd6d369e`).
- 11–15/04: subcategorias + sitemap (`7c107b1c`), páginas de cidade (19 mercados `be879603`, conteúdo local nas 20 existentes `09c86e85`), IndexNow (`a354babf`, `d70e16c2`), Organization/WebSite schema global, silos, E-E-A-T (`c9745a5d`), FAQPage nos produtos (`a3ac36a9`), noindex de `admin.jaleca.com.br` (`6f516207`, `0423a91f`), cidades por GSC e remoção de Caratinga (`7307edb3`, `9d036f1a`, `a395a468` "desbloqueia /cidade/").
- 16–17/04: meta titles de categorias e `/produtos` (`3e8ec215`), HowTo/FAQ automáticos no blog (`b67634e8`), 15 redirects 301 de artigos deletados (`1247e316`), H1 sr-only em `/produtos` (`9da1d448`), performance mobile (`d9236a2c`), CSP/HSTS (`841893ae`).
- 18–24/04: hubs topical authority (`/jaleco-para-dentista` `dc7e2a5a`; 20 profissões via rota dinâmica `6d9df0bf`; 17 stubs completados `9fa2d8d9`), sitemap-priority (50 URLs em `2f6877a1`, 189 URLs em `6c7a806b`), longo incidente de loop 308 na home (24/04: `756f014c`, `f568502d`, `c3e058e0`).
- 25–26/04: Projeto Jaleca Cores (164 páginas de cor com URL, SEO único, canonical, sitemap: `f28c7423`, `a6d3ae09`, `85b3b681` "score 58→85", `5a120180`) e **Pivô SEO + Ads** (`dee96f31`: renomear URLs removendo "para", 6 landings novas). ISR em 83 páginas (`8a798e4f`).
- 27–30/04: Speakable + ItemList para IA (`6e73d7c7`), sitemap vindo do KV excluindo noindex (`53471c02`), link building/tabela de medidas (`3b245d77`), 6 clusters scrub feminino (`4c9c6195`), hub jaleco feminino e 5 landings de profissão (`9fb3bdfd`, `92ada32f`), `8320c00f` (titles, scrub, pediatra, noindex cidades).

### 05/2026 (127 commits) — plano jaleco feminino, schema, GEO/AEO, redirects 404
- 01–02/05: `/categoria/jalecos-femininos` ganha conteúdo editorial (`d41015e7`), plano "jaleco feminino" (title/H1, intro, FAQ 6 perguntas, 2 páginas de suporte: `779f5471`), `/jaleco-feminino` vira guia editorial para não canibalizar a categoria (`ed15373e`), 11 metas de categoria ≤155 chars (`97f2eb0e`), redirect/`?srsltid=` (`dcd9629e`).
- 03–05/05: 40+ redirects de blogs deletados (`de0cb3cd`), robots (`e8939246` bloqueia `/_next/`, depois `7e3ff3fe` libera static), noindex de URLs filtradas (`e13fa554`), 8 páginas SEO novas + fix jaleco-feminino (`a224dc32`).
- 06–12/05: redesign `/jaleco-feminino-branco` (`7f7e7dbd`), FAQ home 20→37 perguntas (`6e665a4e`, `d5993f08`), llms.txt + bots de IA liberados (`6b5f138d`), AEO do blog (`0a01c0e8`, 122 posts `19d57d07`), remoção de redirect catch-all que matava 75 cidades (`bf535a8e`, `27fe8cef`), Product+Offer+Review schemas e FAQ único por cidade (`8606da2d`), HowTo/Occupation em 60 LPs (`b544672d`), redesign Layout A/B em 60 LPs + 75 cidades (`e33b1ee5`).
- 14/05: lote de correções de schema Product/AggregateRating/offers (`4a51d870`, `50977cf4`, `5790b3db`, `6d2911aa`, `949e0208`, `ec081e86`), canonical em `?vid=` (`c42dc13d`).
- 16–31/05: redesign de `/jaleco` (`dd742cde`), 5 LPs novas incl. `/pijama-cirurgico-masculino` (`fe8ec7b2`), H1 contínuo em 68 LPs (`5bb3bdc6`), `/jaleca-marca`, `/imprensa`, `/sobre` (`ba6fa6b5`), Rich Pins (`27e32e07`), `/jaleco-preto-masculino` (`5264eeea`), frete-grátis/desconto (`7109bfaa`), soft 404 mimos/acessórios (`ca8e1068`).

### 06/2026 (123 commits) — Semrush, expansão massiva de LPs/cidades, canibalização
- 01–07/06: títulos longos e meta keywords obsoleto (`5b774fda`, `62067b64`), `/roupa-de-medico` (`95bb2047`), `/jaleco-odontologia` com redirect 301 do blog (`90f15baf`), plano Semrush completo (`1df30731`).
- 09–15/06: sitemap-llms.xml + `/b2b` + `/primeiro-jaleco` (`943eb68a`), blocos "Resposta rápida" (`0d195e7b`), auditorias Semrush (`6675ab02`, `890ed4ff`, `313db347`, `1f9c0b67`), **57 LPs programáticas validadas por DataForSEO** (`1adc9050`), **todas as 75 cidades liberadas para indexação** (`a02a8152`), 83 LPs ↔ 35 posts bidirecional (`cb89a5b9`), soft-404 via `notFound()` (`95fd60c2`), `Product→Thing` em ItemList de categorias (`1b5b279a`), `/jaleco-branco-feminino` (`9e024a88`), `/melhor-marca-jaleco` dedup de schema (`a117d5ec`, `ccf1cdd6`).
- 18–22/06: autoridade (Sebrae/Ana Luiza/RA verificada: `37b05fdc`, `2109e8d1`), `/reputacao` (`ff4e0ace`), 4 posts GEO (`cdef469f`), destravar `/jaleco-azul-marinho` e `/jaleco-gola-padre` (`869229a6`, `fe6eb06f`), remover Product+aggregateRating "spam" de `/categoria/jalecos-femininos` (`f4ce47f6`).
- 25–30/06: **expansão massiva** (15 LPs, 27 cidades, 11 blogs, `/uniforme/{cidade}`: `10e36832`, `97e82df9`; +15 cidades `90e486cd`), hub `/jaleco` ativado (`b96062dd`) e hub `/scrub` + hierarquia de 26 LPs (`fd9a0de8`), canibalização em 3 clusters GSC (`9e62442b`), `/categoria/scrubs-femininos` (`b7b35391`), interlinks p/ categorias fem/masc em 88 páginas (`b70b7300`), farmácia + jalecos-femininos (`dfb32f5e`), claim falsa de bordado em 19 LPs (`4650c535`).

### 07/2026 (115 commits) — claims, descanibalização, perf/CWV, sitemaps
- 01–04/07: Onda 3/4 do plano (hub `/perguntas` `6e6cd4d4`), 3 LPs novas laboratório/residência/UTI (`d62ce902`), claims falsos (bordado `e2c241e7`, antimicrobiano/DWR `a8b15cbf`), **desfragmentação da autoridade "jaleco"** (`7df7ccc3`), 73 titles >65 chars (`c474c3c9`), SSR da PDP + ISR em `/cidade` (`6038e9a0`), 41 links `/jaleco-feminino` → categoria (`6e9ed4e1`), JSON-LD movido ao fim do body (`08c2d0fd`), GTM removido (`766b6ce0`).
- 08–13/07: `/jaleco-masculino` e `/jaleco-para-enfermagem` (`e0932e68`), **`/jaleco-feminino` → 301 para `/categoria/jalecos-femininos`** (`4dddba28`), remoção de AggregateRating/★ de metas e schemas (`f7520e80`, `45498f2e`, `0a8c2b6e`, `da1c0d81`), carrossel de avaliações sem schema (`3c06ff1b`), claims de antimicrobiano/repelente (`dd1fdf73`, `af968dc1`).
- 17–19/07: `/jaleco-feminino-manga-curta` (`c9e832d0`), sitemap-llms com lastmod real e llms.txt v2 (`ba18578c`), exclusão automática de rotas com redirect dos sitemaps (`fd7e5c59`), glossário de tecidos e Manual de Vestuário (`24c43149`, `852d9579`), script IndexNow definitivo (`f97004f4`).
- 22–31/07: pacote TOP5 jaleco feminino (`2e6e73b7`), 7 LPs de gap Semrush (`2721f8fc`), `/scrub-feminino-elegante` + fotos em 17 cidades (`aec48516`), schema OnlineStore/LocalBusiness em 4 páginas de loja (`0d0a9625`), dados estruturados inválidos (`91e39810`), RUM de CWV (`83470936`), slug `/categoria/domas` → `/categoria/dolmas` (`712e0ef5`, `1003d20e`), feed Shopping (`9400bdfd`, `03dccd3b`, `07d0a467`), consolidação de links da categoria feminina (`11d4532c`, `131eb187`).

### 08/2026 (170 commits) — claims em massa, descanibalização, Merchant, quiz
- 01–03/08: `lib/claims.ts` como fonte única (`2b04321d`), limpeza de claims em 122 arquivos (`b9094cba`) e 133 arquivos (`a0cecd9f`, 60 °C → 40 °C), estudo UX/SEO/GEO de categorias (`343a620c`), cores fantasma + trava de CI (`0f268a2b`), `/pijama-cirurgico` enriquecido (`5fefe045`), causa raiz do interlinking (`b161da15`), links das LPs de jaleco (`d5c791ab`).
- 08–14/08: feed Google Shopping (`386ae0b4`, `3a0b4a6b`, `70150072`, `9cf40a77`, `c30c2a2a`), **consolidação de páginas canibalizadas (10/08, `29261ac6`)** com reversão parcial no mesmo dia (`98967ee1`, `1979a61c`), descriptions das listagens do Merchant (`00cc88ad`), auditoria de links internos (`a30de306`).
- 17–31/08: prazos reais de despacho (`66f85634`), `/categoria/jalecos-femininos` reforçada (`a67bca92`, 25/08) e consolidada (`38cd6b47`, 31/08), FAQPage de volta + Consent Mode v2 (`5ad9e347`), frete nacional/bordado grátis nas 116 páginas de cidade (`8763020a`), sitemap sem URLs que redirecionam, fonte única de redirects (`1bb7fe12`, `d7b4613e`), sanitizer do WP e **77 meta descriptions dentro do snippet** (`25de6ea3`, `b3d0eab6`).

### 09/2026 (44 commits) — recuperação /jaleco-masculino e canibalização
- PRDs: recuperação de `/jaleco-masculino` (`974eb8fa`, 02/09), handoff Top 1 (01/09), PRD canibalização das 48 páginas (`3b761bb6`, 06/09), PRD pendências (08/09).
- `5e54abf7` (03/09) recupera a LP masculina; `61bcb435` tira marca duplicada de 2 titles; `61627bd0` elimina 31 auto-links; `9df472a9` e `f7ae6d55` (05/09) desfazem canibalização em odontologia/estética e 2 órfãs do cluster scrub; `d441f1b6` (06/09) remove redirect que bloqueava cor vendável (7 cores → 307).
- `117cbde7` (26/09) títulos condicionais de frete e bordado; `a17c3b97` (28/09) titles ≤69, dedup de categorias e links internos; `581af618` aquecer sitemap inteiro.

### 10/2026 (28 commits)
- Claims: Oxford, algodão/viscose/PEC, autoclave, franquias (`ae7827c8`, `0303d3dd`, `b17243f2`, `d7f62be0`).
- `ffd80aef` (13/10) remove franquia de Contagem e reativa `/cidade/jaleco-contagem`; `852ac880` (15/10) corrige Offer sem availability e cidades a R$190; `d1719429` (16/10) 21 PDPs de cor com title ≤69; `0bcef3f8` protege material do feed.
- Não comercial: radar (`/blog/radar`: `8d637c87`, `6cd21a76`, `e457e5fa`) e CID-10 (`4b44a716`, `e7ba7b65`, `cc531cd2`, `25ffea44`).

### 11/2026 (41 commits) — modelo comercial nas LPs, queda após #398, rollbacks
- 01/11: metas curtas + títulos comerciais no feed (`32a33bb1`, `3c2e2925`).
- 11–12/11: `/scrub-feminino` ao modelo comercial (`082fe6d1`, #354), `/pijama-cirurgico-feminino/masculino` (`f4362e88`, ACT-13), hub `/scrub` (`c6881861`, ACT-03), páginas de cor (`341e86b1`, ACT-15/17), `/jaleco-em-gabardine` e `/jaleco-gola-padre` (`24a4d061`, ACT-16), auditoria Semrush (`a20527f3`).
- 16–19/11: recuperação de ranking R1–R5 (`aafad999`), `/scrub-masculino` (`f13ceba8`, ACT-06), `/jaleco` (`df192dfc`, ACT-05), jalecos-femininos texto Pangram/H1 curto (`b323ed8c`, #398), 6 LPs de scrub por profissão (`e896abd8`), `/jaleco-masculino` ACT-10 (`ed76738f`).
- 27/11: **reversão editorial do #398** (`792d50bd`, `b5884cdf`). 30/11: reversão editorial de `/jaleco` (fila 019 `69235887`), linha de base GSC (`b66d8ed9`), reforço de `/jaleco` (`55e3303c`), remover `loading.tsx` de categoria/produtos/PDP (`eb38249d`).

### 12/2026 (até 16/12 `e12645b1`) — indexação, paridade Shopping, consolidação P1–P4 e 10 páginas novas
- 01/12: Outlet + SEO canibalização (`7c784912`), PDP sem 404 por slug terminado em cor (`b95c297e`, `9c6f627b`).
- 04–09/12: `/jaleco-medico` com "jaleco médico" no title (`589ff8c5`, fila 075), `/jaleco-masculino` fila 094 (`34c2188c`), blog `/o-que-e-jaleco` (`cabf5e30`), BH/Curitiba (`efb65a05`), **`/melhor-jaleco-feminino` criada** (`0fc4f66e` … `3a44f055`), categoria feminina FAQ de preço e meta (`dc83e708`) + link ao guia (`5635dfa6`).
- 10/12: análise de indexação (`docs/seo/gsc-indexacao-2026-12-10.md`), `/trocas-e-devolucoes` indexado e re-noindexado no mesmo dia (`10463fc7` → `e774cafe`), PDP não gera 404 por falha de KV (`8fcf0976`), 6 redirects de consolidação de posts (`adeaa879`), 4 redirects de slug com sufixo + noindex em `/blog/admin` (`b0cbd8e9`), sitemap-priority sem redirects (`176ce7de`).
- 11/12: titles ≤70 (`2af683a6`, fila 213), cores sem 307 (`af0f2a99` Marinho, `46c350a5` Militar Giz), links para 41 LPs com 1 link (`470466e4`), offerCount nas LPs (`f798f2d2`, `0e486bee`), categoria vazia pós-deploy (`e3f17511`), 2 metas encurtadas ≤160 (`959f6f4b`), `.ics` do radar noindex (`9ffe57b6`). 13/12: chave IndexNow do OpenSEO (`09c802f5`).
- 14–15/12 (Onda 1 — filas 251–265, 268–275):
  - Cor esgotada abre PDP completa (`598299d5`, fila 251) e porteiro impede redirect cor→pai de esconder cor publicada + alerta diário (`87356514`, fila 275; Uva liberada em `23496bd4`, fila 274).
  - Feed Shopping Fase 1 (`ddb4087a`, fila 252 + `d8a9e60b`, fila 264): paginação completa de variações (>100 no Slim Tradicional), `precoDaCorCentavos` unificado (feed/HTML/JSON-LD com 0/163 divergências, incluindo Colete e Slim Lateral), filtro `status === 'publish'`, `g:gender=male` (`1c5629a8`, fila 261), normalização de imagens originais sem miniatura (`0769d5db`, fila 262) e auditoria P-Max/margem somente leitura (fila 265).
  - E-mail pós-compra invertido para pedir avaliação do produto antes do Google, com bloco de cupom desligado por padrão (`2cf6cc9b`, fila 254).
  - Consolidação P1 inicial: `/jaleco` com vitrine completa, 669 palavras editoriais e redirect 308 `/categoria/jalecos` → `/jaleco` (`e19079a4`, fila 258 + 170 links genéricos em `a9ed3618`, fila 263); `/scrub-feminino` consolidada e `/categoria/scrubs-femininos` em `noindex, follow` + canonical (`5d639697`, fila 259); `/pijama-cirurgico` e `/pijama-cirurgico-feminino` com H1 exato, CTR e vitrine mobile (`df75ae26`, fila 260).
  - Dólmãs: ajuste de aviso de preço e Complete o Look (`4800528e`, `18dbd162`, filas 271–272). CID-10: links internos nas 96 não indexadas e onda 8 (filas 268–270, `a1fcae48`).
- 15–16/12 (Ondas A–D — filas 292–309, todas publicadas em `origin/main` `e12645b1`):
  - Feed Shopping atributos completos (`b9342689`, fila 292) e auditoria/promoção de imagens com fundo claro (`0f62d02f`, fila 293): 167 itens com `google_product_category`, `product_type`, `mpn`, `shipping` nos itens regulares e 100% dos jalecos femininos iniciando por `"Jaleco Feminino "`.
  - Jaleco feminino (`c663a685`/`b51d6733`/`9b5174a3`/`ffbccdc3`, filas 253, 255, 256 e 294): `<TabelaTecidosFeminino />` após a grade em `/categoria/jalecos-femininos`, title com `"a partir de R$220"`, cadeias `/categoria/jalecos-femininos/*` reduzidas a 1 salto 308, links internos concentrados na categoria e top 16 PDPs femininas com títulos específicos + ficha compacta + âncora `"jaleco feminino"`.
  - P1 fechada: sinal nacional de `/cidade/*` e rodapé apontando para `/jaleco` preservando 100% da indexação local (`9986f615`, fila 295); `/scrub` consolidada como dona nacional de `scrub/scrubs` + `/uniforme/*` preservados (`31d2e07d`, fila 296); `/scrub-masculino` consolidada frente às 4 LPs de cor (`1db95f6f`, fila 297).
  - P2 fechada (36 palavras comerciais presas no `/blog/`): CTA comercial no topo + `<BlogProductShowcase>` em todos os 19 posts afetados (4 estáticos na fila 298 `a17c2a79`, 6 estáticos na fila 299 `38c0a9ac`, 9 dinâmicos WP via `lib/blog-cta-comercial.ts` na fila 300 `61e1137a`) + reforço comercial nas LPs alvo (`4b3e1fe2`, fila 301).
  - P3 fechada: `/jaleco-masculino` com vitrine filtrável e texto enxuto (`b9822eb4`/`d7c0fbb2`, fila 302); `/categoria/dolmas*` e LPs de gastronomia sem copy de saúde (`45da06b6`, fila 303); `/jaleco-branco`, `/jaleco-infantil` e `/jaleco-personalizado` (`05b03a6f`, fila 304); `/pijama-cirurgico-masculino` e `/jaleco-feminino-manga-curta` (`6cda0fa1`, fila 305 — `/jaleco-odontologia` e `/jalecos-para-dentistas` restauradas em `7a1d0447`/`78269d9f` por decisão do dono para preservar pos 5,8).
  - P4 + plano de ação (10 páginas novas no `sitemap.xml`): `/jaleco-bordado` e `/jaleco-100-algodao` (`11e12067`, fila 306); `/pijama-cirurgico-veterinaria`, `/pijama-cirurgico-gabardine-com-elastano`, `/pijama-cirurgico-malha-tecnologica` e `/pijama-cirurgico-manga-longa` (`0c31060a`, fila 307); `/pijama-cirurgico-malha-fria`, `/pijama-cirurgico-dry-fit` e `/pijama-cirurgico-two-way` + integração nos hubs/mapa/sitemap (`332a2ce9`, fila 308); `/jaleco-azul` + ajustes de CTR/canibalização + PRD #392 GA4 (`21de4764`/`9d1534fb`, fila 309).

---

## 2. Por página / grupo de páginas

### 2.1 `/jaleco` (hub; dona atual de "jaleco" segundo a tarefa 013 — ver conflito abaixo)
- 16/05 `dd742cde` redesign completo (HeroCommercial, grids fem+masc, 20 FAQ, schemas).
- 07/06 `1df30731` plano Semrush (links, schemas, On-Page). 04/06 `b2a43028` link global no Header/Footer "consolidar autoridade do hub".
- 25–26/06 `2bfb3091` cross-link de 4 hubs → 15+ LPs; `b96062dd` "ativa hub /jaleco + corrige preços + reordena UX mobile"; `03f8f5d7` remove "| Jaleca" duplicado no title.
- 03/07 `7df7ccc3` arquitetura declarada: `jaleco → home`, `jalecos → categoria`, `jaleco feminino/masculino → LPs dedicadas` (a home passou a "Jaleco e Vestuário Profissional · PP ao G3").
- 31/08 `38cd6b47` mexe em `/jaleco` (8 linhas) na consolidação da categoria feminina; 26/09 `117cbde7` títulos condicionais de frete/bordado; 01/11 `32a33bb1` metas curtas.
- 17/11 `df192dfc` (ACT-05): moderniza com catálogo dinâmico, "schema real". **Reversão editorial em 30/11 (`69235887`, fila 019)**: `/jaleco` zerou em "jaleco" no GSC desde 21/11; voltaram `freteGratis: true` no title/description e textos específicos (links `/jaleco-plus-size`, `/jaleco-manga-curta-feminino`, CFM, gabardine 210 g/m², etc.). Catálogo dinâmico mantido.
- 30/11 `55e3303c` (fila 013): rótulo do link nas cidades de "→ Visão geral" para âncora com "jaleco" + 1 link em `/blog/o-que-e-jaleco` e `/blog/tipos-de-jaleco`.
- Conflito de decisão: dono definiu em 12/08 "a dona de jaleco é a HOME" (`PLANO-QUEDAS-RANKING-20260812.md`); o handoff de 01/09 manteve a home como alvo amplo "sem exclusividade"; a tarefa 013 (30/11) reforçou `/jaleco` com links condicionado ao relatório GSC da tarefa 012. Ver pendências.
- PRD de 09/12 aponta que `/jaleco` serve `Product`+`AggregateOffer` (R$ 70–450, 118 ofertas, fem+masc misturados) e deixou como "PR separado, próxima semana". `f798f2d2` (11/12) adicionou `offerCount` aos AggregateOffer das LPs (lote a), não removeu o schema.

### 2.2 `/scrub` (hub) e `/scrub-feminino`, `/categoria/scrubs-femininos`, `/scrub-masculino`
- `/scrub-feminino`: criado 24/04 (`ecdde37f`); 25/04 `dee96f31` (pivô) ; 26/04 `bb8b6d82` título duplo em hubs não indexados; 30/04 `8320c00f` e `4c9c6195` (6 clusters scrub feminino); 02/05 `76a788da` FAQ + links blog; 02/06 `7c4f75d8` 7 links inline para `/blog/melhores-tecidos-scrub-feminino`; 01/07 `b51739b5` bloco de resposta direta/Speakable/tabela de tecidos; 09/07 `4dddba28`; 13/08 `1f32f873` ItemList+Product na LP (acessórios no sitemap); 05/09 `9df472a9` mata 2 órfãs do cluster scrub; 28/09 `a17c3b97` titles ≤69; 12/10 `8f37f103` grade lê catálogo inteiro (não os 150 primeiros); 11/11 `082fe6d1` (#354) modelo comercial.
- `/scrub` (hub): 26/06 `fd9a0de8` hub + hierarquia de 26 LPs + Header/Footer; `cfcdecc1` Article schema; `76b2a7d6` remove AggregateRating órfã; 05/09 `9df472a9`; 12/11 `c6881861` (ACT-03, #359) modelo comercial; 12/11 `a20527f3` bolinhas de cor com âncora; 02/12 `ed0c3aa6` lote Semrush de dezembro (#441).
- `/categoria/scrubs-femininos`: criada em 30/06 (`b7b35391`). O handoff de 01/09 documenta duplicata técnica com `/scrub-feminino` (41 URLs de produto na categoria, 2 famílias reais na LP, zero impressão da duplicata na query singular em 90 dias) e a classifica como dívida de arquitetura, não canibalização.
- Medida de queda: `scrub feminino` singular −80% em impressões (1.688 → 327) enquanto o cluster `scrub/scrubs` foi de ~3.400 para ~7.700 impressões (PRD canibalização 06/09, seção 6.4) — classificada como migração de variante, não perda.
- `/scrub-masculino`: 16/11 `f13ceba8` (ACT-06) catálogo dinâmico + conformidade comercial. LPs por profissão: 19/11 `e896abd8` (6 LPs, ACT-18). Cores: 12/11 `341e86b1`. 23/11 `276382bd` diferencia titles e reforça links para Scrubs, Bordado e Enfermagem.

### 2.3 `/categoria/jalecos-femininos` (e `/jaleco-feminino`, jaleco feminino em geral)
Cronologia de 7 meses, na ordem em que aconteceu:
- 04/04 `e84aad2f` categorias com keywords enriquecidas; 01/05 `d41015e7` conteúdo editorial completo, `0622e033` AggregateRating; 02/05 `779f5471` plano (title/H1, intro acima do grid, FAQ 6 perguntas, linkagem, 2 páginas de suporte) e `ed15373e` **hub `/jaleco-feminino` vira guia editorial** ("Opção A: categoria = compra, hub = editorial"); 04/05 `d224f638` title/reviewCount/H1; 18/05 `167118e1` "Opção B + categoria pronta para Ads" e `5b66c892` bloco resposta direta + Product schema em `/jaleco-feminino`; 18/05 `9e655441` script de migração de URLs de anúncio `/jaleco-feminino` → categoria.
- 05/06 `38733ad9` title "disruptivo sem emoji" ; 10/06 `8fc8f9d4` tira "| Jaleca" duplicado; 15/06 `fdcaad65` title/description/FAQ; 21/06 `49277f3c` reduz densidade de keyword; `f4ce47f6` remove Product+aggregateRating "spam"; `577e82b7` link âncora "jaleco feminino" da home.
- 30/06 `9056d8a8` "inicia projeto TOP 5 — migrar conteúdo + parágrafo LLM-friendly"; `dfb32f5e` consolida canibalização (farmácia + jalecos-femininos); `e9a93558` remove `page.tsx` morto de `/jaleco-feminino` (redirect 308 já ativo).
- 02/07 `6e9ed4e1` 41 âncoras internas deixam de apontar para `/jaleco-feminino`; `952a90bd` "pacote TOP 3 categoria feminina — FAQ visível, GEO, filtros reais e PDP ISR".
- 09/07 `4dddba28`: title com "Fábrica Própria + nota 4,9 + Frete Grátis", description ~155 chars, **301 `/jaleco-feminino` → `/categoria/jalecos-femininos`**, 51 links internos para a URL canônica, 2 blogs consolidados com 301 (`como-escolher-jaleco-feminino-guia-completo` → `guia-completo-jaleco-feminino`; `jaleco-feminino-tamanho-certo` → `tamanho-certo-como-medir`). Hoje a regra está em `lib/redirects.ts:281`.
- 13/07 `0a8c2b6e`/`3c06ff1b` removem ★ de title/meta; 22/07 `2e6e73b7` pacote TOP5 (title novo "troca única autorizada", meta, editorial fora do `<details>`, feed Shopping com todos os 18 jalecos femininos); 22/07 `64dfc9cb` e 09/07 `f063bc4e` tiram "| Jaleca"/"· Jaleca" duplicado; 25/07 `15582dab` gridHeading sr-only; 27/07 `0740b027` title/description; 30/07 `11d4532c` consolida sinais (14 linhas na categoria + `trocas-e-devolucoes`), `131eb187` domínios satélite `jalecoprincesa.com.br`/`jalecoslim.com.br` e `/jaleco-slim` passam a redirecionar direto à categoria (antes passavam por `/jaleco-feminino`).
- 01/08 `343a620c`, `f612e382`, `7280408c` (estudo UX/SEO/GEO/IEO; blocos de custo-benefício), `3a0f522a` remove bloco editorial da vitrine feminina, `4a2f4577` perf; 02/08 `7819a32e` e `92cdeb64`; 08/08 `060ac9fd` piloto de 5 blocos por atributo; 25/08 `a67bca92` reforço (197 linhas); 27/08 `5ad9e347` FAQPage de volta (para GEO); 31/08 `38cd6b47` consolidação (+ 5 linhas em `lib/redirects.ts`, 37 linhas na categoria, ~20 LPs apontam para a categoria).
- 12/11 `1e2fbc44` reduz repetição de "jaleco feminino" no FAQ (#355); 18/11 `b323ed8c` (#398): H1 curto "Jalecos Femininos", piso "A partir de" dinâmico, FAQ reescrito (Pangram 0% IA), acessibilidade dos filtros. Resultado medido: desde 20/11 a categoria caiu ~70% em impressões e `/trocas-e-devolucoes` passou a ser a URL do Google para "jaleco feminino". **REVERTIDO em 27/11 (`792d50bd` #427 / `b5884cdf` fila 002)**: H1, H2 e FAQ voltaram; ficaram o piso "A partir de", PIX/Black e acessibilidade.
- 01–08/12: a categoria recuperou ("jaleco feminino" 751 impr./semana, pos 7,8 em 01–08/12, segundo a mensagem de `e774cafe`); 08/12 `4fa8a4b3` (fila 110) escolha por tamanho no topo; 09/12 `dc83e708` (fila 144) FAQ de preço e meta com "a partir de" (title e H1 NÃO mudaram, regra do PRD 09/12); 09/12 `5635dfa6` (fila 145) link para `/melhor-jaleco-feminino`.
- Title vigente segundo `DECISAO-TITLE-META-JALECO-FEMININO-2026-12-09.md`: `Jaleco Feminino | Frete e Bordado Grátis | Jaleca`; H1 `Jaleco Feminino: Encontre o Modelo Ideal para Você`. Recomendação ali: opção C (preço só na descrição; title com preço só como teste isolado após 2–3 semanas).
- Outras páginas femininas: `/jaleco-feminino-branco` (redesign 06/05 `7f7e7dbd`, modelo comercial 12/11 `341e86b1`, canônica para a qual `/jaleco-branco-feminino` aponta desde `7df7ccc3`; em 10/12 estava "rastreada, não indexada" segundo `propostas-f11-links-consolidacao.md`), `/jaleco-feminino-acinturado` (02/05 `4f6c65fc`), `/jaleco-feminino-manga-curta` (17/07 `c9e832d0`), `/jaleco-feminino-luxo`, `/jaleco-universitario-feminino` (02/05 `6e042cb3`; hoje vitrine de formatura aponta para `/jaleco-universitario`, fila 186 `b4d6572c`).
- **`/melhor-jaleco-feminino`**: nova em 09/12 (fila 143, v1→v5 em 5 commits; critérios, Outlet, Duquesa e Manga Curta; Pangram aprovado), recebeu links em `470466e4` (fila 216). Intenção "melhor jaleco feminino" tinha 0 impressões (PRD 09/12).

### 2.4 `/jaleco-masculino` (e `/categoria/jalecos-masculinos`)
- 28/06 `4ceb445e` title/desc focados em CTR + long-tail (médico/dentista/enfermeiro); 01/07 `8bf26bcb` parágrafo E-E-A-T; 08/07 `e0932e68` H1 sem traço, seção "Leia no blog" com 6 links e "Jaleco masculino na sua cidade" com 20 cidades; 19/07 `a605aa41` ângulo custo-por-uso; 13/07 `0a8c2b6e` remove ★.
- 27/07 `ebe28d55` linka `/jaleco-masculino` direto, sem passar pelo 301 da categoria; 01/08 `0160dd0b` restaura vitrine; 08/08 `6d17d06e` restaura link interno direto; 13/08 `a0b0fff4` cria hero visual e antecipa vitrine; 10/08 `29261ac6`.
- Queda: perda sustentada desde ~18/07 (posição ~15 → ~30–40) para "jaleco masculino"; **não** havia canibalização (88–98% das impressões na URL certa). PRD de recuperação (`docs/PRD-JALECO-MASCULINO-RECUPERACAO-2026-09-02.md`, seção 0.1 revisada em 03/09) corrigiu a narrativa "colapso em 03/07" e afirmou não haver evidência para culpar o title; apontou: poucos produtos na grade, scrub misturado, `Product/AggregateOffer` em página de coleção, claims sem suporte, atributo "Gênero: Feminino" num produto masculino no Woo.
- 03/09 `5e54abf7` "recupera landing de jaleco masculino" (assunto apenas; arquivo `app/jaleco-masculino/page.tsx`); 07/09 `cf2eabad`; 08/09 `c2dce85f` smoke: schema da LP masculina é `CollectionPage`, não `Article+Product`.
- 16/10 `559573e5` (#299) preço e botão na 1ª tela do celular; 19/11 `ed76738f` (ACT-10); 06/12 `34c2188c` (fila 094): reduz `lib/jaleco-masculino-helpers.ts` (−99 linhas), altera `app/jaleco-masculino/page.tsx`, home, Header e blog; diagnóstico em `docs/DIAGNOSTICO-JALECO-MASCULINO-2026-12-06.md` (GSC 07/11–04/12: query exata 83 impr., pos 30,07; URL com 88% das impressões; sem canibalização). Ainda abaixo da posição histórica (~12–15).

### 2.5 `/pijama-cirurgico*` e `/pijama-hospitalar*`
- 19/05 `fe8ec7b2` `/pijama-cirurgico-masculino`; 16/06 `d9c8c913` e `ff26fd5d` criam/reescrevem 8 hubs "gap" (inclui `pijama-cirurgico`) e 30 páginas com templates corretos; 03/08 `5fefe045` enriquece `/pijama-cirurgico` e liga o cluster ao hub; 10/08 `29261ac6`; 11/11 `f4362e88` (ACT-13) modelo comercial em `/pijama-cirurgico-feminino` e `/pijama-cirurgico-masculino`; 12/11 `710b59aa` links de entrada para o guia de pijama; 19/11 `56d2c2b4` projeção de estoque e preço inicial nas 18 páginas `HubPageTemplate`; 02/12 `ed0c3aa6`.
- Não encontrei commit dedicado a title/H1 de `/pijama-cirurgico-feminino` além dos acima.

### 2.6 `/jaleco-branco`, `/jaleco-branco-feminino`, `/jaleco-feminino-branco`
- `/jaleco-branco`: 24/04 criada (`9be45bfe`), 26/04 reescrita no padrão jaleco-preto (`506c31e7`), 20/05 expansão editorial 7 H2 (`faa66fc0`), 11/07 `a70d86e0` reforço (menu aponta para a LP, CTAs dos posts para a LP, FAQ com perguntas de IA, bloco de variações), 12/11 `341e86b1` (ACT-15/17), 12/11 `a20527f3`, 01/12 `7c784912`. PRD de 16/11 R3 identificou `buildItemListSchema([])`/`buildReviewSchema(..., [])` com lista vazia na LP e propôs removê-los (entregue por #396 `aafad999`, conforme o título "schemas e vitrines").
- `/jaleco-branco-feminino`: 16/06 `9e024a88` (2.900 buscas/mês, KD 26), 16/06 `338e0766` HowTo/speakable, `692217fc` OG dedicada; 03/07 `7df7ccc3` consolida canonical → `/jaleco-feminino-branco`; 12/12 alvo de "reforçar" nas propostas F11.
- `/jaleco-azul-marinho` (21/06 `869229a6` destrava), 02/08 `74104020` consolida "azul marinho" em "marinho" e redireciona 3 URLs; 11/12 `af0f2a99` (fila 215) libera cor Marinho do Jaleco Universitário (remove 307).

### 2.7 Dólmãs e uniformes de gastronomia
- 20/04 `363948b4` `jaleco-para-cozinheiro` → `dolma-para-cozinheiro`; 24/04 `21160ff7` completa 3 dólmãs; 26/04 `0aeca5f3` redirects pastor/cozinheiro; 25/04 `dee96f31` pivô; 11/07 `dad6aa0c` grafia "dólmã" em todo o texto visível (slugs/URLs preservados); **29/07 `712e0ef5`/`1003d20e` `/categoria/domas` → `/categoria/dolmas`**; 10/08 `29261ac6` toca as páginas dólmã; 05/09 `61627bd0` auto-links; 01/12 `7c784912`; 11/12 `46c350a5` (fila 217) libera cor Militar Giz do Dólmã Cozinheiro (remove 307) e varre regras de cor. Páginas em `app/`: `dolma-cozinheiro`, `dolma-chef-feminina`, `dolma-churrasqueiro`, `dolma-sushiman`, mais `uniformes-gastronomia`, `uniforme-padaria`, `uniforme-pasteleiro` etc.
- Feed: 08/08 e 01/11 (`3c2e2925`) tocam títulos de dólmã/jaleco no feed.

### 2.8 Páginas de cidade `/cidade/*` e `/uniforme/*`
- 12/04 primeiras 19–20 cidades (`be879603`, `09c86e85`, `ec4987fe` Colatina); 14/04 top 30 cidades + todas as capitais (`7307edb3`, `9d036f1a`), `a395a468` "desbloqueia /cidade/" (estavam noindex); 30/04 `8320c00f` noindex em cidades; 11/05 `bf535a8e` remoção de catch-all que matava 75 cidades; **14/06 `a02a8152` libera todas as 75 cidades para indexação**; 25/06 `97e82df9` template `/uniforme/{cidade}`, `86b35117` refinamento de 27 cidades, `90e486cd` +15 cidades; 28/08 `8763020a` "116 páginas de cidade" com frete nacional.
- Títulos/metas: 12 cidades com metas customizadas em 03/07 (`7df7ccc3`: BH, Fortaleza, Goiânia, Salvador, Recife, SP, Campinas, Ipatinga, Palmas, João Pessoa, Campina Grande, Porto Velho); 10/05 `a5c446e1` Salvador; 01/06 `b0b54453` links para João Pessoa (pos 4,3 → Top 3); 02/06 `675d7190` cluster Ipatinga; 09/06 `98ad2146` Curitiba; 09/12 `efb65a05` (fila 141) BH e Curitiba (BH: "Jaleco em BH: Loja Online com Frete e Bordado Grátis"; objetivo declarado: BH pos 10,4 e Curitiba pos 12,3 para o top 5 em "jaleco").
- Conteúdo: FAQ único nas 75 cidades (`8606da2d`), `aggregateRating` removido (`c3b53057`), 17 cidades com foto de ponto turístico (`aec48516`), fotos salvas no projeto (`4c4e2e72`), 30/11 `baf6894c` piloto de texto local em Guarulhos (fila 016), 30/11 fila 017 prazo de Curitiba, 01–02/12 filas 041/054 (bordado em touca/faixa liberado e bloqueado de novo).
- Franquias: 14/04 remove Caratinga como franquia; 01/07 `4c21c965` cria `/cidade/jaleco-caratinga`; 13/10 `ffd80aef` remove a franquia de Contagem e reativa `/cidade/jaleco-contagem`; 25/06 `27742fd7` remove Contagem do mapa do site.
- Regra documentada: cidade nunca noindex (teste `tests/cidades-indexaveis.test.ts`, fila 167 `40aebb1a`). PRD canibalização RF-06: nenhuma `/cidade/*` ou `/uniforme/*` será redirecionada/desindexada sem prova GSC+GA4.
- Desempenho: PRD 06/09 mostra BH passando de ~7% para ~20% das impressões da query "jaleco" e CIDADE crescendo de 790 → 955 cliques (+21%). Em 10/12, `/cidade/jaleco-ribeirao-preto` e `/cidade/jaleco-sao-jose-dos-pinhais` estavam "detectadas, não indexadas" e `/cidade/jaleco-mossoro` "não reconhecida" (propostas F11).

### 2.9 Profissões (jaleco-para-X / jaleco-X) e demais LPs
- Pivô 25/04 `dee96f31` (DataForSEO: `/jaleco-X` tem 5–12× mais volume que `/jaleco-para-X`; renomear com 301; 6–7 landings novas). 18–19/04 hub dentista e 20 profissões; 26/04 `15fbc2e0` título duplo em 44 hubs; 12/05 `e33b1ee5` redesign de 60 LPs; 14/06 `1adc9050` 57 LPs; 25/06 `10e36832` 15 LPs; 24/07 `2721f8fc` 7 LPs de gap Semrush (~2.840 buscas/mês).
- `/jaleco-odontologia`: 03/06 `90f15baf` (GEO, redirect do blog); 30/06 `fca38eb2`; 03/07 `ca7b63a9`; 05/09 `9df472a9` (canibalização com o blog dentista; "não alterar o snippet até 27/09"); 22/09 `657b796b` padrão comercial; 02/12 `ed0c3aa6`.
- `/jaleco-medico`: 04/12 `589ff8c5` (fila 075) "jaleco médico" no title + links dos artigos.
- `/jaleco-para-enfermagem`: 08/07 `e0932e68` página criada/redirect `/jaleco-enfermagem` → `/jaleco-para-enfermagem` e 28+ links; fila 015 `6fe00678` (30/11) link do `/blog/o-que-e-jaleco`.
- `/uniforme-recepcionista` 27/06 `012b638e`; `/uniforme-clinica` 10/05 `2edc6ba1`; `/jaleco-personalizado` 21/05 `a42d96b1`; `/roupa-de-medico` 02/06; `/brasileiros-nos-eua` e nail designer 03–05/06.

### 2.10 Home (`/`)
- 18/04 `d87db251` title/H1 com keyword; 04/05 `be545117` auditoria (title, meta, H2s, schema); 09/05 FAQ 20→37 perguntas com FAQPage; 28/06 `1e3e2ace` title "Jaleco Feminino e Masculino"; 03/07 `7df7ccc3` title muda para "Jaleco e Vestuário Profissional · PP ao G3" (evitar competir com categoria feminina e LP masculina); 18/06 `67b8f901` meta curta; 13/07 `da1c0d81` sameAs KG/social; 03/08 `3a49e2c8` handle do YouTube; 11/12 `39f2dc70` card com "a partir de".
- 24/04: incidente de redirect 308 em loop; saída em `c3e058e0`/`f568502d` (remove catch-all).

### 2.11 PDPs `/produto/*` e páginas de cor
- Schema: `e84aad2f` (04/04), `2e408c7b` (preço de variações, 23/04), lote de 14/05, `4d5ce131` (13/06), `0328c248` (18/07 aggregateRating com reviews reais), `1185d463` (08/12 `image` sempre presente).
- Indexação: 25–26/04 164 páginas de cor; 14/05 canonical `?vid=`; 14/06 `f070ddab` (produto) e 30/06 `8b4b8862` (categoria) restauram ISR removendo `searchParams` do `generateMetadata`; 02/07 `ef4f6561`; 17/08 `872422e3` e `cbb3ca9a` (não cachear 404 por 7 dias); 03/08 `7c96e1e2` e 10/12 `8fcf0976` (falha do KV nunca vira 404/noindex/redirect); 06/09 `d441f1b6`; 01/12 `9c6f627b`; 10/12 `5990c13a` cor esgotada fica indexável com OutOfStock (decisão do dono).
- Titles de 21 PDPs de cor ≤69 (`d1719429`, 16/10), `0f0ae142` meta única quando shortDescription colide (25/06).
- 03/08 `0f268a2b` "fecha as cores fantasma e adiciona trava de CI".
- Avaliações: o aviso do GSC (403 produtos sem `aggregateRating/review`) tem causa raiz identificada em `docs/seo/diagnostico-reviews-produto-2026-12.md`: apenas 2 avaliações aprovadas no WooCommerce; fila 223 (`04606839`) abre o acordeão ao vir de `?avaliar=1`/`#reviews`.

### 2.12 Blog e CID (não comerciais — só o que cruza com páginas comerciais)
- Blog: IA/AEO (`0a01c0e8`), "Resposta rápida" (`0d195e7b`), 47 posts com Speakable (`a1a83e69`), blog/related posts por keyword (`84c45b0a`), consolidação de 10/08 (`29261ac6`) e 10/12 (6 redirects `adeaa879`), `cabf5e30` (fila 140) `/blog/o-que-e-jaleco`, `90c4e660` (fila 091) melhores tecidos de scrub, fila 093 cerimônia do jaleco (`87fff6e8` de 12/11 novo title sem sufixo da marca), `8654aa37` (fila 136) hipoclorito.
- CID-10 (`/cid-10`, `/cid-*`): módulo iniciado 22/10 (`4b44a716`), hub e K00–K14 (28/10 `e7ba7b65`), ondas 2–6 (fisioterapia, dermatologia, capítulo IV, VII/VIII); `cc531cd2` liga as 5 páginas comerciais de odontologia à tabela CID-10; fila 170 (`43e77e3f`) inspeciona 98 CID-10 sem impressão; `a20527f3` H1 "na CID-10" em 35 categorias.

---

## 3. Mudanças globais

- **Sitemaps**: `sitemap.xml` (+164 páginas de cor `2ef48d85`), `sitemap-priority.xml` (50 → 189 URLs em 24/04; fila 166 `176ce7de` remove URLs que redirecionam), `sitemap-llms.xml` (09/06 `943eb68a`; lastmod real `ba18578c`; 316 URLs `b06433ae`), `sitemap-cid.xml` (oito ondas, citado em `gsc-indexacao-2026-12-10.md`). Limpezas: `5f041885`, `93b45390` (4XX/3XX/utilitárias), `fd7e5c59` (auto-exclui rotas com redirect), `1bb7fe12`/`d7b4613e` fonte única de redirects (29/08), `6b839dcf`/`e465edfa` (30/11 `/trocas-e-devolucoes` tirado e recolocado), `ed0c3aa6` (02/12).
- **Robots**: 05/04 `bd6d369e`; 23/04 `7a8ada8b` (wp-admin etc.), `edfb15e6` bloqueia `_next/static` (crawl budget); revertido na prática em 04/05 `7e3ff3fe` (libera static para Lighthouse), 05/05 `e8939246` bloqueia `/_next/` completo, estado atual: bloqueia só `/_next/data/`; 09/05 `6b5f138d` libera bots de IA (GPTBot, ClaudeBot, PerplexityBot etc.); 05/05 `2957cb46` bloqueia `?vid=`; 16/06 `74cf3302`; 17/07 `835d0aa2` remove Host; 18/07 `3e01a875` libera `/color/`.
- **Redirects em massa**: WordPress antigos (`7397bcc6` 04/04, `99118668` 12/04), 15 artigos (`1247e316`), 40+ blogs/produtos `.html` (`de0cb3cd`), catch-all removido (`bf535a8e`), domínios satélite via `vercel.json` (`955585ca`), 6 URLs 404 (`13aad1ba`), `d441f1b6`, `7c784912`, fonte única `lib/redirects.ts` + `lib/redirects-cor.ts` + regras de cor com 307 (`a13174e9` "cor cadastrada nunca mais barrada por redirect antigo"), 10/12 filas 173/179.
- **Schema global**: Organization/WebSite (`c9745a5d`), sameAs/Sebrae/RA (`37b05fdc`, `2109e8d1`), telefone (`6add7437`), CPF, Speakable/ItemList (`6e73d7c7`), FAQPage de produtos (`a3ac36a9`), HowTo/Occupation, `Product→Thing` nas ItemList de categorias (`1b5b279a`), remoção de AggregateRating "sintético" (jul/2026: `f7520e80`, `45498f2e`, `da1c0d81`), `Offer` sem availability deixa de ser emitido (`852ac880`), offerCount (`f798f2d2`, `0e486bee`), `Product` sempre com image (`1185d463`). Regra de 14/05: lowPrice/highPrice reais.
- **IndexNow**: chaves 13/04 (`a354babf`, `d70e16c2`), 26/04 `94f574e8`, 27/04 script para 141 cores (`89caf6c4`), 28/04 `137759c0` fase 5 (IndexNow + ping), 19/07 `f97004f4` script definitivo (`npm run indexnow`), 27/07 `d78837df` desliga ping do Google (endpoint morto desde 2023), 13/12 `09c802f5` chave do OpenSEO.
- **Performance/Core Web Vitals**: 16/04 `d9236a2c`, 09/05 `a1ed6dff`, 26/06 `e7f7c620` (hero AVIF), 02/06 `54608619` ISR em 77 páginas, 05/06 `deb8febf` revalidate 7d em 127 páginas, 03/07 `08c2d0fd` JSON-LD ao fim do body, `766b6ce0` remove GTM, 04/07 `90b9bc0a`/`e0b00921`, 28/07 `83470936` RUM próprio, 04/08 `c0c3338a` 212 rotas 15 min → 7 d, 11/08 `237daee2`, `ae2868d6` (GTM removido, container vazio), `c5b0644c`, 30/11 `eb38249d` remove `loading.tsx` de categoria/produtos/PDP.
- **Merchant / feed**: 04/04 `6c94b678`, 11/04 `b79d56e2`; 29/07 `03dccd3b` atributos Merchant; 31/07 `07d0a467`; 08/08 `386ae0b4` `g:size` por faixa; 23/08 `c4900f6b` catálogo truncado + 9 produtos invisíveis; 29/08 `45749a1f`/`61e7b631` frete grátis nacional e promoção "Bordado grátis"; 29/08 `d79826d6` feed do ChatGPT; 01/11 `3c2e2925` títulos comerciais só no feed; 14/10 `8c32a719` fotos por cor. Defeito conhecido: `returnPolicyUri` com 2 espaços no fim (ver seção 4).
- **Claims**: 07–08/2026 e 10/2026 dezenas de commits removem claims não verificáveis (bordado, antimicrobiano/DWR, ABNT/NR-32, ensaios de lavagem, Oxford, autoclave, "23+ franquias"); `lib/claims.ts` (`2b04321d`) e scanner no CI (`3f4f94fc`, 03/09).
- **Títulos/metas em massa**: 18/05 `1dea19e1` 60 LPs; 07/05 `ed7f26f1` 13 páginas; 01/06 `5b774fda`; 26/06 `cbee939c`; 03/07 `c474c3c9` (73 títulos); 28/09 `a17c3b97`; 26/09 `117cbde7`; 30/08 `25de6ea3` (77 metas); 11/12 `2af683a6` (≤70) e `959f6f4b` (2 metas ≤160, regra reativada).
- **Interlinking**: 20/05 `6357bf1b`, 14/06 `cb89a5b9`, 30/06 `b70b7300` (88 páginas → categorias), 03/08 `b161da15` (causa raiz de órfãs), 14/08 `a30de306` (auditoria), 12/11 `a20527f3`, 11/12 `470466e4`.

---

## 4. Decisões e planos documentados: estado atual

**Feitos e em produção (atualizado em 16/12/2026 — `origin/main` `e12645b1`)**
- Pivô de URLs (PRD 04/2026), 164 páginas de cor, topical authority de profissões, expansão de 75 → 116+ cidades.
- Recuperação de ranking R1–R5 (PRD 16/11, `aafad999`); reversões editoriais #427 (feminina) e fila 019 (`/jaleco`); PRD 09/12 PRs C, B e A (filas 141–145).
- Redirects aprovados em 10/12 (filas 173 e 179), cores 307 liberadas (215, 217, 274), porteiro de cores (275), cor esgotada na PDP completa (251), offerCount (220/221), links para 41 LPs (216).
- **Shopping / Merchant Fase 1 + Atributos + Fotos Claras (filas 252, 261, 262, 264, 265, 292, 293):** paridade de preço por cor (0/163 divergências, incluindo Colete e Slim Lateral), paginação >100 variações, `returnPolicyUri` ok, títulos `"Jaleco Feminino …"`, `google_product_category`, `product_type`, `mpn`, `shipping` nos regulares, `g:gender=male`, promoção de fotos claras.
- **Jaleco feminino (filas 253, 255, 256, 294):** tabela curta de 5 tecidos após a grade em `/categoria/jalecos-femininos`, title com `"a partir de R$220"`, redirects `/categoria/jalecos-femininos/*` em 1 salto 308, links internos concentrados na categoria e top 16 PDPs femininas com títulos específicos + âncora `"jaleco feminino"`.
- **Consolidação P1 (filas 258, 259, 260, 263, 295, 296, 297):** `/jaleco` dona nacional de `jaleco/jalecos` (`/categoria/jalecos` → 308 `/jaleco`, `/cidade/*` preservadas e apontando sinal nacional ao hub), `/scrub` dona nacional de `scrub/scrubs`, `/scrub-feminino` dona (`/categoria/scrubs-femininos` `noindex, follow` + canonical), `/scrub-masculino` consolidada frente às cores, `/pijama-cirurgico` e `/pijama-cirurgico-feminino` reforçadas.
- **P2 (filas 298–301):** todos os 19 posts do blog (36 palavras comerciais) receberam CTA comercial no topo + `<BlogProductShowcase>` SSR e as LPs correspondentes receberam reforço de compra.
- **P3 (filas 302–305):** `/jaleco-masculino` (vitrine filtrável + ID `64079` já corrigido no Woo), `/categoria/dolmas*` e gastronomia sem copy de saúde, `/jaleco-branco`, `/jaleco-infantil`, `/jaleco-personalizado`, `/pijama-cirurgico-masculino`, `/jaleco-feminino-manga-curta` (`/jaleco-odontologia` preservada intencionalmente na versão anterior à 305).
- **P4 + Plano de ação (filas 306–309):** 10 páginas novas publicadas e no `sitemap.xml` (`/jaleco-bordado`, `/jaleco-100-algodao`, `/jaleco-azul` e 7 LPs de pijama cirúrgico por tecido/manga/veterinária).
- **E-mail pós-compra (fila 254):** já inverteu para pedir avaliação do produto antes do Google (cupom de agradecimento implementado mas desligado por padrão via env vars).

**Pendentes ou parcialmente feitos (em 16/12/2026)**
1. **GA4 `#392` (RESOLVIDO no OpenSEO em 16/12/2026):** a loja já enviava `purchase` com `value`/`currency` (29 transações orgânicas / R$ 9.045,09 em 28 dias), mas sem `page_location` por causa da fila 116 (`/resultado`), gerando `hostName = "(not set)"`. Corrigida a junção no `open-seo` (`SearchOpportunityService.ts` e `opportunityRevenueModel.ts`) e publicada em `seo.jaleca.com.br`; resta apenas o hardening opcional de `after()` no `jaleca-nextjs` (Frente B do PRD).
2. **Inconsistência de composição de tecido nos scrubs:** confirmado pelo dono na fila 307 que todos os scrubs são **gabardine 95% poliéster e 5% elastano**, mas `app/scrub-feminino/page.tsx` (linhas 422 e 756) ainda afirma `"twill com elastano (97% poliéster e 3% elastano, 210 g/m²)"`, e `lib/feed-material.ts` + comentário de `lib/claims.ts` ainda tratam a composição como não confirmada. Confirmar também a composição dos jalecos em `jaleco-azul-claro`, `jaleco-azul-royal` e `jaleco-para-enfermagem` (sinalizado na fila 309).
3. **Link do post dinâmico para a nova `/jaleco-bordado`:** `lib/blog-cta-comercial.ts` (`jaleco-com-nome-bordado`, criado na fila 300 antes da 306) ainda aponta o CTA principal do topo para `/jaleco-personalizado` e secundário para `/jaleco-para-enfermagem`, sem destacar `/jaleco-bordado`.
4. **Pendências manuais no WordPress / WooCommerce / Merchant Center:**
   - Subir fotos em alta resolução para zerar `image_too_small_for_high_resolution`: **Jaleco Slim Tradicional Feminino Rosê** (`461×727`, `img_id=65739`) e **Conjunto Scrub Feminino Chumbo** (`485×1080`, `img_id=65845`).
   - Preencher atributo `Gênero = Feminino` no WooCommerce nos IDs `68879` (Slim Marquesa Feminino) e `59369` (Slim Duquesa Feminino) — o ID `64079` masculino já foi corrigido.
   - Conferir reprocessamento do feed (`PRODUCTS SOURCE 1`) e queda de `price_updated` / `strikethrough_price_updated` no GMC.
5. **Feed Shopping Fase 2 (1 item por tamanho) e P-Max:** branch `fila/257` em `feito`, aguardando hardening/isolamento de endpoints (`310`/`267`) e Etapa B1 da P-Max congelada até `04/01/2027` (`266`).
6. **Avaliações de produto (adiado por decisão):** e-mail já prioriza produto (fila 254), mas cupom segue desligado por env vars; meta de volume e SSR de reviews ficam para onda seguinte.
7. **Pendentes de menor prioridade / legado:** `/quiz` com conteúdo raso (`#295`), citações em IA (`#135`, `#44`), migração das chaves KV de SEO da Hostinger (fila 169), `/produto/null` e `/&`, `seo.jaleca.com.br` alias antigo na Vercel, e backlinks/outreach/marketplaces (Frentes 5–6 do plano Top 3).

---

## 5. Mapa rápido palavra → URL dona (decisões documentadas)

| Palavra | URL dona documentada | Fonte |
|---|---|---|
| jaleco, jalecos | `/jaleco` (nacional; `/categoria/jalecos` → 308; `/cidade/*` local) | filas 258, 263, 295 |
| jaleco feminino, jalecos femininos | `/categoria/jalecos-femininos` | `ed15373e`, `4dddba28`, filas 253/255/256/294 |
| melhor jaleco feminino | `/melhor-jaleco-feminino` | PRD 09/12; fila 143 |
| jaleco masculino | `/jaleco-masculino` (`/categoria/jalecos-masculinos` noindex+canonical) | PRD 02/09; filas 261, 302 |
| scrub, scrubs | `/scrub` (`/uniforme/*` local) | fila 296 |
| scrub feminino | `/scrub-feminino` (`/categoria/scrubs-femininos` noindex+canonical) | fila 259 |
| scrub masculino | `/scrub-masculino` | fila 297 |
| pijama cirúrgico | `/pijama-cirurgico` (geral) e `/pijama-cirurgico-feminino` (feminino) | filas 260, 301, 307, 308 |
| pijama cirúrgico masculino | `/pijama-cirurgico-masculino` | fila 305 |
| conjunto enfermagem | `/scrub-enfermagem` | PRD 06/09 |
| jaleco odontologia/dentista | `/jaleco-odontologia` (versão anterior à 305 preservada) | `9df472a9`, `7a1d0447` |
| jaleco estética/esteticista | `/jaleco-esteticista` (blog com CTA+vitrine) | `f7ae6d55`, fila 298 |
| jaleco nutricionista | `/jaleco-nutricionista` | PRD 06/09 |
| jaleco médico | `/jaleco-medico` | filas 075, 309 |
| jaleco de enfermagem | `/jaleco-para-enfermagem` | filas 015, 309 |
| jaleco enfermeira | `/jaleco-enfermeira` | fila 298 |
| jaleco fisioterapia | `/jaleco-fisioterapia` | fila 298 |
| jaleco veterinária | `/jaleco-veterinaria` | fila 298 |
| jaleco farmácia | `/jaleco-farmacia` | fila 299 |
| jaleco branco / branco feminino | `/jaleco-branco` / `/jaleco-feminino-branco` (canônica) | `7df7ccc3`, fila 304 |
| jaleco azul | `/jaleco-azul` | fila 309 |
| jaleco bordado / bordar jaleco | `/jaleco-bordado` (e `/jaleco-personalizado` para personalização) | filas 304, 306 |
| jaleco 100% algodão | `/jaleco-100-algodao` (comparativo honesto) | fila 306 |
| dólmã chef / dólmã feminina | `/categoria/dolmas` / `/categoria/dolmas-femininas` | fila 303 |
| loja de jaleco | `/loja-de-jalecos` (nacional); `/cidade/*` (local) | PRD 06/09 |

---

Notas de verificação: todos os hashes citados foram conferidos como ancestrais de `origin/main`. Descrições baseadas só no assunto do commit (sem leitura do diff) estão sinalizadas no texto ("assunto apenas") ou limitam-se ao que o assunto afirma. As datas de mês de alguns commits de claims (01–12/08) foram agrupadas, não listadas uma a uma.
